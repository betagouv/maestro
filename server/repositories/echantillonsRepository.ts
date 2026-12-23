import type { Insertable, Transaction } from 'kysely';
import type { ProgrammingPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanId';
import type { ProgrammingPlanSampleSetting } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting';
import type { ProgrammingSubPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import type {
  DB,
  PlansEchantillons,
  SubPlansEchantillons
} from './kysely.types2';

export const upsertPlanEchantillons = async (
  programmingPlanId: ProgrammingPlanId,
  echantillons: ProgrammingPlanSampleSetting[],
  oldPlanManaged: boolean,
  newPlanManaged: boolean,
  trx: Transaction<DB>
): Promise<void> => {
  const usedIds = echantillons
    .filter((e) => e.echantillon_type === 'PLAN')
    .map((e) => e.plans_echantillons_id)
    .filter((e) => e !== null);

  if (newPlanManaged) {
    let builder = trx
      .deleteFrom('plans_echantillons')
      .where('fk_plans_echantillons__plans_id', '=', programmingPlanId);
    if (usedIds.length > 0) {
      builder = builder.where('plans_echantillons_id', 'not in', usedIds);
    }
    await builder.execute();

    if (echantillons.length > 0) {
      for (const echantillon of echantillons) {
        if (echantillon.echantillon_type === 'PLAN') {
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
          if (echantillon.plans_echantillons_id) {
            await trx
              .updateTable('plans_echantillons')
              .set(echantillonDb)
              .where(
                'plans_echantillons_id',
                '=',
                echantillon.plans_echantillons_id
              )
              .execute();
          } else {
            await trx
              .insertInto('plans_echantillons')
              .values(echantillonDb)
              .execute();
          }
        }
      }
    }
  }

  //si le managed a changé, cela a des impact sur les échantillons des sous-plans
  if (oldPlanManaged !== newPlanManaged) {
    if (newPlanManaged) {
      // On doit ajouter tous les nouveaux échantillons du plan sur les sous-plans qui ne managent pas leurs échantillons
      await trx
        .insertInto('sub_plans_echantillons_raw')
        .columns([
          'fk_sub_plans_echantillons__plans_echantillons_id',
          'fk_sub_plans_echantillons__sub_plans_id'
        ])
        .expression((eb) =>
          eb
            .selectFrom('plans_echantillons')
            .innerJoin(
              'programming_plans',
              'programming_plans.id',
              'fk_plans_echantillons__plans_id'
            )
            .leftJoin(
              'programming_sub_plans_raw',
              'programming_sub_plans_raw.programming_plan_id',
              'programming_plans.id'
            )
            .select([
              'plans_echantillons.plans_echantillons_id',
              'programming_sub_plans_raw.id'
            ])
            .where('programming_plans.id', '=', programmingPlanId)
            .where(
              'programming_sub_plans_raw.echantillons_managed',
              'is',
              false
            )
        )
        .onConflict((oc) =>
          oc
            .constraint(
              'sub_plans_echantillons_raw_plan_id_and_subplan_id_unique'
            )
            .doNothing()
        )
        .execute();
    } else {
      //si on ne manage plus au niveau du plan, alors on doit mettre à jours les échantillons des sous-plans NON managed

      await trx
        .updateTable('sub_plans_echantillons_raw')
        .innerJoin(
          'plans_echantillons',
          'plans_echantillons_id',
          'fk_sub_plans_echantillons__plans_echantillons_id'
        )
        .where('fk_plans_echantillons__plans_id', '=', programmingPlanId)
        .set((eb) => ({
          fk_sub_plans_echantillons__plans_echantillons_id: null,
          sub_plans_echantillons_substance_kinds: eb.ref(
            'plans_echantillons_substance_kinds'
          ),
          sub_plans_echantillons_copy2_recipient_kinds: eb.ref(
            'plans_echantillons_copy2_recipient_kinds'
          ),
          sub_plans_echantillons_copy3_recipient_kinds: eb.ref(
            'plans_echantillons_copy3_recipient_kinds'
          ),
          sub_plans_echantillons_copy2_required: eb.ref(
            'plans_echantillons_copy2_required'
          ),
          sub_plans_echantillons_copy3_required: eb.ref(
            'plans_echantillons_copy3_required'
          )
        }))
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
