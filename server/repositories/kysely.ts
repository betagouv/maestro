import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import {
  CamelCasePlugin,
  type InsertObject,
  Kysely,
  PostgresDialect,
  type Transaction
} from 'kysely';
import { FileMigrationProvider, Migrator } from 'kysely/migration';
import { chunk } from 'lodash-es';
import pg from 'pg';
import config from '../utils/config';
import type { NewKyselyMaestro } from './kysely.helpers';
import type { DB, KyselyMaestro } from './kysely.type';
import type { DB as NewDB } from './kysely.types2';
/**
 * @deprecated use newKysely2
 */
export let kysely: KyselyMaestro;
export let newKysely2: NewKyselyMaestro;
export const initKysely = (connectionString: string): NewKyselyMaestro => {
  const pool = new pg.Pool({
    connectionString,
    max: config.databasePool.kyselyMax,
    connectionTimeoutMillis: 10000
  });
  kysely = new Kysely<DB>({
    // log(event) {
    //   if (event.level === "error") {
    //     console.error("Query failed : ", {
    //       durationMs: event.queryDurationMillis,
    //       error: event.error,
    //       sql: event.query.sql,
    //       params: event.query.parameters,
    //     });
    //   } else { // `'query'`
    //     console.log("Query executed : ", {
    //       durationMs: event.queryDurationMillis,
    //       sql: event.query.sql,
    //       params: event.query.parameters,
    //     });
    //   }
    // },
    dialect: new PostgresDialect({
      pool: pool
    }),
    plugins: [new CamelCasePlugin()]
  });
  newKysely2 = new Kysely<NewDB>({
    dialect: new PostgresDialect({
      pool: pool
    })
  });
  return newKysely2;
};

/**
 * @deprecated use types2.ts
 */
export const executeTransaction = <T>(
  callback: (trx: Transaction<DB>) => Promise<T>
): Promise<T> => {
  return kysely.transaction().execute((trx) => callback(trx));
};
export const executeNewTransaction = <T>(
  callback: (trx: Transaction<NewDB>) => Promise<T>
): Promise<T> => {
  return newKysely2.transaction().execute((trx) => callback(trx));
};
export const migrateToLatest = async (
  kyselyConfigured: NewKyselyMaestro
): Promise<void> => {
  const migrator = new Migrator({
    db: kyselyConfigured,
    provider: new FileMigrationProvider({
      fs,
      path: { join },
      // This needs to be an absolute path.
      migrationFolder: join(import.meta.dirname, '../database/migrations/')
    })
  });

  console.info('db migration starting...');
  const { error, results } = await migrator.migrateToLatest();

  results?.forEach((it) => {
    if (it.status === 'Success') {
      console.info(`migration "${it.migrationName}" was executed successfully`);
    } else if (it.status === 'Error') {
      console.error(`failed to execute migration "${it.migrationName}"`);
    }
  });

  if (error !== null && error !== undefined) {
    console.error('failed to migrate');
    console.error(error);
    process.exit(1);
  }
  console.info('db migration finished');
};

export const insertIntoBulk = async <T extends keyof NewDB>(
  values: InsertObject<NewDB, T>[],
  table: T,
  db: Transaction<NewDB>
): Promise<void> => {
  for (const data of chunk(values, 1000)) {
    await db.insertInto(table).values(data).execute();
  }
};
