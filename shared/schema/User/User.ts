import { intersection, isNil } from 'lodash-es';
import { type RefinementCtx, z } from 'zod';
import {
  type Department,
  departementValidator
} from '../../referential/Department';
import { Region, RegionList, Regions } from '../../referential/Region';
import { SlaughterhouseStage, Stage } from '../../referential/Stage';
import type { Nullable } from '../../utils/typescript';
import { superRefineSchema } from '../../utils/zod';
import { Company } from '../Company/Company';
import { ProgrammingSubPlan } from '../ProgrammingPlan/ProgrammingSubPlan';
import type { UserPermission } from './UserPermission';
import {
  isDepartmentalRole,
  isNationalRole,
  isRegionalRole,
  UserRole,
  UserRolePermissions
} from './UserRole';

export const UserBase = z.object({
  id: z.guid(),
  email: z.email({ error: 'Veuillez renseigner un email valide.' }),
  name: z.string().nullable(),
  stages: z.array(Stage),
  programmingSubPlans: z.array(ProgrammingSubPlan),
  roles: z.array(UserRole).min(1, 'Veuillez renseigner au moins un rôle.'),
  region: Region.nullable(),
  department: departementValidator.nullable(),
  companies: z.array(Company),
  laboratoryId: z.string().nullable(),
  disabled: z.boolean(),
  certified: z.boolean()
});

export const userChecks = <
  T extends Pick<
    UserBase,
    'region' | 'roles' | 'department' | 'stages' | 'companies' | 'laboratoryId'
  >
>(
  user: T,
  ctx: RefinementCtx<T>
) => {
  if (user.stages.length === 0 && stagesIsRequired(user)) {
    ctx.addIssue({
      code: 'custom',
      path: ['stages'],
      message: 'Au moins un stade de prélèvement est obligatoire pour ce rôle.'
    });
  }
  if (!user.region && regionIsRequired(user)) {
    ctx.addIssue({
      code: 'custom',
      path: ['region'],
      message: 'La région est obligatoire pour ce rôle.'
    });
  }
  if (user.department && !departmentIsRequired(user)) {
    ctx.addIssue({
      code: 'custom',
      path: ['department'],
      message: 'Ce rôle ne peut pas être lié à un département.'
    });
  }
  if (departmentIsRequired(user) && !user.department) {
    ctx.addIssue({
      code: 'custom',
      path: ['department'],
      message: 'Le département est obligatoire pour ce rôle.'
    });
  }

  if (
    (!user.companies || user.companies.length === 0) &&
    companiesIsRequired(user)
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['companies'],
      message: 'Un abattoir est obligatoire pour ce rôle.'
    });
  }

  if (!user.laboratoryId && laboratoryIsRequired(user)) {
    ctx.addIssue({
      code: 'custom',
      path: ['laboratoryId'],
      message: 'Le laboratoire est obligatoire pour ce rôle.'
    });
  }
};

export const UserRefined = superRefineSchema(
  z.object({
    ...UserBase.shape
  }),
  userChecks
);

export const UserToSave = z.object(UserBase.shape).omit({
  id: true,
  name: true,
  programmingSubPlans: true,
  certified: true
});

export const UserToCreateRefined = superRefineSchema(UserToSave, userChecks);
export type UserToCreateRefined = z.infer<typeof UserToCreateRefined>;

export const UserToUpdateRefined = superRefineSchema(UserToSave, userChecks);

export type UserToUpdateRefined = z.infer<typeof UserToUpdateRefined>;

export const Sampler = z.object(UserRefined.shape).pick({
  id: true,
  name: true
});

export const UserListItem = UserBase.omit({ programmingSubPlans: true }).extend(
  {
    createdAt: z.coerce.date()
  }
);

export type UserRefined = z.infer<typeof UserRefined>;
export type UserBase = z.infer<typeof UserBase>;
export type Sampler = z.infer<typeof Sampler>;
export type UserListItem = z.infer<typeof UserListItem>;

export const userRegionsForRole = (
  user: Pick<UserBase, 'region'>,
  userRole: UserRole
): Region[] =>
  user
    ? isNationalRole(userRole)
      ? RegionList
      : !isNil(user.region)
        ? [user.region]
        : []
    : [];

