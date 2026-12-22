import { isNil } from 'lodash-es';
import {
  COOKIE_MAESTRO_MASCARADE,
  COOKIE_MAESTRO_USER_ROLE
} from 'maestro-shared/constants';
import { HttpStatus } from '../constants/httpStatus';
import { userRepository } from '../repositories/userRepository';
import type { ProtectedSubRouter } from '../routers/routes.type';
import config from '../utils/config';

export const mascaradeRouter = {
  '/mascarade': {
    post: async (req, _param, _trx, { clearCookie, cookie }) => {
      clearCookie(COOKIE_MAESTRO_MASCARADE);
      clearCookie(COOKIE_MAESTRO_USER_ROLE);

      const authUser = req.auth.userId
        ? await userRepository.findUnique(req.auth.userId)
        : null;
      if (!isNil(authUser)) {
        cookie(COOKIE_MAESTRO_USER_ROLE, authUser.roles[0], {
          httpOnly: false,
          secure: config.environment === 'production'
        });
      }

      return {
        status: HttpStatus.OK,
        response: { userId: req.auth.userId }
      };
    }
  },
  '/mascarade/:userId': {
    post: async (_req, { userId }, _trx, { cookie }) => {
      const mascaradeUser = await userRepository.findUnique(userId);
      if (mascaradeUser !== undefined) {
        cookie(COOKIE_MAESTRO_MASCARADE, userId, {
          httpOnly: false,
          secure: config.environment === 'production'
        });
        cookie(COOKIE_MAESTRO_USER_ROLE, mascaradeUser.roles[0], {
          httpOnly: false,
          secure: config.environment === 'production'
        });
      }
      return {
        status: HttpStatus.OK
      };
    }
  }
} as const satisfies ProtectedSubRouter;
