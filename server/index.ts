import 'maestro-shared/utils/zodConfig';
import { initKnex } from './repositories/db';
import { initKysely, migrateToLatest } from './repositories/kysely';
import { createServer } from './server';
import { initGpgForSacha } from './services/gpgService';
import config from './utils/config';
import { consoleOverride } from './utils/logger';

consoleOverride(config.application.logLevel);
initKnex();
const kysely = initKysely(config.databaseUrl);
await migrateToLatest(kysely);
createServer().start();
await initGpgForSacha();

process.on('SIGINT', () => {
  console.info('\nGracefully shutting down from SIGINT...');
  process.exit();
});
