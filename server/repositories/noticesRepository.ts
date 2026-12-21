import type { Notice } from 'maestro-shared/schema/Notice/Notice';
import { newKysely2 } from './kysely';
import type { Notices } from './kysely.types2';

const update = async (notice: Notices, trx = newKysely2): Promise<void> => {
  await trx
    .updateTable('notices')
    .set(notice)
    .where('type', '=', notice.type)
    .execute();
};

const findByType = async (
  type: Notices['type'],
  trx = newKysely2
): Promise<Notice> => {
  return await trx
    .selectFrom('notices')
    .selectAll()
    .where('type', '=', type)
    .executeTakeFirstOrThrow();
};

export const noticesRepository = { update, findByType };
