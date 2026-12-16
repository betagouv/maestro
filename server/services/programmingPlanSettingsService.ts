import type { Insertable, Transaction } from 'kysely';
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
import { newKysely2 } from '../repositories/kysely';
import type {
  DB,
  ProgrammingPlansSamples,
  ProgrammingSubPlansSamples
} from '../repositories/kysely.types2';
import { toProgrammingPlanSettingsRow } from '../repositories/programmingPlanSettingsRow';
import { programmingSubPlanRepository } from '../repositories/programmingSubPlanRepository';
import { specificDataFieldConfigRepository } from '../repositories/specificDataFieldConfigRepository';
import { toKysely2, toKysely2String } from '../utils/kysely.utils';

type PlanFieldRow = {
  id: ProgrammingPlanFieldId;
  field_id: SpecificDataFieldId;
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
    .updateTable('programming_sub_plan_fields_raw')
    .set({ inheritance: 'Own', required: planField.required })
    .where('id', 'in', programmingSubPlanFieldIds)
    .execute();

  await trx
    .deleteFrom('programming_sub_plan_field_options')
    .where('programming_sub_plan_field_id', 'in', programmingSubPlanFieldIds)
    .execute();

  const planFieldOptions = await trx
    .selectFrom('programming_plan_field_options')
    .select('specific_data_field_option_id')
    .where('programming_plan_field_id', '=', planField.id)
    .execute();

  if (planFieldOptions.length > 0) {
//FIXME remettre le insertBulk
    await trx
      .insertInto('programming_sub_plan_field_options')
      .values(
        programmingSubPlanFieldIds.flatMap((programming_sub_plan_field_id) =>
          planFieldOptions.map(({ specific_data_field_option_id }) => ({
            programming_sub_plan_field_id,
            specific_data_field_option_id
          }))
        )
      )
      .execute();
  }
};

