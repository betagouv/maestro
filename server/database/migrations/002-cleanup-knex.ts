import type { Kysely } from 'kysely';
import { sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql.raw('DROP TABLE knex_migrations').execute(db);
  await sql.raw('DROP TABLE knex_migrations_lock').execute(db);
}

export async function down(_db: Kysely<any>): Promise<void> {}
