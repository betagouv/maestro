import type { Transaction } from 'kysely';
import { omit } from 'lodash-es';
import type { ProgrammingPlanDomainId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanDomain';
import {
  type ProgrammingPlanId,
  programmingPlanIdValidator
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanId';
import type { SubPlanEchantillonId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting';
import type { ProgrammingSubPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import { newKysely2 } from '../repositories/kysely';
import type { DB } from '../repositories/kysely.types2';
import prescriptionRepository from '../repositories/prescriptionRepository';
import { toProgrammingPlanSettingsRow } from '../repositories/programmingPlanSettingsRow';
import { programmingSubPlanRepository } from '../repositories/programmingSubPlanRepository';

const COPY_SUFFIX = '(copie)';

const copiedLabel = (label: string) => `${label} ${COPY_SUFFIX}`;

export const nextSubPlanNumber = (
  sourceSubPlanNumber: string,
  existingSubPlanNumbers: string[]
): string => {
  const [, prefix, digits] =
    sourceSubPlanNumber.match(/^(.*?)(\d*)$/) ?? ([] as string[]);
  const width = digits?.length || 2;
  const taken = new Set(existingSubPlanNumbers);

  let index = digits ? Number(digits) + 1 : 1;
  let candidate = `${prefix}${String(index).padStart(width, '0')}`;

  while (taken.has(candidate)) {
    index += 1;
    candidate = `${prefix}${String(index).padStart(width, '0')}`;
  }

  return candidate;
};

const duplicateSubPlanFields = async (
  trx: Transaction<DB>,
  sourceSubPlanId: ProgrammingSubPlanId,
  copiedSubPlanId: ProgrammingSubPlanId
): Promise<void> => {
  const fields = await trx
    .selectFrom('programming_sub_plan_fields_raw')
    .selectAll()
    .where('programming_sub_plan_id', '=', sourceSubPlanId)
    .execute();

  for (const { id, ...field } of fields) {
    const { id: copiedFieldId } = await trx
      .insertInto('programming_sub_plan_fields_raw')
      .values({ ...field, programming_sub_plan_id: copiedSubPlanId })
      .returning('id')
      .executeTakeFirstOrThrow();

    const options = await trx
      .selectFrom('programming_sub_plan_field_options')
      .selectAll()
      .where('programming_sub_plan_field_id', '=', id)
      .execute();

    if (options.length > 0) {
      await trx
        .insertInto('programming_sub_plan_field_options')
        .values(
          options.map((option) => ({
            ...option,
            programming_sub_plan_field_id: copiedFieldId
          }))
        )
        .execute();
    }
  }
};

const duplicatePlanFields = async (
  trx: Transaction<DB>,
  sourcePlanId: ProgrammingPlanId,
  copiedPlanId: ProgrammingPlanId
): Promise<void> => {
  const fields = await trx
    .selectFrom('programming_plan_fields')
    .selectAll()
    .where('programming_plan_id', '=', sourcePlanId)
    .execute();

  for (const { id, ...field } of fields) {
    const { id: copiedFieldId } = await trx
      .insertInto('programming_plan_fields')
      .values({ ...field, programming_plan_id: copiedPlanId })
      .returning('id')
      .executeTakeFirstOrThrow();

    const options = await trx
      .selectFrom('programming_plan_field_options')
      .selectAll()
      .where('programming_plan_field_id', '=', id)
      .execute();

    if (options.length > 0) {
      await trx
        .insertInto('programming_plan_field_options')
        .values(
          options.map((option) => ({
            ...option,
            programmingPlanFieldId: copiedFieldId
          }))
        )
        .execute();
    }
  }
};

const duplicateSubPlanEchantillon = async (
  trx: Transaction<DB>,
  sourceSubPlanId: ProgrammingSubPlanId,
  copiedSubPlanId: ProgrammingSubPlanId
): Promise<void> => {
  const echantillons = await trx
    .selectFrom('sub_plans_echantillons')
    .selectAll()
    .where('fk_sub_plans_echantillons__sub_plans_id', '=', sourceSubPlanId)
    .execute();

  for (const echantillon of echantillons) {
    const result = await trx
      .insertInto('sub_plans_echantillons')
      .values({
        ...omit(echantillon, 'sub_plans_echantillons_id'),
        sub_plans_echantillons_checked_at: null,
        fk_sub_plans_echantillons__users_checked_by: null,
        fk_sub_plans_echantillons__sub_plans_id: copiedSubPlanId
      })
      .returning('sub_plans_echantillons_id')
      .executeTakeFirstOrThrow();
    await duplicateEchantillonLaboratory(
      trx,
      echantillon.sub_plans_echantillons_id,
      result.sub_plans_echantillons_id
    );
  }
};

const duplicatePlanEchantillon = async (
  trx: Transaction<DB>,
  sourcePlanId: ProgrammingPlanId,
  copiedPlanId: ProgrammingPlanId
): Promise<void> => {
  const echantillons = await trx
    .selectFrom('plans_echantillons')
    .selectAll()
    .where('fk_plans_echantillons__plans_id', '=', sourcePlanId)
    .execute();

  if (echantillons.length > 0) {
    await trx
      .insertInto('plans_echantillons')
      .values(
        echantillons.map((echantillon) => ({
          ...omit(echantillon, 'plans_echantillons_id'),
          fk_plans_echantillons__plans_id: copiedPlanId
        }))
      )
      .execute();
  }
};

const duplicateEchantillonLaboratory = async (
  trx: Transaction<DB>,
  sourceSubPlanEchantillonId: SubPlanEchantillonId,
  copiedSubPlanEchantillonId: SubPlanEchantillonId
): Promise<void> => {
  const agreements = await trx
    .selectFrom('sub_plans_echantillons_laboratory')
    .selectAll()
    .where(
      'fk_sub_plans_echantillons_laboratory__sub_plans_echantillons_id',
      '=',
      sourceSubPlanEchantillonId
    )
    .execute();

  if (agreements.length > 0) {
    await trx
      .insertInto('sub_plans_echantillons_laboratory')
      .values(
        agreements.map((agreement) => ({
          ...agreement,
          fk_sub_plans_echantillons_laboratory__sub_plans_echantillons_id:
            copiedSubPlanEchantillonId
        }))
      )
      .execute();
  }
};

const duplicateSubPlanWithin = async (
  trx: Transaction<DB>,
  sourceSubPlanId: ProgrammingSubPlanId,
  targetPlanId: ProgrammingPlanId,
  sub_plan_number: string
): Promise<ProgrammingSubPlanId> => {
  const { id, ...sourceSubPlan } = await trx
    .selectFrom('programming_sub_plans_raw')
    .selectAll()
    .where('id', '=', sourceSubPlanId)
    .executeTakeFirstOrThrow();

  const copiedSubPlanId = crypto.randomUUID() as ProgrammingSubPlanId;

  await trx
    .insertInto('programming_sub_plans_raw')
    .values({
      ...toProgrammingPlanSettingsRow(sourceSubPlan),
      id: copiedSubPlanId,
      programming_plan_id: targetPlanId,
      sub_plan_number,
      settings_completed: false
    })
    .execute();

  await duplicateSubPlanFields(trx, id, copiedSubPlanId);
  await duplicateSubPlanEchantillon(trx, id, copiedSubPlanId);
  await prescriptionRepository.insertEmpty(
    { id: copiedSubPlanId, subPlanNumber: sub_plan_number },
    trx
  );

  return copiedSubPlanId;
};

const duplicateDocumentLinks = async (
  trx: Transaction<DB>,
  sourcePlanId: ProgrammingPlanId,
  copiedPlanId: ProgrammingPlanId
): Promise<void> => {
  const links = await trx
    .selectFrom('document_programming_plans')
    .select('document_id')
    .where('programming_plan_id', '=', sourcePlanId)
    .execute();

  if (links.length > 0) {
    await trx
      .insertInto('document_programming_plans')
      .values(
        links.map(({ document_id }) => ({
          document_id,
          programming_plan_id: copiedPlanId
        }))
      )
      .execute();
  }
};

const duplicatePlanWithin = async (
  trx: Transaction<DB>,
  sourcePlanId: ProgrammingPlanId,
  target: {
    domain_id: ProgrammingPlanDomainId;
    year: number;
    title: string;
    created_by: string;
  },
  renumberSubPlans: boolean
): Promise<ProgrammingPlanId> => {
  const { id, ...sourcePlan } = await trx
    .selectFrom('programming_plans')
    .selectAll()
    .where('id', '=', sourcePlanId)
    .executeTakeFirstOrThrow();

  const copiedPlanId = programmingPlanIdValidator.parse(crypto.randomUUID());

  await trx
    .insertInto('programming_plans')
    .values({
      ...toProgrammingPlanSettingsRow(sourcePlan),
      ...target,
      id: copiedPlanId,
      settings_completed: false,
      created_at: new Date(),
      launched_at: null,
      launched_by: null,
      closed_at: null,
      closed_by: null
    })
    .execute();

  const localStatus = await trx
    .selectFrom('programming_plan_local_status')
    .selectAll()
    .where('programming_plan_id', '=', sourcePlanId)
    .execute();

  if (localStatus.length > 0) {
    await trx
      .insertInto('programming_plan_local_status')
      .values(
        localStatus.map((status) => ({
          ...status,
          programming_plan_id: copiedPlanId,
          status: 'InProgress',
          sent_at: null,
          last_sent_at: null,
          last_modified_at: null
        }))
      )
      .execute();
  }

  const coordinators = await trx
    .selectFrom('programming_plan_national_coordinators')
    .selectAll()
    .where('programming_plan_id', '=', sourcePlanId)
    .execute();

  if (coordinators.length > 0) {
    await trx
      .insertInto('programming_plan_national_coordinators')
      .values(
        coordinators.map((coordinator) => ({
          ...coordinator,
          programming_plan_id: copiedPlanId
        }))
      )
      .execute();
  }

  await duplicatePlanFields(trx, id, copiedPlanId);
  await duplicatePlanEchantillon(trx, id, copiedPlanId);

  const subPlans = await trx
    .selectFrom('programming_sub_plans_raw')
    .select(['id', 'sub_plan_number'])
    .where('programming_plan_id', '=', sourcePlanId)
    .execute();

  for (const subPlan of subPlans) {
    await duplicateSubPlanWithin(
      trx,
      subPlan.id,
      copiedPlanId,
      renumberSubPlans
        ? nextSubPlanNumber(
            subPlan.sub_plan_number,
            await programmingSubPlanRepository.findYearSubPlanNumbers(
              target.year,
              trx
            )
          )
        : subPlan.sub_plan_number
    );
  }

  await duplicateDocumentLinks(trx, id, copiedPlanId);

  return copiedPlanId;
};

const duplicateSubPlan = async (
  programmingSubPlanId: ProgrammingSubPlanId,
  programmingPlanId: ProgrammingPlanId
): Promise<ProgrammingSubPlanId> =>
  newKysely2.transaction().execute(async (trx) => {
    const { sub_plan_number } = await trx
      .selectFrom('programming_sub_plans_raw')
      .select('sub_plan_number')
      .where('id', '=', programmingSubPlanId)
      .executeTakeFirstOrThrow();

    const { year } = await trx
      .selectFrom('programming_plans_raw')
      .select('year')
      .where('id', '=', programmingPlanId)
      .executeTakeFirstOrThrow();

    return duplicateSubPlanWithin(
      trx,
      programmingSubPlanId,
      programmingPlanId,
      nextSubPlanNumber(
        sub_plan_number,
        await programmingSubPlanRepository.findYearSubPlanNumbers(year, trx)
      )
    );
  });

const duplicatePlan = async (
  programmingPlanId: ProgrammingPlanId,
  created_by: string
): Promise<ProgrammingPlanId> =>
  newKysely2.transaction().execute(async (trx) => {
    const { domain_id, year, title } = await trx
      .selectFrom('programming_plans_raw')
      .select(['domain_id', 'year', 'title'])
      .where('id', '=', programmingPlanId)
      .executeTakeFirstOrThrow();

    return duplicatePlanWithin(
      trx,
      programmingPlanId,
      {
        domain_id,
        year,
        title: copiedLabel(title),
        created_by
      },
      true
    );
  });

const duplicateDomainWithin = async (
  trx: Transaction<DB>,
  sourceDomainId: ProgrammingPlanDomainId,
  target: {
    year: number;
    label: string;
    created_by: string;
  },
  renumberSubPlans: boolean
): Promise<ProgrammingPlanDomainId> => {
  const copiedDomainId = crypto.randomUUID() as ProgrammingPlanDomainId;

  await trx
    .insertInto('programming_plan_domains')
    .values({ id: copiedDomainId, year: target.year, label: target.label })
    .execute();

  const plans = await trx
    .selectFrom('programming_plans_raw')
    .select(['id', 'title'])
    .where('domain_id', '=', sourceDomainId)
    .execute();

  for (const plan of plans) {
    await duplicatePlanWithin(
      trx,
      plan.id,
      {
        domain_id: copiedDomainId,
        year: target.year,
        title: plan.title,
        created_by: target.created_by
      },
      renumberSubPlans
    );
  }

  return copiedDomainId;
};

const duplicateDomain = async (
  programmingPlanDomainId: ProgrammingPlanDomainId,
  created_by: string
): Promise<ProgrammingPlanDomainId> =>
  newKysely2.transaction().execute(async (trx) => {
    const { year, label } = await trx
      .selectFrom('programming_plan_domains')
      .select(['year', 'label'])
      .where('id', '=', programmingPlanDomainId)
      .executeTakeFirstOrThrow();

    return duplicateDomainWithin(
      trx,
      programmingPlanDomainId,
      { year, label: copiedLabel(label), created_by },
      true
    );
  });

const duplicateCampaign = async (
  year: number,
  created_by: string
): Promise<void> =>
  newKysely2.transaction().execute(async (trx) => {
    const domains = await trx
      .selectFrom('programming_plan_domains')
      .select(['id', 'label'])
      .where('year', '=', year)
      .execute();

    for (const domain of domains) {
      await duplicateDomainWithin(
        trx,
        domain.id,
        { year: year + 1, label: domain.label, created_by },
        false
      );
    }
  });

export const programmingPlanDuplicationService = {
  duplicateSubPlan,
  duplicatePlan,
  duplicateDomain,
  duplicateCampaign
};
