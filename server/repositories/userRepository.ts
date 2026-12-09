import { type Expression, type ExpressionBuilder, sql } from 'kysely';
import { jsonArrayFrom } from 'kysely/helpers/postgres';
import { isNil } from 'lodash-es';
import { FindUserOptions } from 'maestro-shared/schema/User/FindUserOptions';
import {
  UserListItem,
  type UserRefined
} from 'maestro-shared/schema/User/User';
import { assertUnreachable } from 'maestro-shared/utils/typescript';
import { toArray } from 'maestro-shared/utils/utils';
import z from 'zod';
import { knexInstance as db } from './db';
import { executeTransaction, kysely } from './kysely';
import { type DB, toSqlArray } from './kysely.type';

export const usersTable = 'users';
const userCompaniesTable = 'user_companies';

// Type interne pour l'accès knex direct (seeds) — `programmingSubPlans` est dérivé
type UserRow = Omit<UserRefined, 'programmingSubPlans' | 'companies'>;

// `programmingSubPlans` est dérivé : toléré en entrée, jamais écrit en base.
type UserToWrite = Omit<
  UserRefined,
  'id' | 'loggedSecrets' | 'name' | 'programmingSubPlans'
> &
  Partial<Pick<UserRefined, 'name' | 'programmingSubPlans'>>;
export const Users = () => db<UserRow>(usersTable);

const UserCompany = z.object({
  userId: z.guid(),
  companySiret: z.string()
});

type UserCompany = z.infer<typeof UserCompany>;

export const UserCompanies = () => db<UserCompany>(userCompaniesTable);

const findUnique = async (
  userId: string
): Promise<(UserRefined & { loggedSecrets: string[] }) | undefined> => {
  console.info('Get User with id', userId);

  return kysely
    .selectFrom('users')
    .selectAll()
    .where('id', '=', userId)
    .select((eb) => [
      companies(eb.ref('users.id'), eb).as('companies'),
      programmingSubPlansList(eb).as('programmingSubPlans')
    ])
    .executeTakeFirst();
};

const findOne = async (email: string): Promise<UserRefined | undefined> => {
  console.info('Find user with email', email.toLowerCase());
  return kysely
    .selectFrom('users')
    .selectAll()
    .where('email', '=', email.toLowerCase())
    .select((eb) => [
      companies(eb.ref('users.id'), eb).as('companies'),
      programmingSubPlansList(eb).as('programmingSubPlans')
    ])
    .executeTakeFirst();
};

const companies = (
  userId: Expression<string>,
  db: ExpressionBuilder<DB, 'users'>
) => {
  return jsonArrayFrom(
    db
      .selectFrom('companies')
      .leftJoin(
        'userCompanies',
        'companies.siret',
        'userCompanies.companySiret'
      )
      .selectAll('companies')
      .whereRef('userCompanies.userId', '=', userId)
  );
};

const programmingSubPlansList = (db: ExpressionBuilder<DB, 'users'>) => {
  return jsonArrayFrom(
    db
      .selectFrom('programmingSubPlans')
      .selectAll('programmingSubPlans')
      .where((eb) =>
        eb.or([
          eb(
            sql<boolean>`jsonb_path_query_array(programming_sub_plans.stages, '$[*].stage') ?| "users"."stages"`,
            '=',
            true
          ),
          eb(
            'programmingSubPlans.programmingPlanId',
            'in',
            eb
              .selectFrom('programmingPlanNationalCoordinators')
              .select('programmingPlanNationalCoordinators.programmingPlanId')
              .whereRef(
                'programmingPlanNationalCoordinators.userId',
                '=',
                'users.id'
              )
          )
        ])
      )
  );
};

// Force to specify disabled
type FindManyOptions = Omit<FindUserOptions, 'disabled'> & {
  disabled: boolean | null;
};

