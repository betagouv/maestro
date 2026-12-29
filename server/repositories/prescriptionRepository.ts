import type { Knex } from 'knex';
import { sql } from 'kysely';
import { intersection, isNil, omit, omitBy, uniq } from 'lodash-es';
import { RegionList, Regions } from 'maestro-shared/referential/Region';
import { SlaughterhouseStage } from 'maestro-shared/referential/Stage';
import type { MatrixKind } from 'maestro-shared/schema/Matrix/MatrixReferential';
import type { FindPrescriptionOptions } from 'maestro-shared/schema/Prescription/FindPrescriptionOptions';
import { Prescription } from 'maestro-shared/schema/Prescription/Prescription';
import type { ProgrammingPlanContext } from 'maestro-shared/schema/ProgrammingPlan/Context';
import type { ProgrammingPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanId';
import {
  isPPVSubPlan,
  PPVSubPlanNumberPrefix,
  type ProgrammingSubPlan,
  type ProgrammingSubPlanId
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import {
  getSubPlanMatrixKinds,
  type SubPlanMatrices
} from 'maestro-shared/schema/ProgrammingPlan/SubPlanMatrices';
import type { PendingChangeVisibility } from 'maestro-shared/schema/User/UserRole';
import { knexInstance as db } from './db';
import { kysely, newKysely2 } from './kysely';
import type { NewKyselyMaestro } from './kysely.helpers';
import { toSqlArray } from './kysely.type';
import { localPrescriptionSubstanceKindsLaboratoriesTable } from './localPrescriptionSubstanceKindLaboratoryRepository';
import { programmingPlansTableView } from './programmingPlanRepository';
import { programmingSubPlansTable } from './programmingSubPlanRepository';
import { userRepository } from './userRepository';

export const prescriptionsTable = 'prescriptions';
const localPrescriptionsTable = 'local_prescriptions';
const localPrescriptionChangesTable = 'local_prescription_changes';
const prescriptionChangesTable = 'prescription_changes';

export const Prescriptions = () => db<Prescription>(prescriptionsTable);

const programmingPlanIdColumn = `${programmingSubPlansTable}.programming_plan_id`;

const matrixKindsFilter = (
  findOptions: FindPrescriptionOptions
): MatrixKind[] | undefined =>
  findOptions.matrixKinds?.length ? findOptions.matrixKinds : undefined;

const subPlanIdsFilter = async (
  findOptions: FindPrescriptionOptions
): Promise<ProgrammingSubPlanId[] | undefined> => {
  const filters: ProgrammingSubPlanId[][] = [];

  if (findOptions.programmingSubPlanIds?.length) {
    filters.push(findOptions.programmingSubPlanIds);
  }

  if (findOptions.subPlanStage || findOptions.coordinatorIds?.length) {
    const coordinatorIds = findOptions.coordinatorIds;
    const stages = coordinatorIds?.length
      ? uniq(
          (
            await userRepository.findMany({
              roles: ['NationalCoordinator'],
              disabled: false
            })
          )
            .filter((user) => coordinatorIds.includes(user.id))
            .flatMap((user) => user.stages)
        )
      : [];

    const subPlanStage = findOptions.subPlanStage;
    const subPlanIds = await kysely
      .selectFrom('programmingSubPlans')
      .select('id')
      .$if(!isNil(subPlanStage), (qb) =>
        qb.where(
          sql<boolean>`stages @> ${JSON.stringify([{ stage: subPlanStage }])}::jsonb`
        )
      )
      .$if(!!coordinatorIds?.length, (qb) =>
        qb.where(
          sql<boolean>`jsonb_path_query_array(stages, '$[*].stage') ?| ${toSqlArray(stages)}`
        )
      )
      .execute()
      .then((rows) => rows.map((row) => row.id));

    filters.push(subPlanIds);
  }

  return filters.length === 0
    ? undefined
    : filters.reduce((acc, ids) => intersection(acc, ids));
};

const effectiveChangeJoin = (
  kind: 'sampleCount' | 'laboratories',
  visibility: PendingChangeVisibility | undefined,
  localAlias: string
): [string, string[]] => [
  `left join lateral (
      select c.sample_count, c.substance_kinds_laboratories
      from ${localPrescriptionChangesTable} c
      where c.prescription_id = ${localAlias}.prescription_id
        and c.region = ${localAlias}.region
        and c.department = ${localAlias}.department
        and c.company_siret = ${localAlias}.company_siret
        and c.kind = ?
        and c.applied_at is null
        and (c.diffused_at is not null ${visibility?.echelon ? 'or c.echelon = ?' : ''})
      order by c.changed_at desc
      limit 1
    ) eff on true`,
  visibility?.echelon ? [kind, visibility.echelon] : [kind]
];

const scopedLocalPrescriptions = (
  builder: Knex.QueryBuilder,
  findOptions: FindPrescriptionOptions,
  alias: string
) => {
  builder.whereRaw(`${alias}.prescription_id = ${prescriptionsTable}.id`);
  if (findOptions.region) {
    builder.where(`${alias}.region`, findOptions.region);
  }
  if (findOptions.department) {
    builder.where(`${alias}.department`, findOptions.department);
  }
};

const applyLocalPrescriptionFilters = (
  builder: Knex.QueryBuilder,
  findOptions: FindPrescriptionOptions,
  visibility?: PendingChangeVisibility
) => {
  const seesUnapplied = visibility?.seesUnappliedChanges !== false;

  if (findOptions.withSampleCountOnly) {
    builder.where((where) => {
      where.whereExists((exists) => {
        exists
          .select(db.raw('1'))
          .from(`${localPrescriptionsTable} as lp`)
          .modify((query) => {
            if (seesUnapplied) {
              query.joinRaw(
                ...effectiveChangeJoin('sampleCount', visibility, 'lp')
              );
              query.whereRaw('coalesce(eff.sample_count, lp.sample_count) > 0');
            } else {
              query.where('lp.sample_count', '>', 0);
            }
            scopedLocalPrescriptions(query, findOptions, 'lp');
          });
      });

      if (seesUnapplied) {
        where.orWhereExists((exists) => {
          exists
            .select(db.raw('1'))
            .from(`${localPrescriptionChangesTable} as c`)
            .whereRaw(`c.prescription_id = ${prescriptionsTable}.id`)
            .where('c.kind', 'sampleCount')
            .whereNull('c.applied_at')
            .where('c.sample_count', '>', 0)
            .modify((query) => {
              query.where((sub) => {
                sub.whereNotNull('c.diffused_at');
                if (visibility?.echelon) {
                  sub.orWhere('c.echelon', visibility.echelon);
                }
              });
              query.whereNotExists((newer) => {
                newer
                  .select(db.raw('1'))
                  .from(`${localPrescriptionChangesTable} as newer`)
                  .whereRaw('newer.prescription_id = c.prescription_id')
                  .whereRaw('newer.region = c.region')
                  .whereRaw('newer.department = c.department')
                  .whereRaw('newer.company_siret = c.company_siret')
                  .where('newer.kind', 'sampleCount')
                  .whereNull('newer.applied_at')
                  .whereRaw('newer.changed_at > c.changed_at')
                  .where((sub) => {
                    sub.whereNotNull('newer.diffused_at');
                    if (visibility?.echelon) {
                      sub.orWhere('newer.echelon', visibility.echelon);
                    }
                  });
              });
              if (findOptions.region) {
                query.where('c.region', findOptions.region);
              }
              if (findOptions.department) {
                query.where('c.department', findOptions.department);
              }
            });
        });
      }
    });
  }

  if (findOptions.laboratoryIds?.length) {
    const laboratoryIds = findOptions.laboratoryIds;
    builder.whereExists((exists) => {
      exists
        .select(db.raw('1'))
        .from(`${localPrescriptionSubstanceKindsLaboratoriesTable} as skl`)
        .whereRaw(`skl.prescription_id = ${prescriptionsTable}.id`)
        .whereIn('skl.laboratory_id', laboratoryIds)
        .modify((query) => {
          if (findOptions.region) {
            query.where('skl.region', findOptions.region);
          }
          if (findOptions.department) {
            query.where('skl.department', findOptions.department);
          }
        });
    });
  }

  if (findOptions.missingLaboratory) {
    builder.whereRaw(
      missingLaboratoryExpression(findOptions, visibility),
      scopeBindings(findOptions, visibility)
    );
  }

  if (findOptions.missingDistribution) {
    builder.whereRaw(...missingDistributionExpression(findOptions, visibility));
  }

  if (findOptions.withNovelty) {
    builder.whereRaw(...noveltyExpression(findOptions, visibility));
  }
};

const scopeBindings = (
  findOptions: FindPrescriptionOptions,
  visibility?: PendingChangeVisibility
): Record<string, string> =>
  omitBy(
    {
      region: findOptions.region,
      department: findOptions.department,
      echelon:
        visibility?.seesUnappliedChanges === false
          ? undefined
          : visibility?.echelon
    },
    isNil
  ) as Record<string, string>;

const effectiveSampleCount = (
  alias: string,
  visibility?: PendingChangeVisibility
): string =>
  visibility?.seesUnappliedChanges === false
    ? `${alias}.sample_count`
    : `coalesce((
        select c.sample_count from ${localPrescriptionChangesTable} c
        where c.prescription_id = ${alias}.prescription_id
          and c.region = ${alias}.region
          and c.department = ${alias}.department
          and c.company_siret = ${alias}.company_siret
          and c.kind = 'sampleCount'
          and c.applied_at is null
          and (c.diffused_at is not null ${visibility?.echelon ? 'or c.echelon = :echelon' : ''})
        order by c.changed_at desc
        limit 1
      ), ${alias}.sample_count)`;

const draftOnlyChildSum = (
  childFilter: (alias: string) => string,
  visibility?: PendingChangeVisibility
): string =>
  visibility?.seesUnappliedChanges === false
    ? '0'
    : `coalesce((
        select sum(draft.sample_count)
        from (
          select distinct on (c.region, c.department, c.company_siret)
            c.sample_count
          from ${localPrescriptionChangesTable} c
          where c.prescription_id = ${prescriptionsTable}.id
            and c.kind = 'sampleCount'
            and c.applied_at is null
            and (c.diffused_at is not null ${visibility?.echelon ? 'or c.echelon = :echelon' : ''})
            ${childFilter('c')}
            and not exists (
              select 1 from ${localPrescriptionsTable} lp2
              where lp2.prescription_id = c.prescription_id
                and lp2.region = c.region
                and lp2.department = c.department
                and lp2.company_siret = c.company_siret
            )
          order by c.region, c.department, c.company_siret, c.changed_at desc
        ) draft
      ), 0)`;

const effectiveChildSum = (
  childFilter: (alias: string) => string,
  visibility?: PendingChangeVisibility
): string => `(coalesce((
    select sum(${effectiveSampleCount('lp', visibility)})
    from ${localPrescriptionsTable} lp
    where lp.prescription_id = ${prescriptionsTable}.id
      ${childFilter('lp')}
  ), 0) + ${draftOnlyChildSum(childFilter, visibility)})`;

const distributedToSlaughterhouses = (
  findOptions: FindPrescriptionOptions,
  visibility?: PendingChangeVisibility
) => `
  coalesce((
    select ${effectiveSampleCount('lp', visibility)}
    from ${localPrescriptionsTable} lp
    where lp.prescription_id = ${prescriptionsTable}.id
      and lp.company_siret = 'None'
      ${findOptions.region ? 'and lp.region = :region' : ''}
      ${findOptions.department ? 'and lp.department = :department' : ''}
    limit 1
  ), 0) <> ${effectiveChildSum(
    (alias) => `
      and ${alias}.company_siret <> 'None'
      ${findOptions.region ? `and ${alias}.region = :region` : ''}
      ${findOptions.department ? `and ${alias}.department = :department` : ''}`,
    visibility
  )}`;

const distributedToDepartments = (visibility?: PendingChangeVisibility) => `
  coalesce((
    select ${effectiveSampleCount('lp', visibility)}
    from ${localPrescriptionsTable} lp
    where lp.prescription_id = ${prescriptionsTable}.id
      and lp.region = :region
      and lp.department = 'None'
      and lp.company_siret = 'None'
    limit 1
  ), 0) <> ${effectiveChildSum(
    (alias) => `
      and ${alias}.region = :region
      and ${alias}.department <> 'None'
      and ${alias}.company_siret = 'None'`,
    visibility
  )}`;

const effectivePrescriptionSampleCount = (
  visibility?: PendingChangeVisibility
): string =>
  visibility?.echelon === 'National'
    ? `coalesce((
        select pc.sample_count
        from ${prescriptionChangesTable} pc
        where pc.prescription_id = ${prescriptionsTable}.id
          and pc.diffused_at is null
        order by pc.changed_at desc
        limit 1
      ), ${prescriptionsTable}.sample_count, 0)`
    : `coalesce(${prescriptionsTable}.sample_count, 0)`;

const distributedToRegions = (visibility?: PendingChangeVisibility) => `
  (${effectivePrescriptionSampleCount(visibility)} = 0
   or ${effectivePrescriptionSampleCount(visibility)} <> ${effectiveChildSum(
     (alias) => `
      and ${alias}.department = 'None'
      and ${alias}.company_siret = 'None'`,
     visibility
   )})`;

const hasDepartmentalEchelonExpression = `not exists (
  select 1 from ${programmingSubPlansTable} sibling
  where sibling.programming_plan_id = ${programmingPlanIdColumn}
    and sibling.sub_plan_number like '${PPVSubPlanNumberPrefix}%'
)`;

const missingDistributionExpression = (
  findOptions: FindPrescriptionOptions,
  visibility?: PendingChangeVisibility
): [string, Record<string, string>] => {
  const bindings = scopeBindings(findOptions, visibility);

  if (findOptions.department) {
    return [
      `case when ${programmingSubPlansTable}.stages @> '[{"stage": "${SlaughterhouseStage}"}]'
       then ${distributedToSlaughterhouses(findOptions, visibility)}
       else false
       end`,
      bindings
    ];
  }

  if (findOptions.region) {
    return [
      `case when ${hasDepartmentalEchelonExpression}
       then ${distributedToDepartments(visibility)}
       else false
       end`,
      bindings
    ];
  }

  return [distributedToRegions(visibility), bindings];
};

const viewedAtColumn = (visibility?: PendingChangeVisibility): string => {
  switch (visibility?.audience) {
    case 'Applied':
      return 'applied_changes_viewed_at';
    case 'Admin':
      return 'admin_changes_viewed_at';
    case 'Departmental':
      return 'departmental_changes_viewed_at';
    default:
      return 'changes_viewed_at';
  }
};

const noveltyExpression = (
  findOptions: FindPrescriptionOptions,
  visibility?: PendingChangeVisibility
): [string, string[]] => [
  `exists (
     select 1 from ${localPrescriptionChangesTable} c
     where c.prescription_id = ${prescriptionsTable}.id
       and c.kind = 'sampleCount'
       and c.${viewedAtColumn(visibility)} is null
       and c.diffused_at is not null
       and c.company_siret = 'None'
       ${visibility?.echelon ? 'and c.echelon <> ?' : ''}
       ${visibility?.seesUnappliedChanges === false ? 'and c.applied_at is not null' : ''}
       ${findOptions.region ? 'and c.region = ?' : ''}
       and c.department ${findOptions.department ? '= ?' : "= 'None'"}
   )`,
  [
    ...(visibility?.echelon ? [visibility.echelon] : []),
    ...(findOptions.region ? [findOptions.region] : []),
    ...(findOptions.department ? [findOptions.department] : [])
  ]
];

const findUnique = async (id: string): Promise<Prescription | undefined> => {
  console.info('Find prescription by id', id);
  return Prescriptions()
    .where({ id })
    .first()
    .then((_) => _ && Prescription.parse(omitBy(_, isNil)));
};

interface ResolvedFilters {
  matrixKinds: MatrixKind[] | undefined;
  subPlanIds: ProgrammingSubPlanId[] | undefined;
}

const resolveFilters = async (
  findOptions: FindPrescriptionOptions
): Promise<ResolvedFilters> => ({
  matrixKinds: matrixKindsFilter(findOptions),
  subPlanIds: await subPlanIdsFilter(findOptions)
});

const buildFindQuery = (
  findOptions: FindPrescriptionOptions,
  { matrixKinds, subPlanIds }: ResolvedFilters,
  visibility?: PendingChangeVisibility
): Knex.QueryBuilder =>
  Prescriptions()
    .join(
      programmingSubPlansTable,
      `${programmingSubPlansTable}.id`,
      `${prescriptionsTable}.programming_sub_plan_id`
    )
    .modify((builder) => {
      if (findOptions.ids) {
        builder.whereIn(`${prescriptionsTable}.id`, findOptions.ids);
      }
      if (findOptions.programmingPlanId) {
        builder.where(programmingPlanIdColumn, findOptions.programmingPlanId);
      }
      if (findOptions.programmingPlanIds) {
        builder.whereIn(
          programmingPlanIdColumn,
          findOptions.programmingPlanIds
        );
      }
      if (findOptions.year || findOptions.programmingPlanDomainIds) {
        builder.join(
          programmingPlansTableView,
          programmingPlanIdColumn,
          `${programmingPlansTableView}.id`
        );
      }
      if (findOptions.year) {
        builder.where(`${programmingPlansTableView}.year`, findOptions.year);
      }
      if (findOptions.programmingPlanDomainIds) {
        builder.whereIn(
          `${programmingPlansTableView}.domain_id`,
          findOptions.programmingPlanDomainIds
        );
      }
      if (findOptions.contexts) {
        builder.whereIn(
          `${programmingSubPlansTable}.context`,
          findOptions.contexts
        );
      }
      if (subPlanIds) {
        builder.whereIn(
          `${prescriptionsTable}.programming_sub_plan_id`,
          subPlanIds
        );
      }
      if (matrixKinds) {
        builder.whereRaw(
          `exists (
            select 1 from jsonb_array_elements(${programmingSubPlansTable}.matrices->'items') item
            where item->>'matrixKind' = any(?)
          )`,
          [matrixKinds]
        );
      }
      applyLocalPrescriptionFilters(builder, findOptions, visibility);
    });

const findMany = async (
  findOptions: FindPrescriptionOptions,
  visibility?: PendingChangeVisibility
): Promise<Prescription[]> => {
  console.info('Find prescriptions', omitBy(findOptions, isNil));

  const resolved = await resolveFilters(findOptions);

  return buildFindQuery(findOptions, resolved, visibility)
    .select(`${prescriptionsTable}.*`)
    .then((prescriptions: Prescription[]) =>
      prescriptions.map((_: Prescription) =>
        Prescription.parse(omitBy(_, isNil))
      )
    );
};

interface PrescriptionCountRow {
  planId: ProgrammingPlanId;
  subPlanId: ProgrammingSubPlanId;
  matrixKinds: MatrixKind[];
  context: ProgrammingPlanContext | null;
  sampleCount: number;
  missingDistribution: boolean;
  missingLaboratory: boolean;
  hasNovelty: boolean;
}

const scopedSampleCount = (
  findOptions: FindPrescriptionOptions,
  visibility?: PendingChangeVisibility
): string =>
  findOptions.region
    ? `coalesce((
        select ${effectiveSampleCount('lp', visibility)}
        from ${localPrescriptionsTable} lp
        where lp.prescription_id = ${prescriptionsTable}.id
          and lp.region = :region
          and lp.department ${findOptions.department ? '= :department' : "= 'None'"}
          and lp.company_siret = 'None'
        limit 1
      ), 0)`
    : effectivePrescriptionSampleCount(visibility);

const effectiveLaboratories = (visibility?: PendingChangeVisibility): string =>
  visibility?.seesUnappliedChanges === false
    ? 'null::jsonb'
    : `(
        select c.substance_kinds_laboratories
        from ${localPrescriptionChangesTable} c
        where c.prescription_id = lp.prescription_id
          and c.region = lp.region
          and c.department = lp.department
          and c.company_siret = lp.company_siret
          and c.kind = 'laboratories'
          and c.applied_at is null
          and (c.diffused_at is not null ${visibility?.echelon ? 'or c.echelon = :echelon' : ''})
        order by c.changed_at desc
        limit 1
      )`;

const missingLaboratoryExpression = (
  findOptions: FindPrescriptionOptions,
  visibility?: PendingChangeVisibility
): string => `exists (
     select 1 from ${localPrescriptionsTable} lp
     where lp.prescription_id = ${prescriptionsTable}.id
       and lp.company_siret = 'None'
       ${findOptions.region ? 'and lp.region = :region' : ''}
       and lp.department ${findOptions.department ? '= :department' : "= 'None'"}
       and not (
         case when ${effectiveLaboratories(visibility)} is not null
           then jsonb_array_length(${effectiveLaboratories(visibility)}) > 0
             and not exists (
               select 1
               from jsonb_array_elements(${effectiveLaboratories(visibility)}) slot
               where slot->>'laboratoryId' is null
             )
           else exists (
               select 1 from ${localPrescriptionSubstanceKindsLaboratoriesTable} skl
               where skl.prescription_id = lp.prescription_id
                 and skl.region = lp.region
                 and skl.department = lp.department
             )
             and not exists (
               select 1 from ${localPrescriptionSubstanceKindsLaboratoriesTable} skl
               where skl.prescription_id = lp.prescription_id
                 and skl.region = lp.region
                 and skl.department = lp.department
                 and skl.laboratory_id is null
             )
         end
       )
   )`;

const findCounts = async (
  findOptions: FindPrescriptionOptions,
  visibility?: PendingChangeVisibility
): Promise<PrescriptionCountRow[]> => {
  console.info('Count prescriptions', omitBy(findOptions, isNil));

  const countOptions = omit(
    findOptions,
    'subPlanStage',
    'missingDistribution',
    'missingLaboratory',
    'withNovelty'
  );
  const resolved = await resolveFilters(countOptions);
  const bindings = scopeBindings(countOptions, visibility);

  const [distributionSql] = missingDistributionExpression(
    countOptions,
    visibility
  );
  const [noveltySql, noveltyBindings] = noveltyExpression(
    countOptions,
    visibility
  );

  return buildFindQuery(countOptions, resolved, visibility)
    .select(
      `${programmingPlanIdColumn} as planId`,
      `${prescriptionsTable}.programming_sub_plan_id as subPlanId`,
      `${programmingSubPlansTable}.matrices as matrices`,
      `${programmingSubPlansTable}.context as context`,
      db.raw(
        `${scopedSampleCount(countOptions, visibility)} as "sampleCount"`,
        bindings
      ),
      db.raw(`(${distributionSql}) as "missingDistribution"`, bindings),
      db.raw(
        `${missingLaboratoryExpression(countOptions, visibility)} as "missingLaboratory"`,
        bindings
      ),
      db.raw(`${noveltySql} as "hasNovelty"`, noveltyBindings)
    )
    .then(
      (
        rows: (Omit<PrescriptionCountRow, 'matrixKinds'> & {
          matrices: SubPlanMatrices | null;
        })[]
      ) =>
        rows.map((row) => ({
          planId: row.planId,
          subPlanId: row.subPlanId,
          matrixKinds: getSubPlanMatrixKinds(row.matrices),
          context: row.context,
          sampleCount: Number(row.sampleCount),
          missingDistribution: row.missingDistribution,
          missingLaboratory: row.missingLaboratory,
          hasNovelty: row.hasNovelty
        }))
    );
};

const insertEmpty = async (
  subPlan: Pick<ProgrammingSubPlan, 'id' | 'subPlanNumber'>,
  executor: NewKyselyMaestro = newKysely2
): Promise<void> => {
  console.info('Insert empty prescription for sub-plan', subPlan.id);

  const { id } = await executor
    .insertInto('prescriptions')
    .values({ programming_sub_plan_id: subPlan.id, sample_count: 0 })
    .returning('id')
    .executeTakeFirstOrThrow();

  await executor
    .insertInto('local_prescriptions')
    .values([
      ...RegionList.map((region) => ({
        prescription_id: id,
        region,
        sample_count: 0
      })),
      ...(isPPVSubPlan(subPlan)
        ? []
        : RegionList.flatMap((region) =>
            Regions[region].departments.map((department) => ({
              prescription_id: id,
              region,
              department,
              sample_count: 0
            }))
          ))
    ])
    .execute();
};

const update = async (prescription: Prescription): Promise<void> => {
  console.info('Update prescription with id', prescription.id);
  await Prescriptions().where({ id: prescription.id }).update(prescription);
};

export default {
  findUnique,
  findMany,
  findCounts,
  insertEmpty,
  update
};
