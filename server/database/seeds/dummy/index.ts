import { createReadStream, createWriteStream, type PathLike } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path, { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { createGunzip } from 'node:zlib';
import { sql } from 'kysely';
import { initKnex } from '../../../repositories/db';
import { initKysely, migrateToLatest } from '../../../repositories/kysely';
import config from '../../../utils/config';
import { departmentsSeed } from '../departments/departmentsSeed';

const run = async () => {
  initKnex();
  const kysely = initKysely(config.databaseUrl);
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const pathToRawFile = join(__dirname, './base_dump.pgsql');
  await extractGz(`${pathToRawFile}.gz`, pathToRawFile);
  const sqlSchema = await readFile(pathToRawFile, {
    encoding: 'utf-8'
  });
  console.info('Starting dump');
  await sql.raw(sqlSchema).execute(kysely);
  console.info('Dump applied');
  const refreshKysely = initKysely(config.databaseUrl);
  await migrateToLatest(refreshKysely);

  try {
    await departmentsSeed();
  } catch (e) {
    console.warn(
      'Seed des contours départementaux ignoré (source distante injoignable)',
      e
    );
  }
};

async function extractGz(input: PathLike, output: PathLike): Promise<void> {
  const gunzip = createGunzip();
  const source = createReadStream(input);
  const destination = createWriteStream(output);
  await pipeline(source, gunzip, destination);
}

run()
  .then(() => {
    process.exit();
  })
  .catch((e) => {
    console.error('Erreur', e);
    process.exit(1);
  });
