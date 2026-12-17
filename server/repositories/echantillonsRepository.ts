import type { Insertable, Transaction } from 'kysely';
import type { ProgrammingPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanId';
import type { ProgrammingPlanSampleSetting } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting';
import type { ProgrammingSubPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import type {
  DB,
  PlansEchantillons,
  SubPlansEchantillons
} from './kysely.types2';

export const insertPlanEchantillons = async (
  programmingPlanId: ProgrammingPlanId,
  sample: ProgrammingPlanSampleSetting,
  trx: Transaction<DB>
): Promise<void> => {
  const sampleDb: Insertable<PlansEchantillons> = {
    fk_plans_echantillons_id_plans_id: programmingPlanId,
    plans_echantillons_substance_kinds: sample.substanceKinds,
    plans_echantillons_copy2_required: sample.copies[1].required,
    plans_echantillons_copy2_recipient_kinds: sample.copies[1].recipientKinds,
    plans_echantillons_copy3_required: sample.copies[2].required,
    plans_echantillons_copy3_recipient_kinds: sample.copies[2].recipientKinds
  };
  await trx.insertInto('plans_echantillons').values(sampleDb).execute();
};
export const insertSubPlanEchantillon = async (
  subPlanId: ProgrammingSubPlanId,
  sample: ProgrammingPlanSampleSetting,
  trx: Transaction<DB>
): Promise<void> => {
  const sampleDb: Insertable<SubPlansEchantillons> = {
    fk_sub_plans_echantillons_id_sub_plans_id: subPlanId,
    sub_plans_echantillons_substance_kinds: sample.substanceKinds,
    sub_plans_echantillons_copy2_required: sample.copies[1].required,
    sub_plans_echantillons_copy2_recipient_kinds:
      sample.copies[1].recipientKinds,
    sub_plans_echantillons_copy3_required: sample.copies[2].required,
    sub_plans_echantillons_copy3_recipient_kinds:
      sample.copies[2].recipientKinds
  };
  await trx.insertInto('sub_plans_echantillons').values(sampleDb).execute();
};