const releasePlanFields = async (
  trx: Transaction<DB>,
  programmingPlanId: ProgrammingPlanId,
  planFields: PlanFieldRow[]
): Promise<void> => {
  for (const planField of planFields) {
    const subPlanFields = await trx
      .selectFrom('programming_sub_plan_fields_raw as spf')
      .innerJoin(
        'programming_sub_plans_raw as sp',
        'sp.id',
        'spf.programming_sub_plan_id'
      )
      .select(['spf.id', 'spf.inheritance'])
      .where('sp.programming_plan_id', '=', programmingPlanId)
      .where('spf.field_id', '=', planField.field_id)
      .execute();

    const excludedIds = subPlanFields
      .filter((_) => _.inheritance === 'Excluded')
      .map((_) => _.id);

    if (excludedIds.length > 0) {
      await trx
        .deleteFrom('programming_sub_plan_fields_raw')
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
    .selectFrom('programming_sub_plans_raw')
    .select('id')
    .where('programming_plan_id', '=', programmingPlanId)
    .execute();

  if (subPlans.length === 0) {
    return;
  }

  const subPlanFieldOrders = await trx
    .selectFrom('programming_sub_plan_fields_raw as spf')
    .innerJoin(
      'programming_sub_plans_raw as sp',
      'sp.id',
      'spf.programming_sub_plan_id'
    )
    .select(['spf.programming_sub_plan_id', 'spf.order'])
    .where('sp.programming_plan_id', '=', programmingPlanId)
    .execute();

  const lastOrderBySubPlanId: Record<string, number> = {};
  for (const row of subPlanFieldOrders) {
    lastOrderBySubPlanId[row.programming_sub_plan_id] = Math.max(
      lastOrderBySubPlanId[row.programming_sub_plan_id] ?? 0,
      row.order
    );
  }

  await trx
    .insertInto('programming_sub_plan_fields_raw')
    .values(
      subPlans.flatMap(({ id }) =>
        fieldIds.map((field_id, index) => ({
          programming_sub_plan_id: id,
          field_id,
          order: (lastOrderBySubPlanId[id] ?? 0) + index + 1,
          inheritance: 'Inherited' as const
        }))
      )
    )
    .onConflict((oc) =>
      oc
        .columns(['programming_sub_plan_id', 'field_id'])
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
    .deleteFrom('programming_plan_national_coordinators')
    .where('programming_plan_id', '=', programmingPlanId)
    .$if(userIds.length > 0, (qb) => qb.where('user_id', 'not in', userIds))
    .execute();

  if (userIds.length > 0) {
    await trx
      .insertInto('programming_plan_national_coordinators')
      .values(
        userIds.map((userId) => ({
          programming_plan_id: programmingPlanId,
          user_id: userId
        }))
      )
      .onConflict((oc) =>
        oc.columns(['programming_plan_id', 'user_id']).doNothing()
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
    .deleteFrom('document_programming_plans')
    .where('programming_plan_id', '=', programmingPlanId)
    .where('document_id', 'in', (eb) =>
      eb
        .selectFrom('documents')
        .select('id')
        .where('kind', '=', 'TechnicalInstruction')
    )
    .execute();

  if (technicalInstructionToCreate) {
    await documentRepository.insertNewKysely2(
      technicalInstructionToCreate,
      trx
    );
  }

  if (technicalInstruction) {
    await trx
      .insertInto('document_programming_plans')
      .values({
        document_id: technicalInstruction.id,
        programming_plan_id: programmingPlanId
      })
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
  newKysely2.transaction().execute(async (trx) => {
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

    const storedSettings = await trx
      .selectFrom('programming_plans')
      .select(
        ProgrammingPlanSettingKey.options
          .map(managedKey)
          .map((value) => toKysely2String(value))
      )
      .where('id', '=', programmingPlanId)
      .executeTakeFirstOrThrow();

    await trx
      .updateTable('programming_plans')
      .set(toKysely2(toProgrammingPlanSettingsRow(settings)))
      .where('id', '=', programmingPlanId)
      .execute();

    await trx
      .deleteFrom('programming_plans_echantillons')
      .where(
        'fk_programming_plans_echantillons_id_programming_plans_id',
        '=',
        programmingPlanId
      )
      .execute();
    if ((settings.samples?.length ?? 0) > 0) {
      for (const sample of settings.samples ?? []) {
        const sampleDb: Insertable<ProgrammingPlansSamples> = {
          fk_programming_plans_echantillons_id_programming_plans_id:
            programmingPlanId,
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

    for (const settingKey of ProgrammingPlanSettingKey.options) {
      const managed: boolean = settings[managedKey(settingKey)];

      const managedKeyKysely2 = toKysely2String(managedKey(settingKey));
      if (managed === storedSettings[managedKeyKysely2]) {
        continue;
      }

      if (managed) {
        await trx
          .updateTable('programming_sub_plans_raw')
          .set(managedKeyKysely2, false)
          .where('programming_plan_id', '=', programmingPlanId)
          .$if(
            SubstanceKindsDependentSettingKey.safeParse(settingKey).success,
            (qb) => qb.where('substance_kinds_managed', '=', false)
          )
          .execute();
      } else {
        if (settingKey !== 'samples') {
          await trx
            .updateTable('programming_sub_plans_raw')
            .set(
              toKysely2(
                toProgrammingPlanSettingsRow(pick(settings, settingKey))
              )
            )
            .set(managedKeyKysely2, true)
            .where('programming_plan_id', '=', programmingPlanId)
            .where(managedKeyKysely2, '=', false)
            .execute();
        } else {
          const updated = await trx
            .updateTable('programming_sub_plans_raw')
            .set('samples_managed', true)
            .where('programming_plan_id', '=', programmingPlanId)
            .where('samples_managed', '=', false)
            .returning('id')
            .execute();
          const updatedSubPlanIds = updated.map(({ id }) => id);
          await trx
            .deleteFrom('programming_sub_plans_echantillons')
            .where(
              'fk_programming_sub_plans_echantillons_id_programming_sub_plans_id',
              'in',
              updatedSubPlanIds
            )
            .execute();

          if ((settings.samples?.length ?? 0) > 0) {
            for (const subPlanId of updatedSubPlanIds) {
              for (const sample of settings.samples ?? []) {
                const sampleDb: Insertable<ProgrammingSubPlansSamples> = {
                  fk_programming_sub_plans_echantillons_id_programming_sub_plans_id:
                    subPlanId,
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
      }
    }

    if (settings.substanceKindsManaged) {
      for (const { settingKey, substanceKind } of SubstancesSettings) {
        if (!(settings.substanceKinds ?? []).includes(substanceKind)) {
          await trx
            .updateTable('programming_sub_plans_raw')
            .set(toKysely2String(settingKey), null)
            .where('programming_plan_id', '=', programmingPlanId)
            .where('substance_kinds_managed', '=', false)
            .where(toKysely2String(managedKey(settingKey)), '=', true)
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
    const storedFieldIds = new Set(
      storedFields.map(({ field_id }) => field_id)
    );

    await releasePlanFields(
      trx,
      programmingPlanId,
      storedFields.filter(({ field_id }) => !nextFieldIds.has(field_id))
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
  newKysely2.transaction().execute(async (trx) => {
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
    const planFieldIds = new Set(planFields.map(({ field_id }) => field_id));
    const bodyFieldIds = new Set(fields.map(({ fieldId }) => fieldId));

    const claimed: ProgrammingSubPlanFieldSetting[] = fields.map((field) => ({
      ...field,
      inheritance: planFieldIds.has(field.fieldId) ? field.inheritance : 'Own',
      managedAtPlanLevel: planFieldIds.has(field.fieldId)
    }));

    const omitted: ProgrammingSubPlanFieldSetting[] = planFields
      .filter(({ field_id }) => !bodyFieldIds.has(field_id))
      .map(({ field_id, required }) => ({
        fieldId: field_id,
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
