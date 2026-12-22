import type { Transaction } from 'kysely';
import type { Notice } from 'maestro-shared/schema/Notice/Notice';
import type { DB, Notices } from './kysely.types2';

const update = async (notice: Notices, trx: Transaction<DB>): Promise<void> => {
  await trx
    .updateTable('notices')
    .set(notice)
    .where('type', '=', notice.type)
    .execute();
};

const findByType = async (
  type: Notices['type'],
  trx: Transaction<DB>
): Promise<Notice> => {
  return await trx
    .selectFrom('notices')
    .selectAll()
    .where('type', '=', type)
    .executeTakeFirstOrThrow();
};

export const noticesRepository = { update, findByType };
