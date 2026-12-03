import { initKysely, migrateToLatest } from '../repositories/kysely';

import config from '../utils/config';

const kysely = initKysely(config.databaseUrl);
await migrateToLatest(kysely)
  .catch((e) => {
    if (e instanceof Error) {
      console.error(e.stack);
    } else {
      console.error(e);
    }
    process.exit(1);
  })
  .then(() => {
    process.exit(0);
  });
