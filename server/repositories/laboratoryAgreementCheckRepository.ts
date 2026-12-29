import type { Transaction } from 'kysely';
import type { SubPlanEchantillonId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting';
import type { DB } from './kysely.types2';

const setChecked = async (
  subPlanEchantillonId: SubPlanEchantillonId,
  userId: string,
  trx: Transaction<DB>
): Promise<void> => {
  await trx
    .updateTable('sub_plans_echantillons')
    .set({
      fk_sub_plans_echantillons__users_checked_by: userId,
      sub_plans_echantillons_checked_at: new Date()
    })
    .where('sub_plans_echantillons_id', '=', subPlanEchantillonId)
    .execute();
};

export const laboratoryAgreementCheckRepository = { setChecked };
