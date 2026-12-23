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
  echantillons: ProgrammingPlanSampleSetting[],
  trx: Transaction<DB>
): Promise<void> => {
  //FIXME upsert
  await trx
    .deleteFrom('plans_echantillons')
    .where('fk_plans_echantillons__plans_id', '=', programmingPlanId)
    .execute();

  if (echantillons.length > 0) {
    for (const echantillon of echantillons) {
      const echantillonDb: Insertable<PlansEchantillons> = {
        fk_plans_echantillons__plans_id: programmingPlanId,
        plans_echantillons_substance_kinds: echantillon.substanceKinds,
        plans_echantillons_copy2_required: echantillon.copies[1].required,
        plans_echantillons_copy2_recipient_kinds:
          echantillon.copies[1].recipientKinds,
        plans_echantillons_copy3_required: echantillon.copies[2].required,
        plans_echantillons_copy3_recipient_kinds:
          echantillon.copies[2].recipientKinds
      };
      await trx
        .insertInto('plans_echantillons')
        .values(echantillonDb)
        .execute();
    }
  }
};
export const insertSubPlanEchantillon = async (
  subPlanId: ProgrammingSubPlanId,
  echantillons: ProgrammingPlanSampleSetting[],
  trx: Transaction<DB>
): Promise<void> => {
  //FIXME attention on ne peut pas delete comme ça, car on va reset les labos à chaque save, il faut upsert et delete les disparus
  await trx
    .deleteFrom('sub_plans_echantillons')
    .where('fk_sub_plans_echantillons__sub_plans_id', '=', subPlanId)
    .execute();
  if ((echantillons?.length ?? 0) > 0) {
    for (const echantillon of echantillons ?? []) {
      const sampleDb: Insertable<SubPlansEchantillons> = {
        fk_sub_plans_echantillons__sub_plans_id: subPlanId,
        sub_plans_echantillons_substance_kinds: echantillon.substanceKinds,
        sub_plans_echantillons_copy2_required: echantillon.copies[1].required,
        sub_plans_echantillons_copy2_recipient_kinds:
          echantillon.copies[1].recipientKinds,
        sub_plans_echantillons_copy3_required: echantillon.copies[2].required,
        sub_plans_echantillons_copy3_recipient_kinds:
          echantillon.copies[2].recipientKinds
      };
      await trx.insertInto('sub_plans_echantillons').values(sampleDb).execute();
    }
  }
};

export const upsertSubPlanEchantillons = async (
  oldPlanManaged: boolean,
  newPlanManaged: boolean,
  planId: ProgrammingPlanId,
  trx: Transaction<DB>
): Promise<void> => {
  // si on manage au niveau du plan, on doit écraser les échantillons des sous-plans NON managed
  if (newPlanManaged) {
    //FIXME pas certain que ça soit utile, car si on delete les échantillons disparus du plan avant, alors la cascade fera son taff
    await trx
      .deleteFrom('sub_plans_echantillons_raw')
      .innerJoin(
        'programming_sub_plans_raw',
        'programming_sub_plans_raw.id',
        'fk_sub_plans_echantillons__sub_plans_id'
      )
      .where('programming_sub_plans_raw.programming_plan_id', '=', planId)
      .where(
        'sub_plans_echantillons_raw.fk_sub_plans_echantillons__plans_echantillons_id',
        'is not',
        null
      )
      .where((eb) =>
        eb(
          'sub_plans_echantillons_raw.fk_sub_plans_echantillons__plans_echantillons_id',
          'not in',
          eb
            .selectFrom('plans_echantillons')
            .select('plans_echantillons_id')
            .where(
              'plans_echantillons.fk_plans_echantillons__plans_id',
              '=',
              planId
            )
        )
      )
      .execute();
    // FIXME ajouter les echantillons nouveau du plan dans les sous plan not managed
  }

  //si on ne manage plus au niveau du plan, alors on doit mettre à jours les échantillons des sous-plans NON managed
  if (oldPlanManaged && !newPlanManaged) {
  }
};
