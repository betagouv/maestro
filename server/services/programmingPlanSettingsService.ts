import type { Transaction } from 'kysely';
import { pick } from 'lodash-es';
import type { DocumentChecked } from 'maestro-shared/schema/Document/Document';
import type { ProgrammingPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanId';
import type { ProgrammingPlanNationalCoordinator } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanNationalCoordinator';
import {
  managedKey,
  ProgrammingPlanSettingKey,
  SubstanceKindsDependentSettingKey,
  SubstancesSettings
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSettings';
import type {
  ProgrammingPlanSettingsForm,
  ProgrammingPlanTechnicalInstruction,
  ProgrammingSubPlanSettingsForm
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSettingsForm';
import type { ProgrammingSubPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import type { ProgrammingSubPlanFieldSetting } from 'maestro-shared/schema/SpecificData/FieldConfigInput';
import type {
  ProgrammingPlanFieldId,
  ProgrammingSubPlanFieldId,
  SpecificDataFieldId
} from 'maestro-shared/schema/SpecificData/ProgrammingSubPlanFieldConfig';
import { documentRepository } from '../repositories/documentRepository';
import { executeTransaction, insertIntoBulk } from '../repositories/kysely';
import type { DB } from '../repositories/kysely.type';
import { toProgrammingPlanSettingsRow } from '../repositories/programmingPlanSettingsRow';
import { programmingSubPlanRepository } from '../repositories/programmingSubPlanRepository';
import { specificDataFieldConfigRepository } from '../repositories/specificDataFieldConfigRepository';

type PlanFieldRow = {
  id: ProgrammingPlanFieldId;
  fieldId: SpecificDataFieldId;
  required: boolean;
};

const freezePlanFieldOnSubPlanFields = async (
  trx: Transaction<DB>,
  planField: PlanFieldRow,
  programmingSubPlanFieldIds: ProgrammingSubPlanFieldId[]
): Promise<void> => {
  if (programmingSubPlanFieldIds.length === 0) {
    return;
  }

  await trx
    .updateTable('programmingSubPlanFieldsRaw')
    .set({ inheritance: 'Own', required: planField.required })
    .where('id', 'in', programmingSubPlanFieldIds)
    .execute();

  await trx
    .deleteFrom('programmingSubPlanFieldOptions')
    .where('programmingSubPlanFieldId', 'in', programmingSubPlanFieldIds)
    .execute();

  const planFieldOptions = await trx
    .selectFrom('programmingPlanFieldOptions')
    .select('specificDataFieldOptionId')
    .where('programmingPlanFieldId', '=', planField.id)
    .execute();

  if (planFieldOptions.length > 0) {
    const programmingPlanFieldOptions = programmingSubPlanFieldIds.flatMap(
      (programmingSubPlanFieldId) =>
        planFieldOptions.map(({ specificDataFieldOptionId }) => ({
          programmingSubPlanFieldId,
          specificDataFieldOptionId
        }))
    );
    await insertIntoBulk(
      programmingPlanFieldOptions,
      'programmingSubPlanFieldOptions',
      trx
    );
  }
};

const releasePlanFields = async (
  trx: Transaction<DB>,
  programmingPlanId: ProgrammingPlanId,
  planFields: PlanFieldRow[]
): Promise<void> => {
  for (const planField of planFields) {
    const subPlanFields = await trx
      .selectFrom('programmingSubPlanFieldsRaw as spf')
      .innerJoin(
        'programmingSubPlansRaw as sp',
        'sp.id',
        'spf.programmingSubPlanId'
      )
      .select(['spf.id', 'spf.inheritance'])
      .where('sp.programmingPlanId', '=', programmingPlanId)
      .where('spf.fieldId', '=', planField.fieldId)
      .execute();

    const excludedIds = subPlanFields
      .filter((_) => _.inheritance === 'Excluded')
      .map((_) => _.id);

    if (excludedIds.length > 0) {
      await trx
        .deleteFrom('programmingSubPlanFieldsRaw')
        .where('id', 'in', excludedIds)
        .execute();
    }

    await freezePlanFieldOnSubPlanFields(
      trx,
      planField,
      subPlanFields
        .filter((_) => _.inheritance === 'Inherited')
        .map((_) => _.id)
    );
  }
};

const attachPlanFieldsToSubPlans = async (
  trx: Transaction<DB>,
  programmingPlanId: ProgrammingPlanId,
  fieldIds: SpecificDataFieldId[]
): Promise<void> => {
  if (fieldIds.length === 0) {
    return;
  }

  const subPlans = await trx
    .selectFrom('programmingSubPlansRaw')
    .select('id')
    .where('programmingPlanId', '=', programmingPlanId)
    .execute();

  if (subPlans.length === 0) {
    return;
  }

  const subPlanFieldOrders = await trx
    .selectFrom('programmingSubPlanFieldsRaw as spf')
    .innerJoin(
      'programmingSubPlansRaw as sp',
      'sp.id',
      'spf.programmingSubPlanId'
    )
    .select(['spf.programmingSubPlanId', 'spf.order'])
    .where('sp.programmingPlanId', '=', programmingPlanId)
    .execute();

  const lastOrderBySubPlanId: Record<string, number> = {};
  for (const row of subPlanFieldOrders) {
    lastOrderBySubPlanId[row.programmingSubPlanId] = Math.max(
      lastOrderBySubPlanId[row.programmingSubPlanId] ?? 0,
      row.order
    );
  }

  await trx
    .insertInto('programmingSubPlanFieldsRaw')
    .values(
      subPlans.flatMap(({ id }) =>
        fieldIds.map((fieldId, index) => ({
          programmingSubPlanId: id,
          fieldId,
          order: (lastOrderBySubPlanId[id] ?? 0) + index + 1,
          inheritance: 'Inherited' as const
        }))
      )
    )
    .onConflict((oc) =>
      oc
        .columns(['programmingSubPlanId', 'fieldId'])
        .doUpdateSet({ inheritance: 'Inherited' })
    )
    .execute();
};

const replaceNationalCoordinators = async (
  trx: Transaction<DB>,
  programmingPlanId: ProgrammingPlanId,
  nationalCoordinators: ProgrammingPlanNationalCoordinator[]
): Promise<void> => {
  const userIds = nationalCoordinators.map(({ id }) => id);

  await trx
    .deleteFrom('programmingPlanNationalCoordinators')
    .where('programmingPlanId', '=', programmingPlanId)
    .$if(userIds.length > 0, (qb) => qb.where('userId', 'not in', userIds))
    .execute();

  if (userIds.length > 0) {
    await trx
      .insertInto('programmingPlanNationalCoordinators')
      .values(userIds.map((userId) => ({ programmingPlanId, userId })))
      .onConflict((oc) =>
        oc.columns(['programmingPlanId', 'userId']).doNothing()
      )
      .execute();
  }
};

const replaceTechnicalInstruction = async (
  trx: Transaction<DB>,
  programmingPlanId: ProgrammingPlanId,
  technicalInstruction: ProgrammingPlanTechnicalInstruction | null,
  technicalInstructionToCreate: DocumentChecked | undefined
): Promise<void> => {
  await trx
    .deleteFrom('documentProgrammingPlans')
    .where('programmingPlanId', '=', programmingPlanId)
    .where('documentId', 'in', (eb) =>
      eb
        .selectFrom('documents')
        .select('id')
        .where('kind', '=', 'TechnicalInstruction')
    )
    .execute();

  if (technicalInstructionToCreate) {
    await documentRepository.insert(technicalInstructionToCreate, trx);
  }

  if (technicalInstruction) {
    await trx
      .insertInto('documentProgrammingPlans')
      .values({ documentId: technicalInstruction.id, programmingPlanId })
      .execute();
  }
};

const savePlanSettings = (
  programmingPlanId: ProgrammingPlanId,
  {
    fields,
    nationalCoordinators,
    technicalInstruction,
    ...settings
  }: ProgrammingPlanSettingsForm,
  technicalInstructionToCreate?: DocumentChecked
): Promise<void> =>
  executeTransaction(async (trx) => {
    console.info('Update programming plan settings', programmingPlanId);

    await replaceNationalCoordinators(
      trx,
      programmingPlanId,
      nationalCoordinators
    );

    await replaceTechnicalInstruction(
      trx,
      programmingPlanId,
      technicalInstruction,
      technicalInstructionToCreate
    );

    // FIXME ici on passe en newkysely2 et on insère les samples proprement ?
    const storedSettings = await trx
      .selectFrom('programmingPlans')
      .select(ProgrammingPlanSettingKey.options.map(managedKey))
      .where('id', '=', programmingPlanId)
      .executeTakeFirstOrThrow();

    await trx
      .updateTable('programmingPlans')
      .set(toProgrammingPlanSettingsRow(settings))
      .where('id', '=', programmingPlanId)
      .execute();

    for (const settingKey of ProgrammingPlanSettingKey.options) {
      const managed = settings[managedKey(settingKey)];

      if (managed === storedSettings[managedKey(settingKey)]) {
        continue;
      }

      if (managed) {
        await trx
          .updateTable('programmingSubPlansRaw')
          .set(managedKey(settingKey), false)
          .where('programmingPlanId', '=', programmingPlanId)
          .$if(
            SubstanceKindsDependentSettingKey.safeParse(settingKey).success,
            (qb) => qb.where('substanceKindsManaged', '=', false)
          )
          .execute();
      } else {
        await trx
          .updateTable('programmingSubPlansRaw')
          .set(toProgrammingPlanSettingsRow(pick(settings, settingKey)))
          .set(managedKey(settingKey), true)
          .where('programmingPlanId', '=', programmingPlanId)
          .where(managedKey(settingKey), '=', false)
          .execute();
      }
    }

    if (settings.substanceKindsManaged) {
      for (const { settingKey, substanceKind } of SubstancesSettings) {
        if (!(settings.substanceKinds ?? []).includes(substanceKind)) {
          await trx
            .updateTable('programmingSubPlansRaw')
            .set(settingKey, null)
            .where('programmingPlanId', '=', programmingPlanId)
            .where('substanceKindsManaged', '=', false)
            .where(managedKey(settingKey), '=', true)
            .execute();
        }
      }
    }

    const storedFields =
      await specificDataFieldConfigRepository.findPlanFieldRows(
        trx,
        programmingPlanId
      );
    const nextFieldIds = new Set(fields.map(({ fieldId }) => fieldId));
    const storedFieldIds = new Set(storedFields.map(({ fieldId }) => fieldId));

    await releasePlanFields(
      trx,
      programmingPlanId,
      storedFields.filter(({ fieldId }) => !nextFieldIds.has(fieldId))
    );

    await specificDataFieldConfigRepository.replacePlanFields(
      trx,
      programmingPlanId,
      fields
    );

    await attachPlanFieldsToSubPlans(
      trx,
      programmingPlanId,
      fields
        .filter(({ fieldId }) => !storedFieldIds.has(fieldId))
        .map(({ fieldId }) => fieldId)
    );
  });

const saveSubPlanSettings = (
  programmingPlanId: ProgrammingPlanId,
  programmingSubPlanId: ProgrammingSubPlanId,
  { fields, ...settings }: ProgrammingSubPlanSettingsForm
): Promise<void> =>
  executeTransaction(async (trx) => {
    console.info('Update programming sub-plan settings', programmingSubPlanId);

    const ownSettings = pick(settings, [
      'settingsCompleted',
      'subPlanNumber',
      'sachaContextSigle',
      ...ProgrammingPlanSettingKey.options.flatMap((settingKey) =>
        settings[managedKey(settingKey)]
          ? [settingKey, managedKey(settingKey)]
          : [managedKey(settingKey)]
      )
    ]);

    await programmingSubPlanRepository.updateSettings(
      programmingSubPlanId,
      ownSettings,
      trx
    );

    const planFields =
      await specificDataFieldConfigRepository.findPlanFieldRows(
        trx,
        programmingPlanId
      );
    const planFieldIds = new Set(planFields.map(({ fieldId }) => fieldId));
    const bodyFieldIds = new Set(fields.map(({ fieldId }) => fieldId));

    const claimed: ProgrammingSubPlanFieldSetting[] = fields.map((field) => ({
      ...field,
      inheritance: planFieldIds.has(field.fieldId) ? field.inheritance : 'Own',
      managedAtPlanLevel: planFieldIds.has(field.fieldId)
    }));

    const omitted: ProgrammingSubPlanFieldSetting[] = planFields
      .filter(({ fieldId }) => !bodyFieldIds.has(fieldId))
      .map(({ fieldId, required }) => ({
        fieldId,
        required,
        optionIds: [],
        inheritance: 'Inherited',
        managedAtPlanLevel: true
      }));

    await specificDataFieldConfigRepository.replaceSubPlanFields(
      trx,
      programmingSubPlanId,
      [...claimed, ...omitted]
    );
  });

export const programmingPlanSettingsService = {
  savePlanSettings,
  saveSubPlanSettings
};