export const userRegions = (
  user: Pick<UserBase, 'region' | 'roles'>
): Region[] =>
  user?.roles?.some((role) => isNationalRole(role))
    ? RegionList
    : !isNil(user?.region)
      ? [user.region]
      : [];

export const userDepartmentsForRole = (
  user: Pick<UserBase, 'region' | 'department'>,
  userRole: UserRole
): Department[] =>
  user?.department
    ? [user.department]
    : userRegionsForRole(user, userRole).flatMap(
        (region) => Regions[region].departments
      );

export const hasPermission = (
  userRole: UserRole,
  ...permissions: UserPermission[]
) => intersection(permissions, UserRolePermissions[userRole]).length > 0;

export const hasAccountPermission = (
  userRoles: UserRole[],
  ...permissions: UserPermission[]
) => userRoles.some((userRole) => hasPermission(userRole, ...permissions));

export const ANS94ALnrEtmId = crypto.randomUUID();
export const ANS94ALnrPestId = crypto.randomUUID();
export const CAP29Id = crypto.randomUUID();
export const CER30Id = crypto.randomUUID();
export const GIR49Id = crypto.randomUUID();
export const LDA17Id = crypto.randomUUID();
export const LDA21Id = crypto.randomUUID();
export const LDA22Id = crypto.randomUUID();
export const LDA31Id = crypto.randomUUID();
export const LDA66Id = crypto.randomUUID();
export const LDA72Id = crypto.randomUUID();
export const LDA85Id = crypto.randomUUID();
export const LDA87Id = crypto.randomUUID();
export const SCL34Id = crypto.randomUUID();
export const SCL91Id = crypto.randomUUID();

export const DummyLaboratoryIds = [
  ANS94ALnrEtmId,
  ANS94ALnrPestId,
  CAP29Id,
  CER30Id,
  GIR49Id,
  LDA17Id,
  LDA21Id,
  LDA22Id,
  LDA31Id,
  LDA66Id,
  LDA72Id,
  LDA85Id,
  LDA87Id,
  SCL34Id,
  SCL91Id
];

export const PPVDummyLaboratoryIds = [
  CAP29Id,
  CER30Id,
  GIR49Id,
  LDA66Id,
  LDA72Id,
  SCL34Id,
  SCL91Id
];

export const worksInSlaughterhouse = (
  user: Pick<Nullable<UserRefined>, 'stages' | 'roles'>
): boolean =>
  (user.roles?.includes('Sampler') &&
    user.stages?.includes(SlaughterhouseStage)) ??
  false;

export const companiesIsRequired = (
  user: Pick<Nullable<UserRefined>, 'stages' | 'roles'>
): boolean => worksInSlaughterhouse(user);

export const regionIsRequired = (
  user: Pick<Nullable<UserRefined>, 'roles'>
): boolean =>
  user.roles?.some(
    (role) =>
      isRegionalRole(role) || isDepartmentalRole(role) || role === 'Sampler'
  ) ?? false;

export const departmentIsRequired = (
  user: Pick<Nullable<UserRefined>, 'stages' | 'roles'>
): boolean =>
  (user.roles?.some((role) => isDepartmentalRole(role)) ||
    (user.roles?.includes('Sampler') &&
      user.stages?.some((s) => s !== 'PRODUCTION_PRIMAIRE_VEGETALE'))) ??
  false;

export const programmingSubPlansAreRestricted = (
  user: Pick<Nullable<UserRefined>, 'roles'>
): boolean =>
  !user.roles?.includes('AdministratorMaestro') &&
  !user.roles?.includes('AdministratorBGIR') &&
  !user.roles?.includes('LaboratoryUser') &&
  !user.roles?.includes('LaboratoryOffice');

export const stagesIsRequired = (
  user: Pick<Nullable<UserRefined>, 'roles'>
): boolean =>
  programmingSubPlansAreRestricted(user) &&
  !user.roles?.includes('NationalCoordinator');

export const laboratoryIsRequired = (
  user: Pick<Nullable<UserRefined>, 'roles'>
): boolean => user.roles?.includes('LaboratoryUser') ?? false;

export const certificationIsRequired = (
  user: Pick<Nullable<UserRefined>, 'roles'>
): boolean => user.roles?.length === 1 && user.roles[0] === 'Sampler';

export const canSignIn = (
  user: Pick<UserBase, 'disabled' | 'certified'>
): boolean => !user.disabled && user.certified;
