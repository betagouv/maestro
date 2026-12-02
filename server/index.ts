import 'maestro-shared/utils/zodConfig';
import { initKnex } from './repositories/db';
import { initKysely, migrateToLatest } from './repositories/kysely';
import { createServer } from './server';
import { initGpgForSacha } from './services/gpgService';
import config from './utils/config';

initKnex();
const kysely = initKysely(config.databaseUrl);
// FIXME extract init db
// unit tests
// remove knex_migrations and lock
await migrateToLatest(kysely);
createServer().start();
await initGpgForSacha();

process.on('SIGINT', () => {
  console.log('\nGracefully shutting down from SIGINT...');
  process.exit();
});
