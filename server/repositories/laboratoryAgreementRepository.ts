import { type Insertable, sql, type Transaction } from 'kysely';
import type { FindLaboratoryAgreementsOptions } from 'maestro-shared/schema/Laboratory/FindLaboratoryAgreementsOptions';
import {
  LaboratoryAgreement,
  type LaboratoryAgreementUpdate
} from 'maestro-shared/schema/Laboratory/LaboratoryAgreement';
import type { SubPlanEchantillonId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting';
import { knexInstance as db } from './db';
import { kysely } from './kysely';
import type { DB, SubPlansEchantillonsLaboratory } from './kysely.types2';

const findMany = async (
  opts?: FindLaboratoryAgreementsOptions
): Promise<LaboratoryAgreement[]> => {
  console.info('Find all laboratory agreements');

  let query = kysely
    .selectFrom('laboratoryAgreements')
    .innerJoin(
      'laboratories',
      'laboratories.id',
      'laboratoryAgreements.laboratoryId'
    )
    .innerJoin(
      'programmingSubPlans',
      'programmingSubPlans.id',
      'laboratoryAgreements.programmingSubPlanId'
    )
    .innerJoin(
      'programmingPlans',
      'programmingPlans.id',
      'programmingSubPlans.programmingPlanId'
    )
    .select([
      'laboratoryAgreements.laboratoryId',
      'laboratoryAgreements.programmingSubPlanId',
      'laboratoryAgreements.substanceKind',
      'laboratoryAgreements.referenceLaboratory',
      'laboratoryAgreements.detectionAnalysis',
      'laboratoryAgreements.confirmationAnalysis'
    ])
    .orderBy('laboratories.name', 'asc');

  if (opts?.year) {
    query = query.where('programmingPlans.year', '=', opts.year);
  }

  if (opts?.programmingSubPlanIds?.length) {
    query = query.where(
      'laboratoryAgreements.programmingSubPlanId',
      'in',
      opts.programmingSubPlanIds
    );
  }

  if (opts?.substanceKinds?.length) {
    query = query.where(
      'laboratoryAgreements.substanceKind',
      'in',
      opts.substanceKinds
    );
  }

  if (opts?.laboratoryIds?.length) {
    query = query.where(
      'laboratoryAgreements.laboratoryId',
      'in',
      opts.laboratoryIds
    );
  }

  const matrixKinds = opts?.matrixKinds;
  if (matrixKinds?.length) {
    query = query.where(
      (eb) => sql<boolean>`exists (
        select 1 from jsonb_array_elements(${eb.ref('programmingSubPlans.matrices')}->'items') item
        where item->>'matrixKind' in (${sql.join(matrixKinds)})
      )`
    );
  }

  if (opts?.withoutLab) {
    return [];
  }

  const rows = await query.execute();
  return rows.map((row) => LaboratoryAgreement.parse(row));
};

const upsert = async (
  subPlanEchantillonId: SubPlanEchantillonId,
  values: Insertable<
    Pick<
      SubPlansEchantillonsLaboratory,
      | 'fk_sub_plans_echantillons_laboratory__laboratory_id'
      | 'sub_plans_echantillons_laboratory_type'
    >
  >[],
  trx: Transaction<DB>
): Promise<void> => {
  await trx
    .insertInto('sub_plans_echantillons_laboratory')
    .values(
      values.map((v) => ({
        ...v,
        fk_sub_plans_echantillons_laboratory__sub_plans_echantillons_id:
          subPlanEchantillonId
      }))
    )
    .onConflict((oc) =>
      oc
        .columns([
          'fk_sub_plans_echantillons_laboratory__laboratory_id',
          'fk_sub_plans_echantillons_laboratory__sub_plans_echantillons_id'
        ])
        .doUpdateSet((eb) => ({
          sub_plans_echantillons_laboratory_type: eb.ref(
            'excluded.sub_plans_echantillons_laboratory_type'
          )
        }))
    )
    .execute();
};

export const laboratoryAgreementRepository = {
  findMany,
  upsert
};
