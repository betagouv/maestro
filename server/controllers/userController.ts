import { intersection } from 'lodash-es';
import type { Department } from 'maestro-shared/referential/Department';
import {
  certificationIsRequired,
  companiesIsRequired,
  departmentIsRequired,
  stagesIsRequired,
  UserRefined,
  UserToCreateRefined,
  UserToUpdateRefined,
  userRegions,
  userRegionsForRole
} from 'maestro-shared/schema/User/User';
import {
  canCreateUser,
  canManageUser,
  canManageUsers,
  managementScope,
  managerStages,
  mergeManagedStages
} from 'maestro-shared/schema/User/UserManagement';
import { isNationalRole } from 'maestro-shared/schema/User/UserRole';
import { includesIgnoringAccents } from 'maestro-shared/utils/utils';
import { HttpStatus } from '../constants/httpStatus';
import { laboratoryRepository } from '../repositories/laboratoryRepository';
import { userRepository } from '../repositories/userRepository';
import type { ProtectedSubRouter } from '../routers/routes.type';
import { excelService } from '../services/excelService/excelService';
import { userService } from '../services/userService';

export const usersRouter = {
  '/users/export': {
    get: async ({ query }, _params, _trx, response) => {
      const { label, ...findOptions } = query;

      console.info('Export users', findOptions);

      const [allUsers, laboratories] = await Promise.all([
        userRepository.findMany({
          ...findOptions,
          disabled: findOptions.disabled ?? null
        }),
        laboratoryRepository.findMany()
      ]);

      const users =
        label && label !== ''
          ? allUsers.filter(
              (user) =>
                includesIgnoringAccents(user.name ?? '', label) ||
                includesIgnoringAccents(user.email, label)
            )
          : allUsers;

      const buffer = await excelService.generateUsersExportExcel(
        users,
        laboratories
      );

      const fileName = 'utilisateurs.xlsx';

      response.setHeader(
        'Content-disposition',
        `inline; filename=${encodeURIComponent(fileName)}`
      );
      response.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      response.setHeader('Content-Length', `${buffer.length}`);

      return { status: HttpStatus.OK, response: buffer };
    }
  },
  '/users/:userId': {
    get: async ({ user: authUser, userRole }, { userId }) => {
      console.info('Get user', userId);

      const user = await userRepository.findUnique(userId);

      if (!user) {
        return { status: HttpStatus.NOT_FOUND };
      }

      if (
        intersection(userRegions(user), userRegionsForRole(authUser, userRole))
          .length === 0
      ) {
        return { status: HttpStatus.FORBIDDEN };
      }

      return { status: HttpStatus.OK, response: UserRefined.parse(user) };
    },
    put: async ({ body, account }, { userId }) => {
      console.info('Update user', body);

      const userToUpdate = await userRepository.findUnique(userId);
      if (!userToUpdate) {
        return { status: HttpStatus.NOT_FOUND };
      }

      if (!canManageUser(account, userToUpdate)) {
        return { status: HttpStatus.FORBIDDEN };
      }

      const mergedUser = {
        ...body,
        stages: mergeManagedStages(account, body.stages, userToUpdate.stages)
      };

      if (!canManageUser(account, { ...mergedUser, id: userId })) {
        return { status: HttpStatus.FORBIDDEN };
      }

      if (!UserToUpdateRefined.safeParse(mergedUser).success) {
        return { status: HttpStatus.BAD_REQUEST };
      }

      await userService.update(mergedUser, userId);
      return { status: HttpStatus.OK };
    }
  },
  '/users/:userId/certification': {
    put: async ({ body, account }, { userId }) => {
      console.info('Update user certification', userId, body);

      const user = await userRepository.findUnique(userId);
      if (!user) {
        return { status: HttpStatus.NOT_FOUND };
      }

      if (!canManageUser(account, user)) {
        return { status: HttpStatus.FORBIDDEN };
      }

      await userService.update({ certified: body.certified }, userId);
      return { status: HttpStatus.OK };
    }
  },
  '/users': {
    get: async ({ user, userRole, account, query }) => {
      // TODO à revoir, cette route est utilisées par plusieurs écrans (utilisateurs, filtre et prélèvement)
      // dans utilisateurs on ne prend pas en compte le role actif, alors que dans les autres oui, il faudrait revoir tout ça...
      const scope = managementScope(account);
      const findOptions = canManageUsers(account)
        ? {
            ...query,
            disabled: query.disabled ?? null,
            region: scope === 'national' ? query.region : account.region,
            department:
              scope === 'departmental'
                ? (account.department as Department)
                : query.department,
            stages: managerStages(account) ?? query.stages
          }
        : {
            ...query,
            disabled: query.disabled ?? null,
            region: isNationalRole(userRole) ? query.region : user.region,
            department: departmentIsRequired({
              ...user,
              roles: [userRole]
            })
              ? (user.department as Department)
              : query.department,
            companySirets: companiesIsRequired({
              ...user,
              roles: [userRole]
            })
              ? user.companies.map((company) => company.siret)
              : query.companySirets,
            stages: stagesIsRequired({
              ...user,
              roles: [userRole]
            })
              ? user.stages
              : query.stages
          };

      console.info('Find users', findOptions);

      const users = await userRepository.findMany(findOptions);

      return { status: HttpStatus.OK, response: users };
    },
    post: async ({ body, account }) => {
      console.info('Create user', body);

      if (!canCreateUser(account, body)) {
        return { status: HttpStatus.FORBIDDEN };
      }

      const userToCreate = {
        ...body,
        stages: mergeManagedStages(account, body.stages),
        name: null,
        certified: !certificationIsRequired(body)
      };

      if (!UserToCreateRefined.safeParse(userToCreate).success) {
        return { status: HttpStatus.BAD_REQUEST };
      }

      const user = await userRepository.findOne(body.email);
      if (user) {
        if (user.disabled) {
          return {
            status: HttpStatus.BAD_REQUEST,
            response: {
              type: 'maestro-api-error',
              message: "L'utilisateur a été précédemment désactivé"
            }
          };
        }
        return {
          status: HttpStatus.BAD_REQUEST,
          response: {
            type: 'maestro-api-error',
            message: 'Utilisateur déjà existant'
          }
        };
      }
      await userService.insert(userToCreate);
      return { status: HttpStatus.CREATED };
    }
  }
} as const satisfies ProtectedSubRouter;
