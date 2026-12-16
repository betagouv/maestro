import type { Transaction } from 'kysely';
import type { ProgrammingPlanDomainId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanDomain';
import {
  type ProgrammingPlanId,
  programmingPlanIdValidator
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanId';
import type { ProgrammingSubPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import { executeTransaction } from '../repositories/kysely';
import type { DB } from '../repositories/kysely.type';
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
    .selectFrom('programmingSubPlanFieldsRaw')
    .selectAll()
    .where('programmingSubPlanId', '=', sourceSubPlanId)
    .execute();

  for (const { id, ...field } of fields) {
    const { id: copiedFieldId } = await trx
      .insertInto('programmingSubPlanFieldsRaw')
      .values({ ...field, programmingSubPlanId: copiedSubPlanId })
      .returning('id')
      .executeTakeFirstOrThrow();

    const options = await trx
      .selectFrom('programmingSubPlanFieldOptions')
      .selectAll()
      .where('programmingSubPlanFieldId', '=', id)
      .execute();

    if (options.length > 0) {
      await trx
        .insertInto('programmingSubPlanFieldOptions')
        .values(
          options.map((option) => ({
            ...option,
            programmingSubPlanFieldId: copiedFieldId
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
    .selectFrom('programmingPlanFields')
    .selectAll()
    .where('programmingPlanId', '=', sourcePlanId)
    .execute();

  for (const { id, ...field } of fields) {
    const { id: copiedFieldId } = await trx
      .insertInto('programmingPlanFields')
      .values({ ...field, programmingPlanId: copiedPlanId })
      .returning('id')
      .executeTakeFirstOrThrow();

    const options = await trx
      .selectFrom('programmingPlanFieldOptions')
      .selectAll()
      .where('programmingPlanFieldId', '=', id)
      .execute();

    if (options.length > 0) {
      await trx
        .insertInto('programmingPlanFieldOptions')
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
  _trx: Transaction<DB>,
  _sourceSubPlanId: ProgrammingSubPlanId,
  _copiedSubPlanId: ProgrammingSubPlanId
): Promise<void> => {
  //FIXME, ça me parait ambitieux de tout migrer en kysely2
  // const echantillons = await trx
  //   .selectFrom('')
  //   .selectAll()
  //   .where('programmingSubPlanId', '=', sourceSubPlanId)
  //   .execute();
  //
  // if (agreements.length > 0) {
  //   await trx
  //     .insertInto('laboratoryAgreements')
  //     .values(
  //       agreements.map((agreement) => ({
  //         ...agreement,
  //         programmingSubPlanId: copiedSubPlanId
  //       }))
  //     )
  //     .execute();
  // }
};

const duplicateLaboratoryAgreements = async (
  trx: Transaction<DB>,
  sourceSubPlanId: ProgrammingSubPlanId,
  copiedSubPlanId: ProgrammingSubPlanId
): Promise<void> => {
  const agreements = await trx
    .selectFrom('laboratoryAgreements')
    .selectAll()
    .where('programmingSubPlanId', '=', sourceSubPlanId)
    .execute();

  if (agreements.length > 0) {
    await trx
      .insertInto('laboratoryAgreements')
      .values(
        agreements.map((agreement) => ({
          ...agreement,
          programmingSubPlanId: copiedSubPlanId
        }))
      )
      .execute();
  }
};

const duplicateSubPlanWithin = async (
  trx: Transaction<DB>,
  sourceSubPlanId: ProgrammingSubPlanId,
  targetPlanId: ProgrammingPlanId,
  subPlanNumber: string
): Promise<ProgrammingSubPlanId> => {
  const { id, ...sourceSubPlan } = await trx
    .selectFrom('programmingSubPlansRaw')
    .selectAll()
    .where('id', '=', sourceSubPlanId)
    .executeTakeFirstOrThrow();

  const copiedSubPlanId = crypto.randomUUID() as ProgrammingSubPlanId;

  await trx
    .insertInto('programmingSubPlansRaw')
    .values({
      ...toProgrammingPlanSettingsRow(sourceSubPlan),
      id: copiedSubPlanId,
      programmingPlanId: targetPlanId,
      subPlanNumber,
      settingsCompleted: false
    })
    .execute();

  await duplicateSubPlanFields(trx, id, copiedSubPlanId);
  await duplicateSubPlanEchantillon(trx, id, copiedSubPlanId);
  await duplicateLaboratoryAgreements(trx, id, copiedSubPlanId);
  await prescriptionRepository.insertEmpty(
    { id: copiedSubPlanId, subPlanNumber },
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
    .selectFrom('documentProgrammingPlans')
    .select('documentId')
    .where('programmingPlanId', '=', sourcePlanId)
    .execute();

  if (links.length > 0) {
    await trx
      .insertInto('documentProgrammingPlans')
      .values(
        links.map(({ documentId }) => ({
          documentId,
          programmingPlanId: copiedPlanId
        }))
      )
      .execute();
  }
};

const duplicatePlanWithin = async (
  trx: Transaction<DB>,
  sourcePlanId: ProgrammingPlanId,
  target: {
    domainId: ProgrammingPlanDomainId;
    year: number;
    title: string;
    createdBy: string;
  },
  renumberSubPlans: boolean
): Promise<ProgrammingPlanId> => {
  const { id, ...sourcePlan } = await trx
    .selectFrom('programmingPlans')
    .selectAll()
    .where('id', '=', sourcePlanId)
    .executeTakeFirstOrThrow();

  const copiedPlanId = programmingPlanIdValidator.parse(crypto.randomUUID());

  await trx
    .insertInto('programmingPlans')
    .values({
      ...toProgrammingPlanSettingsRow(sourcePlan),
      ...target,
      id: copiedPlanId,
      settingsCompleted: false,
      createdAt: new Date(),
      launchedAt: null,
      launchedBy: null,
      closedAt: null,
      closedBy: null
    })
    .execute();

  const localStatus = await trx
    .selectFrom('programmingPlanLocalStatus')
    .selectAll()
    .where('programmingPlanId', '=', sourcePlanId)
    .execute();

  if (localStatus.length > 0) {
    await trx
      .insertInto('programmingPlanLocalStatus')
      .values(
        localStatus.map((status) => ({
          ...status,
          programmingPlanId: copiedPlanId,
          status: 'InProgress',
          sentAt: null,
          lastSentAt: null,
          lastModifiedAt: null
        }))
      )
      .execute();
  }

  const coordinators = await trx
    .selectFrom('programmingPlanNationalCoordinators')
    .selectAll()
    .where('programmingPlanId', '=', sourcePlanId)
    .execute();

  if (coordinators.length > 0) {
    await trx
      .insertInto('programmingPlanNationalCoordinators')
      .values(
        coordinators.map((coordinator) => ({
          ...coordinator,
          programmingPlanId: copiedPlanId
        }))
      )
      .execute();
  }

  await duplicatePlanFields(trx, id, copiedPlanId);

  //FIXME dupliquer les échantillons

  const subPlans = await trx
    .selectFrom('programmingSubPlansRaw')
    .select(['id', 'subPlanNumber'])
    .where('programmingPlanId', '=', sourcePlanId)
    .execute();

  for (const subPlan of subPlans) {
    await duplicateSubPlanWithin(
      trx,
      subPlan.id,
      copiedPlanId,
      renumberSubPlans
        ? nextSubPlanNumber(
            subPlan.subPlanNumber,
            await programmingSubPlanRepository.findYearSubPlanNumbers(
              target.year,
              trx
            )
          )
        : subPlan.subPlanNumber
    );
  }

  await duplicateDocumentLinks(trx, id, copiedPlanId);

  return copiedPlanId;
};

const duplicateSubPlan = async (
  programmingSubPlanId: ProgrammingSubPlanId,
  programmingPlanId: ProgrammingPlanId
): Promise<ProgrammingSubPlanId> =>
  executeTransaction(async (trx) => {
    const { subPlanNumber } = await trx
      .selectFrom('programmingSubPlansRaw')
      .select('subPlanNumber')
      .where('id', '=', programmingSubPlanId)
      .executeTakeFirstOrThrow();

    const { year } = await trx
      .selectFrom('programmingPlans')
      .select('year')
      .where('id', '=', programmingPlanId)
      .executeTakeFirstOrThrow();

    return duplicateSubPlanWithin(
      trx,
      programmingSubPlanId,
      programmingPlanId,
      nextSubPlanNumber(
        subPlanNumber,
        await programmingSubPlanRepository.findYearSubPlanNumbers(year, trx)
      )
    );
  });

const duplicatePlan = async (
  programmingPlanId: ProgrammingPlanId,
  createdBy: string
): Promise<ProgrammingPlanId> =>
  executeTransaction(async (trx) => {
    const { domainId, year, title } = await trx
      .selectFrom('programmingPlans')
      .select(['domainId', 'year', 'title'])
      .where('id', '=', programmingPlanId)
      .executeTakeFirstOrThrow();

    return duplicatePlanWithin(
      trx,
      programmingPlanId,
      {
        domainId,
        year,
        title: copiedLabel(title),
        createdBy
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
    createdBy: string;
  },
  renumberSubPlans: boolean
): Promise<ProgrammingPlanDomainId> => {
  const copiedDomainId = crypto.randomUUID() as ProgrammingPlanDomainId;

  await trx
    .insertInto('programmingPlanDomains')
    .values({ id: copiedDomainId, year: target.year, label: target.label })
    .execute();

  const plans = await trx
    .selectFrom('programmingPlans')
    .select(['id', 'title'])
    .where('domainId', '=', sourceDomainId)
    .execute();

  for (const plan of plans) {
    await duplicatePlanWithin(
      trx,
      plan.id,
      {
        domainId: copiedDomainId,
        year: target.year,
        title: plan.title,
        createdBy: target.createdBy
      },
      renumberSubPlans
    );
  }

  return copiedDomainId;
};

const duplicateDomain = async (
  programmingPlanDomainId: ProgrammingPlanDomainId,
  createdBy: string
): Promise<ProgrammingPlanDomainId> =>
  executeTransaction(async (trx) => {
    const { year, label } = await trx
      .selectFrom('programmingPlanDomains')
      .select(['year', 'label'])
      .where('id', '=', programmingPlanDomainId)
      .executeTakeFirstOrThrow();

    return duplicateDomainWithin(
      trx,
      programmingPlanDomainId,
      { year, label: copiedLabel(label), createdBy },
      true
    );
  });

const duplicateCampaign = async (
  year: number,
  createdBy: string
): Promise<void> =>
  executeTransaction(async (trx) => {
    const domains = await trx
      .selectFrom('programmingPlanDomains')
      .select(['id', 'label'])
      .where('year', '=', year)
      .execute();

    for (const domain of domains) {
      await duplicateDomainWithin(
        trx,
        domain.id,
        { year: year + 1, label: domain.label, createdBy },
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
