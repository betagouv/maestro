import { readFile } from 'node:fs/promises';
import path, { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { initKnex } from '../../../repositories/db';
import { initKysely, migrateToLatest } from '../../../repositories/kysely';
import config from '../../../utils/config';
import { departmentsSeed } from '../departments/departmentsSeed';

const run = async () => {
  initKnex();
  const kysely = initKysely(config.databaseUrl);
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const sqlSchema = await readFile(join(__dirname, './base_dump.pgsql'), {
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
run()
  .then(() => {
    process.exit();
  })
  .catch((e) => {
    console.error('Erreur', e);
    process.exit(1);
  });
