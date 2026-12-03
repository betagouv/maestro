import { mkdirSync } from 'node:fs';
import { Kysely, PostgresDialect } from 'kysely';
import pg, { Client } from 'pg';
import type { ProvidedContext } from 'vitest';
import { migrateToLatest } from '../repositories/kysely';
import type { DB } from '../repositories/kysely.types2';
import config from '../utils/config';

declare module 'vitest' {
  export interface ProvidedContext {
    templateDbName: string;
  }
}

const TEMPLATE_DB_NAME = 'maestro_test_template';

export async function setup({
  provide
}: {
  provide: <T extends keyof ProvidedContext & string>(
    key: T,
    value: ProvidedContext[T]
  ) => void;
}): Promise<void> {
  // Pre-create carbone's temp directory to avoid failed tests
  mkdirSync('/tmp/carbone_render', { recursive: true });

  const globalClient = new Client(config.databaseUrl);
  await globalClient.connect();

  await globalClient.query(
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${TEMPLATE_DB_NAME}'`
  );
  await globalClient.query(`DROP DATABASE IF EXISTS "${TEMPLATE_DB_NAME}"`);
  await globalClient.query(`CREATE DATABASE "${TEMPLATE_DB_NAME}"`);

  const connectionUrl = `postgres://${globalClient.user}:${globalClient.password}@${globalClient.host}:${globalClient.port}/${TEMPLATE_DB_NAME}`;
  await globalClient.end();
  const pool = new pg.Pool({
    connectionString: connectionUrl,
    max: config.databasePool.kyselyMax,
    connectionTimeoutMillis: 10000
  });
  const newKysely2 = new Kysely<DB>({
    dialect: new PostgresDialect({
      pool: pool
    })
  });

  await migrateToLatest(newKysely2);
  await pool.end();
  provide('templateDbName', TEMPLATE_DB_NAME);
}

export async function teardown(): Promise<void> {
  const globalClient = new Client(config.databaseUrl);
  await globalClient.connect();
  await globalClient.query(
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${TEMPLATE_DB_NAME}'`
  );
  await globalClient.query(`DROP DATABASE IF EXISTS "${TEMPLATE_DB_NAME}"`);
  await globalClient.end();
}
