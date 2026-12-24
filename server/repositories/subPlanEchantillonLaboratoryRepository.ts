import { sql, type Transaction } from 'kysely';
import type { FindLaboratoryAgreementsOptions } from 'maestro-shared/schema/Laboratory/FindLaboratoryAgreementsOptions';
import type { SubPlanEchantillonId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting';
import type { ProgrammingSubPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import type { ApiSubPlanEchantillonLaboratories } from 'maestro-shared/schema/SubPlanEchantillonLaboratories/SubPlanEchantillonLaboratories';
import type { DB } from './kysely.types2';

const findMany = async (
  opts: FindLaboratoryAgreementsOptions,
  trx: Transaction<DB>
): Promise<ApiSubPlanEchantillonLaboratories[]> => {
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
      'programming_sub_plans.id as sub_plans_id',
      'sub_plans_echantillons_id',
      'programming_sub_plans.sub_plan_number',
      'sub_plans_echantillons_substance_kinds',
      'programming_sub_plans.matrices',
      'fk_sub_plans_echantillons__users_checked_by',
      'sub_plans_echantillons_laboratory_types',
      'fk_sub_plans_echantillons_laboratory__laboratory_id'
    ])
    .where('programming_sub_plans.matrices', 'is not', null)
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
  const laboratoriesBySubPlanId: Record<
    ProgrammingSubPlanId,
    ApiSubPlanEchantillonLaboratories
  > = rows.reduce(
    (acc, r) => {
      if (r.matrices === null) {
        return acc;
      }

      if (!acc[r.sub_plans_id]) {
        const newRecord: ApiSubPlanEchantillonLaboratories = {
          sub_plans_id: r.sub_plans_id,
          sub_plans_number: r.sub_plan_number ?? '',
          sub_plans_echantillons_substance_kinds:
            r.sub_plans_echantillons_substance_kinds,
          sub_plans_echantillons_id: r.sub_plans_echantillons_id,
          sub_plans_echantillons_checked_by:
            r.fk_sub_plans_echantillons__users_checked_by,
          sub_plans_matrices: r.matrices,
          laboratories: []
        };

        acc[r.sub_plans_id] = newRecord;
      }

      if (r.fk_sub_plans_echantillons_laboratory__laboratory_id) {
        acc[r.sub_plans_id].laboratories.push({
          laboratory_id: r.fk_sub_plans_echantillons_laboratory__laboratory_id,
          laboratory_types: r.sub_plans_echantillons_laboratory_types ?? []
        });
      }

      return acc;
    },
    {} as typeof laboratoriesBySubPlanId
  );

  return Object.values(laboratoriesBySubPlanId);
};

const upsert = async (
  sub_plans_echantillons_id: SubPlanEchantillonId,
  values: ApiSubPlanEchantillonLaboratories['laboratories'],
  trx: Transaction<DB>
): Promise<string[]> => {
  //si un laboratoire n'est plus associé à aucun type alors il a perdu son agrément
  const remainingLaboratories = values.filter(
    (v) => v.laboratory_types.length > 0
  );

  const previousAgreements = await trx
    .selectFrom('sub_plans_echantillons_laboratory')
    .select(['fk_sub_plans_echantillons_laboratory__laboratory_id'])
    .where(
      'fk_sub_plans_echantillons_laboratory__sub_plans_echantillons_id',
      '=',
      sub_plans_echantillons_id
    )
    .execute();

  const remainingLaboratoryIds = remainingLaboratories.map(
    (l) => l.laboratory_id
  );
  const lostAgreements: string[] = previousAgreements
    .map(
      ({ fk_sub_plans_echantillons_laboratory__laboratory_id }) =>
        fk_sub_plans_echantillons_laboratory__laboratory_id
    )
    .filter(
      (fk_sub_plans_echantillons_laboratory__laboratory_id) =>
        !remainingLaboratoryIds.includes(
          fk_sub_plans_echantillons_laboratory__laboratory_id
        )
    );

  if (lostAgreements.length > 0) {
    await trx
      .deleteFrom('sub_plans_echantillons_laboratory')
      .where(
        'fk_sub_plans_echantillons_laboratory__sub_plans_echantillons_id',
        '=',
        sub_plans_echantillons_id
      )
      .where(
        'fk_sub_plans_echantillons_laboratory__laboratory_id',
        'in',
        lostAgreements
      )
      .execute();
  }
  await trx
    .insertInto('sub_plans_echantillons_laboratory')
    .values(
      remainingLaboratories.map((v) => ({
        fk_sub_plans_echantillons_laboratory__sub_plans_echantillons_id:
          sub_plans_echantillons_id,
        fk_sub_plans_echantillons_laboratory__laboratory_id: v.laboratory_id,
        sub_plans_echantillons_laboratory_types: v.laboratory_types
      }))
    )
    .onConflict((oc) =>
      oc
        .columns([
          'fk_sub_plans_echantillons_laboratory__laboratory_id',
          'fk_sub_plans_echantillons_laboratory__sub_plans_echantillons_id'
        ])
        .doUpdateSet((eb) => ({
          sub_plans_echantillons_laboratory_types: eb.ref(
            'excluded.sub_plans_echantillons_laboratory_types'
          )
        }))
    )
    .execute();

  return lostAgreements;
};

export const subPlanEchantillonLaboratoryRepository = {
  findMany,
  upsert
};
