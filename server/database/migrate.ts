import { migrateToLatest, newKysely2 } from '../repositories/kysely';

migrateToLatest(newKysely2).catch((e) => {
  if (e instanceof Error) {
    console.error(e.stack);
  } else {
    console.error(e);
  }
  process.exit(1);
});
