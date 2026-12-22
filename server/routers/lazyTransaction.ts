import type { ControlledTransaction, Transaction } from 'kysely';
import { HttpStatus } from '../constants/httpStatus';
import { newKysely2 } from '../repositories/kysely';
import type { DB } from '../repositories/kysely.types2';

export type GetTrx = () => Promise<Transaction<DB>>;

export const executeWithLazyTransaction = async <
  T extends { status: HttpStatus }
>(
  callback: (getTrx: GetTrx) => Promise<T>
): Promise<T> => {
  let openedTrx: Promise<ControlledTransaction<DB>> | undefined;
  const getTrx: GetTrx = () => {
    openedTrx ??= newKysely2.startTransaction().execute();
    return openedTrx;
  };

  try {
    const result = await callback(getTrx);
    const trx = await openedTrx;
    if (result.status < HttpStatus.BAD_REQUEST) {
      await trx?.commit().execute();
    } else {
      await trx?.rollback().execute();
    }
    return result;
  } catch (error) {
    try {
      const trx = await openedTrx;
      if (trx && !trx.isRolledBack) {
        await trx.rollback().execute();
      }
    } catch (rollbackError) {
      console.error(rollbackError);
    }
    throw error;
  }
};
