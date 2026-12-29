import { constants } from 'node:http2';
import express, { type CookieOptions, type Response } from 'express';
import AuthenticationMissingError from 'maestro-shared/errors/authenticationMissingError';
import type { MaestroApiError } from 'maestro-shared/errors/httpError';
import UserPermissionMissingError from 'maestro-shared/errors/userPermissionMissingError';
import {
  type MaestroRouteProtectedMethod,
  type MaestroRoutes,
  type MaestroRouteUnprotectedMethod,
  type ProtectedRoutes,
  type RouteMethod,
  routes,
  type ToRoute,
  type UnprotectedRoutes
} from 'maestro-shared/routes/routes';
import type {
  OrEmpty,
  RouteBody,
  RouteParams,
  RouteQuery,
  RouteResponse
} from 'maestro-shared/routes/routes.infer';
import type { UserAccount } from 'maestro-shared/schema/User/AuthUser';
import type { TokenPayload } from 'maestro-shared/schema/User/TokenPayload';
import {
  hasAccountPermission,
  hasPermission,
  type UserBase
} from 'maestro-shared/schema/User/User';
import type { UserRole } from 'maestro-shared/schema/User/UserRole';
import z, { type ZodObject } from 'zod';
import type {
  EmptyStatus,
  HttpStatus,
  ResponseStatus
} from '../constants/httpStatus';
import { validateRequest } from '../middlewares/validator';
import { executeWithLazyTransaction, type GetTrx } from './lazyTransaction';

type MaestroResponse<
  key extends MaestroRoutes,
  method extends keyof (typeof routes)[key]
> = [RouteResponse<key, method>] extends [never]
  ? undefined
  : RouteResponse<key, method>;

// TODO 2026-12-29 on devrait forcer toujours à avoir response de set en cas d'erreur
type MaestroHandlerResult<
  key extends MaestroRoutes,
  method extends keyof (typeof routes)[key]
> = [MaestroResponse<key, method>] extends [undefined]
  ? { status: HttpStatus; response?: MaestroApiError<string> }
  :
      | { status: ResponseStatus; response: MaestroResponse<key, method> }
      | { status: EmptyStatus; response?: MaestroApiError<string> };

type ResponseMethods = Pick<Response, 'setHeader' | 'clearCookie'> & {
  cookie: (name: string, val: string, options: CookieOptions) => Response;
};
type MaestroRouteMethod<
  key extends MaestroRoutes,
  method extends keyof (typeof routes)[key],
  IsProtected extends boolean
> = (
  request: {
    body: OrEmpty<RouteBody<key, method>>;
    query: OrEmpty<RouteQuery<key, method>>;
    cookies: Record<string, string> | undefined;
  } & (IsProtected extends true
    ? {
        user: UserBase;
        userRole: UserRole;
        account: UserAccount;
        auth: TokenPayload;
      }
    : Record<never, never>),
  params: RouteParams<key>,
  getTrx: GetTrx,
  responseMethods: ResponseMethods
) => Promise<MaestroHandlerResult<key, method>>;

export type ProtectedSubRouter = {
  [key in ProtectedRoutes]?: {
    [method in Exclude<
      MaestroRouteProtectedMethod<key>,
      'params'
    >]: MaestroRouteMethod<key, method, true>;
  };
};

export type UnprotectedSubRouter = {
  [key in UnprotectedRoutes]?: {
    [method in Exclude<
      MaestroRouteUnprotectedMethod<key>,
      'params'
    >]: MaestroRouteMethod<key, method, false>;
  };
};

export const generateRoutes = <
  IsProtected extends boolean,
  T extends ProtectedSubRouter | UnprotectedSubRouter = IsProtected extends true
    ? ProtectedSubRouter
    : UnprotectedSubRouter
>(
  subRouter: T,
  isProtected: IsProtected
) => {
  const router = express.Router();

  (Object.keys(subRouter) as Array<keyof typeof routes>).forEach((route) => {
    (Object.keys(routes[route]) as Array<RouteMethod | 'params'>).forEach(
      (method) => {
        if (method === 'params') {
          return;
        }

        const r = routes[route];
        // @ts-expect-error TS7053
        const conf = r[method] as ToRoute;

        if (isProtected && 'unprotected' in conf) {
          return;
        }
        if (!isProtected && !('unprotected' in conf)) {
          return;
        }

        let toValidate: null | ZodObject<any> = null;
        if ('body' in conf && conf.body !== undefined) {
          toValidate = z.object({
            body: conf.body
          });
        }
        if ('query' in conf && conf.query !== undefined) {
          const toValidateQuery = z.object({
            query: conf.query
          });
          if (toValidate === null) {
            toValidate = toValidateQuery;
          } else {
            toValidate = toValidateQuery.extend(toValidate.shape);
          }
        }
        if ('params' in r && r.params !== undefined) {
          const toValidateQuery = z.object({ params: z.object(r.params) });
          if (toValidate === null) {
            toValidate = toValidateQuery;
          } else {
            toValidate = toValidateQuery.extend(toValidate.shape);
          }
        }

        router[method](route, async (request, response) => {
          let validatedRequest = {
            body: undefined,
            query: undefined,
            params: undefined
          };
          try {
            if (toValidate) {
              // @ts-expect-error TS2739
              validatedRequest = await validateRequest(request, toValidate, {
                skipSanitization: 'skipSanitization' in conf
              });
            }
          } catch (error) {
            console.error(error);
            return response
              .status(constants.HTTP_STATUS_BAD_REQUEST)
              .json(error);
          }

          if ('permissions' in conf || 'accountPermissions' in conf) {
            if (!request.user) {
              throw new AuthenticationMissingError(request.user);
            }

            if ('accountPermissions' in conf) {
              if (
                !hasAccountPermission(
                  request.account.roles,
                  ...conf.accountPermissions
                )
              ) {
                throw new UserPermissionMissingError();
              }
            } else if (conf.permissions !== 'NONE') {
              if (
                !hasPermission(
                  request.userRole as unknown as UserRole,
                  ...conf.permissions
                )
              ) {
                throw new UserPermissionMissingError();
              }
            }
          }

          const responseMethods: ResponseMethods = {
            setHeader: (key, value) => response.setHeader(key, value),
            clearCookie: (key) => response.clearCookie(key),
            cookie: (name: string, val: string, options: CookieOptions) =>
              response.cookie(name, val, options)
          };

          const result = await executeWithLazyTransaction(async (getTrx) => {
            // @ts-expect-error TS2345 Impossible de faire mieux
            const handlerResult = await subRouter[route][method](
              {
                ...validatedRequest,
                user: request.user,
                auth: request.auth,
                userRole: request.userRole,
                account: request.account,
                cookies: request.cookies
              },
              validatedRequest.params,
              getTrx,
              responseMethods
            );
            if ('status' in handlerResult && !('response' in handlerResult)) {
              return { status: handlerResult.status, response: undefined };
            }
            return {
              status: handlerResult.status,
              response:
                handlerResult.response !== undefined &&
                'type' in handlerResult.response &&
                handlerResult.response.type === 'maestro-api-error'
                  ? handlerResult.response
                  : conf.response?.parse(handlerResult.response)
            };
          });
          response.status(result.status).send(result.response);
        });
      }
    );
  });

  return router;
};
