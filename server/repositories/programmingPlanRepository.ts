import type { Knex } from 'knex';
import type { Insertable } from 'kysely';
import { isArray, isNil, omit, omitBy, uniqBy } from 'lodash-es';
import {
  type Department,
  departementValidator
} from 'maestro-shared/referential/Department';
import { Region, RegionList } from 'maestro-shared/referential/Region';
import type { DistributionKind } from 'maestro-shared/schema/ProgrammingPlan/DistributionKind';
import type { FindProgrammingPlanOptions } from 'maestro-shared/schema/ProgrammingPlan/FindProgrammingPlanOptions';
import { hasSentOnward } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanDisplayStatus';
import type { ProgrammingPlanDomain } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanDomain';
import type { ProgrammingPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanId';
import { ProgrammingPlanLocalStatus as ProgrammingPlanLocalStatusType } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanLocalStatus';
import type { ProgrammingPlanSampleSetting } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting';
import {
  emptyProgrammingPlanSettings,
  ProgrammingPlanSettings
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSettings';
import type { ProgrammingPlanStatus } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanStatus';
import { ProgrammingPlanChecked } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlans';
import {
  PPVSubPlanNumberPrefix,
  type ProgrammingSubPlan
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import type { PartialRecord } from 'maestro-shared/utils/typescript';
import z from 'zod';
import { toKysely2 } from '../utils/kysely.utils';
import { knexInstance as db } from './db';
import { newKysely2 } from './kysely';
import type {
  ProgrammingPlanLocalStatus,
  ProgrammingPlansRaw,
  ProgrammingPlansSamples,
  ProgrammingSubPlansRaw,
  ProgrammingSubPlansSamples
} from './kysely.types2';
import {
  type ProgrammingPlanSettingsRow,
  toProgrammingPlanSettingsRow
} from './programmingPlanSettingsRow';
import { programmingSubPlansTable } from './programmingSubPlanRepository';

const programmingPlansTableRaw = 'programming_plans_raw';
export const programmingPlansTableView = 'programming_plans';
const programmingPlanLocalStatusTable = 'programming_plan_local_status';
const programmingPlanNationalCoordinatorsTable =
  'programming_plan_national_coordinators';

const firstSentAt = (sentAt: Date) => db.raw('coalesce(sent_at, ?)', [sentAt]);

const sendStamps = (sentAt: Date) => ({
  sentAt: firstSentAt(sentAt),
  lastSentAt: sentAt
});

const programmingPlanDbChecked = z.object({
  ...ProgrammingPlanChecked.shape,
  ...ProgrammingPlanSettings.shape
});
export type ProgrammingPlanDBChecked = z.infer<typeof programmingPlanDbChecked>;

const ProgrammingPlanDbo = programmingPlanDbChecked.omit({
  subPlans: true,
  nationalStatus: true,
  regionalStatus: true,
  departmentalStatus: true,
  nationalCoordinators: true,
  samples: true
});

type ProgrammingPlanDbo = z.infer<typeof ProgrammingPlanDbo>;

const ProgrammingPlanLocalStatusDbo = z.object({
  ...ProgrammingPlanLocalStatusType.shape,
  programmingPlanId: z.string(),
  region: z.union([Region, z.literal('None')]),
  department: z.union([departementValidator, z.literal('None')])
});

type ProgrammingPlanLocalStatusDbo = z.infer<
  typeof ProgrammingPlanLocalStatusDbo
>;

type ProgrammingPlanRow = ProgrammingPlanDbo & {
  nationalStatus: ProgrammingPlanLocalStatusDbo[];
  regionalStatus: ProgrammingPlanLocalStatusDbo[];
  departmentalStatus: ProgrammingPlanLocalStatusDbo[];
  subPlans: Pick<ProgrammingSubPlan, 'subPlanNumber' | 'stages'>[];
};

export const ProgrammingPlansRawOld = (transaction = db) =>
  transaction<ProgrammingPlanSettingsRow<ProgrammingPlanDbo>>(
    programmingPlansTableRaw
  );
export const ProgrammingPlansViewOld = (transaction = db) =>
  transaction<ProgrammingPlanSettingsRow<ProgrammingPlanDbo>>(
    programmingPlansTableView
  );
export const ProgrammingPlanLocalStatusOld = (transaction = db) =>
  transaction<ProgrammingPlanLocalStatusDbo>(programmingPlanLocalStatusTable);
export const ProgrammingPlanNationalCoordinators = (transaction = db) =>
  transaction<{ programmingPlanId: string; userId: string }>(
    programmingPlanNationalCoordinatorsTable
  );

const hasPendingChangeExpression = `(
  case
    when ${programmingPlanLocalStatusTable}.region = 'None' then
      exists (
        select 1 from prescription_changes pc
        join prescriptions p on p.id = pc.prescription_id
        join programming_sub_plans_raw sp on sp.id = p.programming_sub_plan_id
        where sp.programming_plan_id = ${programmingPlansTableRaw}.id
          and pc.diffused_at is null
      )
      or exists (
        select 1 from local_prescription_changes lpc
        join prescriptions p2 on p2.id = lpc.prescription_id
        join programming_sub_plans_raw sp2 on sp2.id = p2.programming_sub_plan_id
        where sp2.programming_plan_id = ${programmingPlansTableRaw}.id
          and lpc.echelon = 'National'
          and lpc.diffused_at is null
      )
    when ${programmingPlanLocalStatusTable}.department = 'None' then
      exists (
        select 1 from local_prescription_changes lpc
        join prescriptions p2 on p2.id = lpc.prescription_id
        join programming_sub_plans_raw sp2 on sp2.id = p2.programming_sub_plan_id
        where sp2.programming_plan_id = ${programmingPlansTableRaw}.id
          and lpc.echelon = 'Regional'
          and lpc.region = ${programmingPlanLocalStatusTable}.region
          and lpc.diffused_at is null
      )
    else
      exists (
        select 1 from local_prescription_changes lpc
        join prescriptions p2 on p2.id = lpc.prescription_id
        join programming_sub_plans_raw sp2 on sp2.id = p2.programming_sub_plan_id
        where sp2.programming_plan_id = ${programmingPlansTableRaw}.id
          and lpc.echelon = 'Departmental'
          and lpc.region = ${programmingPlanLocalStatusTable}.region
          and lpc.department = ${programmingPlanLocalStatusTable}.department
          and lpc.diffused_at is null
      )
  end
)`;

const needsResendExpression = `(
  case
    when ${programmingPlanLocalStatusTable}.region = 'None' then false
    when ${programmingPlanLocalStatusTable}.department = 'None' then
      exists (
        select 1 from local_prescription_changes lpc
        join prescriptions p2 on p2.id = lpc.prescription_id
        join programming_sub_plans_raw sp2 on sp2.id = p2.programming_sub_plan_id
        where sp2.programming_plan_id = ${programmingPlansTableRaw}.id
          and lpc.region = ${programmingPlanLocalStatusTable}.region
          and lpc.diffused_at is not null
          and lpc.diffused_at > coalesce(${programmingPlanLocalStatusTable}.last_sent_at, ${programmingPlanLocalStatusTable}.sent_at)
      )
    else
      exists (
        select 1 from local_prescription_changes lpc
        join prescriptions p2 on p2.id = lpc.prescription_id
        join programming_sub_plans_raw sp2 on sp2.id = p2.programming_sub_plan_id
        where sp2.programming_plan_id = ${programmingPlansTableRaw}.id
          and lpc.region = ${programmingPlanLocalStatusTable}.region
          and lpc.department = ${programmingPlanLocalStatusTable}.department
          and lpc.diffused_at is not null
          and lpc.diffused_at > coalesce(${programmingPlanLocalStatusTable}.last_sent_at, ${programmingPlanLocalStatusTable}.sent_at)
      )
  end
)`;

const localStatusJsonObject = `json_build_object('status', ${programmingPlanLocalStatusTable}.status, 'region', ${programmingPlanLocalStatusTable}.region, 'department', ${programmingPlanLocalStatusTable}.department, 'sentAt', ${programmingPlanLocalStatusTable}.sent_at, 'lastSentAt', ${programmingPlanLocalStatusTable}.last_sent_at, 'lastModifiedAt', ${programmingPlanLocalStatusTable}.last_modified_at, 'hasPendingChange', ${hasPendingChangeExpression}, 'needsResend', ${needsResendExpression})`;

const ProgrammingPlanQuery = () =>
  ProgrammingPlansRawOld()
    .select(`${programmingPlansTableRaw}.*`)
    .select(
      db.raw(
        `coalesce(array_agg(${localStatusJsonObject}) filter (where ${programmingPlanLocalStatusTable}.region = 'None'), '{}') as "national_status"`
      ),
      db.raw(
        `coalesce(array_agg(${localStatusJsonObject} order by ${programmingPlanLocalStatusTable}.region) filter (where ${programmingPlanLocalStatusTable}.department = 'None' and ${programmingPlanLocalStatusTable}.region != 'None'), '{}') as "regional_status"`
      ),
      db.raw(
        `coalesce(array_agg(${localStatusJsonObject} order by ${programmingPlanLocalStatusTable}.region, ${programmingPlanLocalStatusTable}.department) filter (where ${programmingPlanLocalStatusTable}.department != 'None'), '{}') as "departmental_status"`
      ),
      db.raw(
        `(SELECT coalesce(json_agg(json_build_object('id', u.id, 'name', u.name, 'email', u.email) ORDER BY coalesce(u.name, u.email), u.id), '[]'::json) FROM ${programmingPlanNationalCoordinatorsTable} ppnc JOIN users u ON u.id = ppnc.user_id WHERE ppnc.programming_plan_id = ${programmingPlansTableRaw}.id) as "national_coordinators"`
      ),
      db.raw(
        `(SELECT coalesce(json_agg(json_build_object('id', sp.id, 'programmingPlanId', sp.programming_plan_id, 'subPlanNumber', sp.sub_plan_number, 'stages', sp.stages, 'stagesManaged', sp.stages_managed, 'settingsCompleted', sp.settings_completed, 'contactListId', sp.contact_list_id, 'withSacha', sp.with_sacha, 'sachaContextSigle', sp.sacha_context_sigle, 'substanceKinds', sp.substance_kinds, 'substanceKindsManaged', sp.substance_kinds_managed, 'samples', sp.samples, 'samplesManaged', sp.samples_managed, 'matrices', sp.matrices, 'matricesManaged', sp.matrices_managed, 'context', sp.context, 'contextManaged', sp.context_managed, 'programmingInstruction', sp.programming_instruction, 'programmingInstructionManaged', sp.programming_instruction_managed, 'notes', sp.notes, 'notesManaged', sp.notes_managed, 'monoSubstances', sp.mono_substances, 'monoSubstancesManaged', sp.mono_substances_managed, 'multiSubstances', sp.multi_substances, 'multiSubstancesManaged', sp.multi_substances_managed, 'sampleProcedure', sp.sample_procedure, 'sampleProcedureManaged', sp.sample_procedure_managed, 'delegated', sp.delegated, 'delegatedManaged', sp.delegated_managed) ORDER BY sp.sub_plan_number), '[]'::json) FROM ${programmingSubPlansTable} sp WHERE sp.programming_plan_id = ${programmingPlansTableRaw}.id) as "sub_plans"`
      )
    )
    .join(
      programmingPlanLocalStatusTable,
      `${programmingPlansTableRaw}.id`,
      `${programmingPlanLocalStatusTable}.programming_plan_id`
    )
    .groupBy(`${programmingPlansTableRaw}.id`);

const findUnique = async (
  id: string
): Promise<ProgrammingPlanDBChecked | undefined> => {
  console.info('Find programming plan', id);
  const plan: { id: ProgrammingPlanId } | null = await ProgrammingPlanQuery()
    .where({ id })
    .first();

  if (plan) {
    const resultSamples: { samples: ProgrammingPlanSampleSetting[] | null } =
      await newKysely2
        .selectFrom('programming_plans')
        .select('samples')
        .where('programming_plans.id', '=', plan.id)
        .executeTakeFirstOrThrow();
    return parseProgrammingPlan({
      ...(plan as any),
      samples: resultSamples.samples ?? []
    });
  }
  return undefined;
};

const whereDepartmentOrRegionalDistribution = (
  builder: Knex.QueryBuilder,
  department: Department
) =>
  builder.andWhere((qb) =>
    qb
      .where(`${programmingPlanLocalStatusTable}.department`, department)
      .orWhere((regional) =>
        regional
          .whereRaw(
            `exists (select 1 from ${programmingSubPlansTable} sp where sp.programming_plan_id = ${programmingPlansTableRaw}.id and sp.sub_plan_number like '${PPVSubPlanNumberPrefix}%')`
          )
          .where(`${programmingPlanLocalStatusTable}.department`, 'None')
      )
  );

const findMany = async (
  findOptions: FindProgrammingPlanOptions
): Promise<ProgrammingPlanChecked[]> => {
  console.info('Find programming plans', omitBy(findOptions, isNil));
  const plans: { id: ProgrammingPlanId }[] = await ProgrammingPlanQuery()
    .where(
      omitBy(
        omit(
          findOptions,
          'status',
          'subPlanIds',
          'ids',
          'scope',
          'region',
          'department',
          'launchedOnly'
        ),
        isNil
      )
    )
    .modify((builder) => {
      if (findOptions.launchedOnly) {
        builder.whereNotNull(`${programmingPlansTableRaw}.launched_at`);
      }
      if (isArray(findOptions.ids)) {
        builder.whereIn('id', findOptions.ids);
      }
      if (isArray(findOptions.subPlanIds)) {
        builder.whereExists(
          db(programmingSubPlansTable)
            .whereIn(`${programmingSubPlansTable}.id`, findOptions.subPlanIds)
            .whereRaw(
              `${programmingSubPlansTable}.programming_plan_id = ${programmingPlansTableRaw}.id`
            )
        );
      }
      if (
        findOptions.region ||
        findOptions.department ||
        isArray(findOptions.status)
      ) {
        builder.andWhere((qb) => {
          qb.where('region', 'None').orWhere((qb2) => {
            if (findOptions.region) {
              qb2.andWhere('region', findOptions.region);
            }
            if (findOptions.department) {
              whereDepartmentOrRegionalDistribution(
                qb2,
                findOptions.department
              );
            }
            if (isArray(findOptions.status)) {
              qb2.andWhere('status', 'in', findOptions.status);
            }
          });
        });

        builder.whereExists(
          db(programmingPlanLocalStatusTable)
            .whereRaw(
              `${programmingPlanLocalStatusTable}.programming_plan_id = ${programmingPlansTableRaw}.id`
            )
            .modify((qb3) => {
              if (findOptions.region) {
                qb3.andWhere('region', findOptions.region);
              }
              if (findOptions.department) {
                whereDepartmentOrRegionalDistribution(
                  qb3,
                  findOptions.department
                );
              }
              if (isArray(findOptions.status)) {
                qb3.andWhere('status', 'in', findOptions.status);
              }
            })
        );
      }
    });
  const samples =
    plans.length > 0
      ? await newKysely2
          .selectFrom('programming_plans')
          .select(['samples', 'id'])
          .where(
            'programming_plans.id',
            'in',
            plans.map(({ id }) => id)
          )
          .execute()
      : [];
  const samplesByPlanId = samples.reduce(
    (acc, planWithSampleAndId) => {
      if (planWithSampleAndId.id !== null) {
        acc[planWithSampleAndId.id] = planWithSampleAndId.samples ?? [];
      }

      return acc;
    },
    {} as PartialRecord<ProgrammingPlanId, ProgrammingPlanSampleSetting[]>
  );
  return plans.map((plan) =>
    parseProgrammingPlan({
      ...(plan as any),
      samples: samplesByPlanId[plan.id] ?? []
    })
  );
};

const insert = async (
  programmingPlan: ProgrammingPlanDBChecked
): Promise<void> => {
  console.info('Insert programming plan', programmingPlan.id);

  await newKysely2.transaction().execute(async (trx) => {
    const programmingPlanFormated: Insertable<ProgrammingPlansRaw> = toKysely2(
      formatProgrammingPlan(programmingPlan)
    );
    await trx
      .insertInto('programming_plans_raw')
      .values(programmingPlanFormated)
      .execute();

    const programmingPlanLocalStatus: Insertable<ProgrammingPlanLocalStatus> =
      toKysely2({
        ...programmingPlan.nationalStatus,
        programmingPlanId: programmingPlan.id,
        region: 'None' as const,
        department: 'None' as const
      });
    await trx
      .insertInto('programming_plan_local_status')
      .values(programmingPlanLocalStatus)
      .execute();

    if (programmingPlan.regionalStatus.length > 0) {
      const programmingPlanLocalStatusRegion: Insertable<ProgrammingPlanLocalStatus>[] =
        programmingPlan.regionalStatus.map((regionalStatus) =>
          toKysely2({
            ...regionalStatus,
            programmingPlanId: programmingPlan.id,
            department: 'None' as const
          })
        );

      await trx
        .insertInto('programming_plan_local_status')
        .values(programmingPlanLocalStatusRegion)
        .execute();
    }
    if (programmingPlan.subPlans.length > 0) {
      const subPlans: Insertable<ProgrammingSubPlansRaw>[] =
        programmingPlan.subPlans.map((subPlan) =>
          toKysely2({
            ...toProgrammingPlanSettingsRow(subPlan),
            programmingPlanId: programmingPlan.id,
            contactListId: subPlan.contactListId ?? null
          })
        );
      await trx
        .insertInto('programming_sub_plans_raw')
        .values(subPlans)
        .execute();
      for (const subPlan of programmingPlan.subPlans) {
        if ((subPlan.samples?.length ?? 0) > 0) {
          for (const sample of subPlan.samples ?? []) {
            const sampleDb: Insertable<ProgrammingSubPlansSamples> = {
              fk_programming_sub_plans_echantillons_id_programming_sub_plans_id:
                subPlan.id,
              programming_sub_plans_echantillons_substance_kinds:
                sample.substanceKinds,
              programming_sub_plans_echantillons_copy2_required:
                sample.copies[1].required,
              programming_sub_plans_echantillons_copy2_recipient_kinds:
                sample.copies[1].recipientKinds,
              programming_sub_plans_echantillons_copy3_required:
                sample.copies[2].required,
              programming_sub_plans_echantillons_copy3_recipient_kinds:
                sample.copies[2].recipientKinds
            };
            await trx
              .insertInto('programming_sub_plans_echantillons')
              .values(sampleDb)
              .execute();
          }
        }
      }
    }
    if (programmingPlan.nationalCoordinators.length > 0) {
      await trx
        .insertInto('programming_plan_national_coordinators')
        .values(
          programmingPlan.nationalCoordinators.map(({ id }) => ({
            programming_plan_id: programmingPlan.id,
            user_id: id
          }))
        )
        .execute();
    }
    if ((programmingPlan.samples?.length ?? 0) > 0) {
      for (const sample of programmingPlan.samples ?? []) {
        const sampleDb: Insertable<ProgrammingPlansSamples> = {
          fk_programming_plans_echantillons_id_programming_plans_id:
            programmingPlan.id,
          programming_plans_echantillons_substance_kinds: sample.substanceKinds,
          programming_plans_echantillons_copy2_required: sample.copies[1].required,
          programming_plans_echantillons_copy2_recipient_kinds:
            sample.copies[1].recipientKinds,
          programming_plans_echantillons_copy3_required: sample.copies[2].required,
          programming_plans_echantillons_copy3_recipient_kinds:
            sample.copies[2].recipientKinds
        };
        await trx
          .insertInto('programming_plans_echantillons')
          .values(sampleDb)
          .execute();
      }
    }
  });
};

const create = async ({
  domain,
  title,
  createdBy,
  nationalCoordinatorId
}: {
  domain: Pick<ProgrammingPlanDomain, 'id' | 'year'>;
  title: string;
  createdBy: string;
  nationalCoordinatorId: string | null;
}): Promise<string> => {
  console.info('Create programming plan', title);

  return newKysely2.transaction().execute(async (trx) => {
    const { id } = await trx
      .insertInto('programming_plans_raw')
      .values(
        toKysely2({
          ...toProgrammingPlanSettingsRow(emptyProgrammingPlanSettings(false)),
          domainId: domain.id,
          year: domain.year,
          title,
          settingsCompleted: false,
          createdAt: new Date(),
          createdBy
        })
      )
      .returning('id')
      .executeTakeFirstOrThrow();

    await trx
      .insertInto('programming_plan_local_status')
      .values(
        [
          { region: 'None' as const },
          ...RegionList.map((region) => ({ region }))
        ].map(({ region }) =>
          toKysely2({
            programmingPlanId: id,
            region,
            department: 'None' as const,
            status: 'InProgress' as const,
            sentAt: null,
            lastSentAt: null,
            lastModifiedAt: null
          })
        )
      )
      .execute();

    if (nationalCoordinatorId) {
      await trx
        .insertInto('programming_plan_national_coordinators')
        .values({ programming_plan_id: id, user_id: nationalCoordinatorId })
        .execute();
    }

    return id;
  });
};

const update = async (
  programmingPlan: ProgrammingPlanDBChecked
): Promise<void> => {
  console.info('Update programming plan with id', programmingPlan.id);
  await ProgrammingPlansRawOld()
    .where({ id: programmingPlan.id })
    .update(formatProgrammingPlan(programmingPlan));
};

const launch = async (
  programmingPlanIds: string[],
  launchedBy: string
): Promise<void> => {
  console.info('Launch programming plans', programmingPlanIds);
  await ProgrammingPlansRawOld()
    .whereIn('id', programmingPlanIds)
    .whereNull('launchedAt')
    .update({ launchedAt: new Date(), launchedBy });
};

const upsertManyLocalStatus = async (
  programmingPlanId: ProgrammingPlanId,
  programmingPlanLocalStatusList: ProgrammingPlanLocalStatusType[],
  distributionKind: DistributionKind,
  now: Date = new Date()
): Promise<void> => {
  console.info(
    'Upsert programming plan local status',
    programmingPlanId,
    programmingPlanLocalStatusList
  );
  await newKysely2
    .insertInto('programming_plan_local_status')
    .values(
      programmingPlanLocalStatusList.map((localStatus) => {
        const echelon = localStatus.department ? 'Departmental' : 'Regional';
        const sentAt = hasSentOnward(
          echelon,
          distributionKind,
          localStatus.status
        )
          ? now
          : null;
        return {
          programming_plan_id: programmingPlanId,
          region: localStatus.region ?? 'None',
          department: localStatus.department ?? 'None',
          status: localStatus.status,
          sent_at: sentAt,
          last_sent_at: sentAt
        };
      })
    )
    .onConflict((oc) =>
      oc.constraint('programming_plan_local_status_pkey').doUpdateSet((eb) => ({
        status: eb.ref('excluded.status'),
        sent_at: eb.fn.coalesce(
          eb.ref('programming_plan_local_status.sent_at'),
          eb.ref('excluded.sent_at')
        ),
        last_sent_at: eb.fn.coalesce(
          eb.ref('excluded.last_sent_at'),
          eb.ref('programming_plan_local_status.last_sent_at')
        )
      }))
    )
    .execute();
};

const deleteOne = async (id: ProgrammingPlanId): Promise<void> => {
  console.info('Delete programming plan', id);

  await newKysely2
    .deleteFrom('programming_plans')
    .where('id', '=', id)
    .execute();
};

const updateNationalStatus = async (
  programmingPlanId: string,
  status: ProgrammingPlanStatus,
  distributionKind: DistributionKind
): Promise<void> => {
  console.info(
    'Update programming plan national status',
    programmingPlanId,
    status
  );
  const isSend = hasSentOnward('National', distributionKind, status);

  await ProgrammingPlanLocalStatusOld()
    .where({ programmingPlanId, region: 'None', department: 'None' })
    .update({
      status,
      ...(isSend ? sendStamps(new Date()) : {})
    });
};

const touchNationalSentAt = async (
  programmingPlanId: string,
  sentAt: Date = new Date()
): Promise<void> => {
  console.info('Touch programming plan national sentAt', programmingPlanId);
  await ProgrammingPlanLocalStatusOld()
    .where({ programmingPlanId, region: 'None', department: 'None' })
    .update(sendStamps(sentAt));
};

const touchRegionalSentAt = async (
  programmingPlanId: string,
  region: Region,
  sentAt: Date = new Date()
): Promise<void> => {
  console.info(
    'Touch programming plan regional sentAt',
    programmingPlanId,
    region
  );
  await ProgrammingPlanLocalStatusOld()
    .where({ programmingPlanId, region, department: 'None' })
    .update(sendStamps(sentAt));
};

const touchDepartmentalSentAt = async (
  programmingPlanId: string,
  region: Region,
  department: Department,
  sentAt: Date = new Date()
): Promise<void> => {
  console.info(
    'Touch programming plan departmental sentAt',
    programmingPlanId,
    region,
    department
  );
  await ProgrammingPlanLocalStatusOld()
    .where({ programmingPlanId, region, department })
    .update(sendStamps(sentAt));
};

const touchNationalLastModifiedAt = async (
  programmingPlanId: string,
  lastModifiedAt: Date = new Date()
): Promise<void> => {
  console.info(
    'Touch programming plan national lastModifiedAt',
    programmingPlanId
  );
  await ProgrammingPlanLocalStatusOld()
    .where({ programmingPlanId, region: 'None', department: 'None' })
    .update({ lastModifiedAt });
};

const touchLocalStatuses = async (
  scopes: {
    programmingPlanId: string;
    region?: Region | null;
    department?: Department | null;
  }[],
  transaction: Knex = db
): Promise<void> => {
  if (scopes.length === 0) {
    return;
  }
  console.info('Touch programming plan local statuses', scopes.length);
  const rows = scopes.flatMap((scope) => [
    [
      scope.programmingPlanId,
      scope.region ?? 'None',
      scope.department ?? 'None'
    ],
    ...(isNil(scope.department)
      ? []
      : [[scope.programmingPlanId, scope.region ?? 'None', 'None']]),
    [scope.programmingPlanId, 'None', 'None']
  ]);

  await ProgrammingPlanLocalStatusOld(transaction)
    .whereIn(
      ['programmingPlanId', 'region', 'department'],
      uniqBy(rows, (row) => row.join('|'))
    )
    .update({ lastModifiedAt: new Date() });
};

export const formatProgrammingPlan = (
  programmingPlan: ProgrammingPlanDBChecked
): ProgrammingPlanSettingsRow<ProgrammingPlanDbo> =>
  toProgrammingPlanSettingsRow(ProgrammingPlanDbo.parse(programmingPlan));

const parseProgrammingPlan = (
  row: ProgrammingPlanRow
): ProgrammingPlanDBChecked =>
  programmingPlanDbChecked.parse({
    ...row,
    nationalStatus: row.nationalStatus?.[0]
  });

export default {
  findUnique,
  findMany,
  insert,
  create,
  update,
  launch,
  upsertManyLocalStatus,
  deleteOne,
  updateNationalStatus,
  touchLocalStatuses,
  touchNationalLastModifiedAt,
  touchNationalSentAt,
  touchRegionalSentAt,
  touchDepartmentalSentAt
};
