import { readFile } from 'node:fs/promises';
import path, { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Kysely } from 'kysely';
import { sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const sqlSchema = await readFile(join(__dirname, './maestro_init.db'), {
    encoding: 'utf-8'
  });
  await sql.raw(sqlSchema).execute(db);
  console.log('DONE');
}

export async function down(_db: Kysely<any>): Promise<void> {}
