import { type Insertable, sql, type Transaction } from 'kysely';
import type { FindLaboratoryAgreementsOptions } from 'maestro-shared/schema/Laboratory/FindLaboratoryAgreementsOptions';
import type {
  LaboratoryAgreement,
  LaboratoryAgreementUpdate
} from 'maestro-shared/schema/Laboratory/LaboratoryAgreement';
import type { SubPlanEchantillonId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting';
import { knexInstance as db } from './db';
import { kysely } from './kysely';
import type { DB, SubPlansEchantillonsLaboratory } from './kysely.types2';

const findMany = async (
  opts: FindLaboratoryAgreementsOptions,
  trx: Transaction<DB>
): Promise<LaboratoryAgreement[]> => {
  let query = trx
    .selectFrom('sub_plans_echantillons')
    .leftJoin(
      'sub_plans_echantillons_laboratory',
      'sub_plans_echantillons_laboratory.fk_sub_plans_echantillons_laboratory__sub_plans_echantillons_id',
      'sub_plans_echantillons.fk_sub_plans_echantillons__sub_plans_id'
    )
    .innerJoin(
      'laboratories',
      'laboratories.id',
      'sub_plans_echantillons_laboratory.fk_sub_plans_echantillons_laboratory__laboratory_id'
    )
    .innerJoin(
      'programming_sub_plans',
      'programming_sub_plans.id',
      'sub_plans_echantillons.fk_sub_plans_echantillons__sub_plans_id'
    )
    .select([
      'programming_sub_plans.id',
      'programming_sub_plans.sub_plan_number',
      'sub_plans_echantillons_substance_kinds',
      'programming_sub_plans.matrices',
      'sub_plans_echantillons_laboratory_type',
      'fk_sub_plans_echantillons_laboratory__laboratory_id'
    ])
    //FIXME j'ai des gros doutes sur cet orderby
    .orderBy('laboratories.name', 'asc');

  // FIXME ajouter des tests
  if (opts?.year) {
    query = query
      .innerJoin(
        'programming_plans_raw',
        'programming_plans_raw.id',
        'programming_sub_plans.id'
      )
      .where('programming_plans_raw.year', '=', opts.year);
  }

  if (opts?.programmingSubPlanIds?.length) {
    query = query.where(
      'fk_sub_plans_echantillons__sub_plans_id',
      'in',
      opts.programmingSubPlanIds
    );
  }

  if (opts?.substanceKinds?.length) {
    query = query.where(
      'sub_plans_echantillons_substance_kinds',
      '<@',
      opts.substanceKinds
    );
  }

  if (opts?.laboratoryIds?.length) {
    query = query.where(
      'fk_sub_plans_echantillons_laboratory__laboratory_id',
      'in',
      opts.laboratoryIds
    );
  }

  const matrixKinds = opts?.matrixKinds;
  if (matrixKinds?.length) {
    query = query.where(
      (eb) => sql<boolean>`exists (
        select 1 from jsonb_array_elements(${eb.ref('programming_sub_plans.matrices')}->'items') item
        where item->>'matrixKind' in (${sql.join(matrixKinds)})
      )`
    );
  }

  if (opts?.withoutLab) {
    query = query.where(
      'fk_sub_plans_echantillons_laboratory__laboratory_id',
      'is',
      null
    );
  }

  const rows = await query.execute();
  return rows;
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
