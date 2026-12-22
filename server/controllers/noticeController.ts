import { HttpStatus } from '../constants/httpStatus';
import { noticesRepository } from '../repositories/noticesRepository';
import type {
  ProtectedSubRouter,
  UnprotectedSubRouter
} from '../routers/routes.type';

export const noticesUnprotectedRouter = {
  '/notices/:type': {
    get: async (_request, { type }, _response, trx) => {
      const notice = await noticesRepository.findByType(type, await trx());
      return { response: notice, status: HttpStatus.OK };
    }
  }
} as const satisfies UnprotectedSubRouter;

export const noticesProtectedRouter = {
  '/notices/:type': {
    put: async ({ body: noticeToUpdate }, { type }, _response, trx) => {
      await noticesRepository.update({ ...noticeToUpdate, type }, await trx());

      return {
        status: HttpStatus.CREATED
      };
    }
  }
} as const satisfies ProtectedSubRouter;