const findMany = async (
  findOptions: FindManyOptions
): Promise<UserListItem[]> => {
  console.info('Find users', findOptions);

  if (findOptions.ids?.length === 0) {
    return [];
  }

  let query = kysely
    .selectFrom('users')
    .selectAll()
    .select((eb) => [companies(eb.ref('users.id'), eb).as('companies')])
    .orderBy('name');

  for (const option of FindUserOptions.keyof().options) {
    switch (option) {
      case 'ids':
        if (!isNil(findOptions.ids)) {
          query = query.where('id', 'in', findOptions.ids);
        }
        break;
      case 'region':
        if (!isNil(findOptions.region)) {
          query = query.where('region', '=', findOptions.region);
        }
        break;
      case 'department':
        if (!isNil(findOptions.department)) {
          query = query.where('department', '=', findOptions.department);
        }
        break;
      case 'regions':
        if (!isNil(findOptions.regions) && findOptions.regions.length > 0) {
          query = query.where('region', 'in', findOptions.regions);
        }
        break;
      case 'departments':
        if (
          !isNil(findOptions.departments) &&
          findOptions.departments.length > 0
        ) {
          query = query.where('department', 'in', findOptions.departments);
        }
        break;
      case 'roles':
        if (!isNil(findOptions.roles) && findOptions.roles.length > 0) {
          query = query.where('roles', '&&', toSqlArray(findOptions.roles));
        }
        break;
      case 'stages':
        if (!isNil(findOptions.stages) && findOptions.stages.length > 0) {
          query = query.where(
            'stages',
            '&&',
            toSqlArray(toArray(findOptions.stages) ?? [])
          );
        }
        break;
      case 'companySirets':
        if (
          !isNil(findOptions.companySirets) &&
          findOptions.companySirets.length > 0
        ) {
          query = query.where('id', 'in', (eb) =>
            eb
              .selectFrom('userCompanies')
              .select('userId')
              .where('companySiret', 'in', findOptions.companySirets ?? [])
          );
        }
        break;
      case 'laboratoryIds':
        if (
          !isNil(findOptions.laboratoryIds) &&
          findOptions.laboratoryIds.length > 0
        ) {
          query = query.where('laboratoryId', 'in', findOptions.laboratoryIds);
        }
        break;
      case 'disabled':
        if (!isNil(findOptions.disabled)) {
          query = query.where('disabled', 'is', findOptions.disabled);
        }
        break;
      case 'certified':
        if (!isNil(findOptions.certified)) {
          query = query.where('certified', 'is', findOptions.certified);
        }
        break;
      case 'createdFrom':
        if (!isNil(findOptions.createdFrom)) {
          query = query.where(
            'createdAt',
            '>=',
            sql<Date>`${findOptions.createdFrom}::date`
          );
        }
        break;
      case 'createdTo':
        if (!isNil(findOptions.createdTo)) {
          query = query.where(
            'createdAt',
            '<',
            sql<Date>`${findOptions.createdTo}::date + interval '1 day'`
          );
        }
        break;
      default:
        assertUnreachable(option);
    }
  }

  console.debug('Executing user findMany query:', query.compile().sql);

  const users = (await query.execute()) as unknown as UserListItem[];
  return users.map((u) => UserListItem.parse(u));
};

const insert = async (user: UserToWrite): Promise<void> => {
  const { companies, programmingSubPlans: _derived, ...rest } = user;
  const newUser = {
    ...rest,
    email: rest.email.toLowerCase()
  };

  await executeTransaction(async (trx) => {
    const result = await trx
      .insertInto('users')
      .values(newUser)
      .returning('id')
      .executeTakeFirst();

    if (result && companies && companies.length > 0) {
      const uniqueSirets = [...new Set(companies.map((c) => c.siret))];
      await trx
        .insertInto('userCompanies')
        .values(
          uniqueSirets.map((siret) => ({
            userId: result.id,
            companySiret: siret
          }))
        )
        .execute();
    }
  });
};

const update = async (
  partialUser: Partial<UserToWrite>,
  id: UserRefined['id']
): Promise<void> => {
  const { companies, programmingSubPlans: _derived, ...rest } = partialUser;
  const toUpdate = { ...rest };

  await executeTransaction(async (trx) => {
    if (companies !== undefined) {
      await trx.deleteFrom('userCompanies').where('userId', '=', id).execute();
      if (companies && companies.length > 0) {
        const uniqueSirets = [...new Set(companies.map((c) => c.siret))];
        await trx
          .insertInto('userCompanies')
          .values(
            uniqueSirets.map((siret) => ({ userId: id, companySiret: siret }))
          )
          .execute();
      }
    }
    if (Object.keys(toUpdate).length) {
      await trx
        .updateTable('users')
        .set({ ...toUpdate, email: toUpdate.email?.toLowerCase() })
        .where('id', '=', id)
        .execute();
    }
  });
};

const addLoggedSecret = async (
  secret: string,
  id: UserRefined['id']
): Promise<void> => {
  await kysely
    .updateTable('users')
    .set({ loggedSecrets: sql`logged_secrets || '{"${sql.raw(secret)}"}'` })
    .where('id', '=', id)
    .execute();
};

const deleteLoggedSecret = async (
  secret: string,
  id: UserRefined['id']
): Promise<void> => {
  await kysely
    .updateTable('users')
    .set({
      loggedSecrets: sql`array_remove(logged_secrets, '${sql.raw(secret)}')`
    })
    .where('id', '=', id)
    .execute();
};

export const userRepository = {
  findUnique,
  findOne,
  findMany,
  update,
  insert,
  addLoggedSecret,
  deleteLoggedSecret
};
