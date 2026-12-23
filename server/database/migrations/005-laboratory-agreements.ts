import type { Kysely } from 'kysely';
import { sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`CREATE TYPE sub_plans_echantillons_laboratory_type as ENUM('REFERENCE', 'CONFIRMATION', 'DETECTION')`.execute(
    db
  );
  await sql`
    CREATE TABLE sub_plans_echantillons_laboratory(
      fk_sub_plans_echantillons_laboratory__laboratory_id uuid NOT NULL REFERENCES laboratories(id) ON DELETE CASCADE,
      fk_sub_plans_echantillons_laboratory__sub_plans_echantillons_id uuid NOT NULL REFERENCES sub_plans_echantillons(sub_plans_echantillons_id) ON DELETE CASCADE,
      sub_plans_echantillons_laboratory_types sub_plans_echantillons_laboratory_type[] NOT NULL DEFAULT '{}'::sub_plans_echantillons_laboratory_type[],
      PRIMARY KEY (fk_sub_plans_echantillons_laboratory__laboratory_id, fk_sub_plans_echantillons_laboratory__sub_plans_echantillons_id)
    )
`.execute(db);

  await sql`ALTER TABLE sub_plans_echantillons RENAME TO sub_plans_echantillons_raw`.execute(
    db
  );
  await sql`ALTER TABLE sub_plans_echantillons_raw
  ADD COLUMN fk_sub_plans_echantillons__plans_echantillons_id uuid REFERENCES plans_echantillons(plans_echantillons_id),
  ADD COLUMN fk_sub_plans_echantillons__users_checked_by uuid REFERENCES users(id),
  ADD COLUMN sub_plans_echantillons_checked_at TIMESTAMP
  `.execute(db);

  await sql`ALTER TABLE sub_plans_echantillons_raw 
  RENAME COLUMN fk_sub_plans_echantillons_id_sub_plans_id TO fk_sub_plans_echantillons__sub_plans_id
  `.execute(db);
  await sql`ALTER TABLE sub_plans_echantillons_raw 
  ALTER COLUMN sub_plans_echantillons_substance_kinds DROP NOT NULL,
  ALTER COLUMN sub_plans_echantillons_copy2_required DROP NOT NULL,
  ALTER COLUMN sub_plans_echantillons_copy2_required DROP DEFAULT,
  ALTER COLUMN sub_plans_echantillons_copy2_recipient_kinds DROP NOT NULL,
  ALTER COLUMN sub_plans_echantillons_copy3_required DROP NOT NULL,
  ALTER COLUMN sub_plans_echantillons_copy3_required DROP DEFAULT,
  ALTER COLUMN sub_plans_echantillons_copy3_recipient_kinds DROP NOT NULL
`.execute(db);

  await sql`ALTER TABLE sub_plans_echantillons_raw
ADD CONSTRAINT check_consistency_between_plans_and_subplan
CHECK (
(
  (sub_plans_echantillons_substance_kinds IS NOT NULL) AND
  (sub_plans_echantillons_copy2_required IS NOT NULL) AND
  (sub_plans_echantillons_copy2_recipient_kinds IS NOT NULL) AND
  (sub_plans_echantillons_copy3_required IS NOT NULL) AND
  (sub_plans_echantillons_copy3_recipient_kinds IS NOT NULL) AND
  (fk_sub_plans_echantillons__plans_echantillons_id IS NULL)
)
OR
(
  (sub_plans_echantillons_substance_kinds IS NULL) AND
  (sub_plans_echantillons_copy2_required IS NULL) AND
  (sub_plans_echantillons_copy2_recipient_kinds IS NULL) AND
  (sub_plans_echantillons_copy3_required IS NULL) AND
  (sub_plans_echantillons_copy3_recipient_kinds IS NULL) AND
  (fk_sub_plans_echantillons__plans_echantillons_id IS NOT NULL)
)
);`.execute(db);

  await sql`ALTER TABLE plans_echantillons 
  RENAME COLUMN fk_plans_echantillons_id_plans_id TO fk_plans_echantillons__plans_id
  `.execute(db);

  await sql`
CREATE OR REPLACE VIEW public.sub_plans_echantillons AS
 SELECT 
    spe.sub_plans_echantillons_id,
    spe.fk_sub_plans_echantillons__sub_plans_id,
    spe.fk_sub_plans_echantillons__users_checked_by,
    spe.sub_plans_echantillons_checked_at,
    CASE
        WHEN spe.fk_sub_plans_echantillons__plans_echantillons_id is NULL THEN spe.sub_plans_echantillons_substance_kinds
        ELSE pe.plans_echantillons_substance_kinds
    END AS sub_plans_echantillons_substance_kinds,
    CASE
        WHEN spe.fk_sub_plans_echantillons__plans_echantillons_id is NULL THEN spe.sub_plans_echantillons_copy2_required
        ELSE pe.plans_echantillons_copy2_required
    END AS sub_plans_echantillons_copy2_required,
    CASE
        WHEN spe.fk_sub_plans_echantillons__plans_echantillons_id is NULL THEN spe.sub_plans_echantillons_copy2_recipient_kinds
        ELSE pe.plans_echantillons_copy2_recipient_kinds
    END AS sub_plans_echantillons_copy2_recipient_kinds,
    CASE
        WHEN spe.fk_sub_plans_echantillons__plans_echantillons_id is NULL THEN spe.sub_plans_echantillons_copy3_required
        ELSE pe.plans_echantillons_copy3_required
    END AS sub_plans_echantillons_copy3_required,
    CASE
        WHEN spe.fk_sub_plans_echantillons__plans_echantillons_id is NULL THEN spe.sub_plans_echantillons_copy3_recipient_kinds
        ELSE pe.plans_echantillons_copy3_recipient_kinds
    END AS sub_plans_echantillons_copy3_recipient_kinds
   FROM (public.sub_plans_echantillons_raw spe
     LEFT JOIN public.plans_echantillons pe ON ((pe.plans_echantillons_id = spe.fk_sub_plans_echantillons__plans_echantillons_id)));
`.execute(db);

  const plansEchantillonsManaged: {
    plans_echantillons_id: string;
    programming_plans_id: string;
  }[] = await db
    .selectFrom('plans_echantillons')
    .innerJoin(
      'programming_plans_raw',
      'programming_plans_raw.id',
      'fk_plans_echantillons__plans_id'
    )
    .select([
      'plans_echantillons_id',
      'programming_plans_raw.id as programming_plans_id'
    ])
    .where('programming_plans_raw.echantillons_managed', '=', true)
    .execute();

  for (const planEchantillonManaged of plansEchantillonsManaged) {
    const subPlansNonManaged: { id: string }[] = await db
      .selectFrom('programming_sub_plans_raw')
      .select('id')
      .where('echantillons_managed', 'is', false)
      .execute();
    await db
      .insertInto('sub_plans_echantillons_raw')
      .values(
        subPlansNonManaged.map((s) => ({
          fk_sub_plans_echantillons__sub_plans_id: s.id,
          fk_sub_plans_echantillons__plans_echantillons_id:
            planEchantillonManaged.plans_echantillons_id
        }))
      )
      .execute();
  }

  const laboratoryAgreements: {
    laboratory_id: string;
    substance_kind: string;
    reference_laboratory: boolean;
    detection_analysis: boolean;
    confirmation_analysis: boolean;
    programming_sub_plan_id: string;
  }[] = await db
    .selectFrom('laboratory_agreements')
    .select([
      'laboratory_id',
      'substance_kind',
      'reference_laboratory',
      'detection_analysis',
      'confirmation_analysis',
      'programming_sub_plan_id'
    ])
    .execute();

  const sub_plans_echantillons: {
    sub_plans_echantillons_id: string;
    fk_sub_plans_echantillons__sub_plans_id: string;
    sub_plans_echantillons_substance_kinds: string[];
  }[] = await db
    .selectFrom('sub_plans_echantillons')
    .select([
      'sub_plans_echantillons_id',
      'fk_sub_plans_echantillons__sub_plans_id',
      'sub_plans_echantillons_substance_kinds'
    ])
    .execute();

  const laboratory_agreement_checks: {
    substance_kind: string;
    checked_at: string;
    checked_by: string;
    programming_sub_plan_id: string;
  }[] = await db
    .selectFrom('laboratory_agreement_checks')
    .select([
      'substance_kind',
      'checked_at',
      'checked_by',
      'programming_sub_plan_id'
    ])
    .execute();

  for (const sub_plans_echantillon of sub_plans_echantillons) {
    const agreements = laboratoryAgreements.filter(
      ({ programming_sub_plan_id, substance_kind }) =>
        programming_sub_plan_id ===
          sub_plans_echantillon.fk_sub_plans_echantillons__sub_plans_id &&
        sub_plans_echantillon.sub_plans_echantillons_substance_kinds.includes(
          substance_kind
        )
    );

    const agreementsByLaboratoryId = agreements.reduce(
      (acc, agreement) => {
        // biome-ignore lint/suspicious/noAssignInExpressions: nullish coalesce and assign
        (acc[agreement.laboratory_id] ??= []).push(agreement);

        return acc;
      },
      {} as { [key: string]: typeof laboratoryAgreements }
    );

    for (const agreementsByLabo of Object.values(agreementsByLaboratoryId)) {
      const laboratoryTypes: ('REFERENCE' | 'CONFIRMATION' | 'DETECTION')[] =
        [];
      if (agreementsByLabo[0].reference_laboratory) {
        laboratoryTypes.push('REFERENCE');
      }
      if (agreementsByLabo[0].detection_analysis) {
        laboratoryTypes.push('DETECTION');
      }
      if (agreementsByLabo[0].confirmation_analysis) {
        laboratoryTypes.push('CONFIRMATION');
      }
      await db
        .insertInto('sub_plans_echantillons_laboratory')
        .values({
          fk_sub_plans_echantillons_laboratory__laboratory_id:
            agreementsByLabo[0].laboratory_id,
          fk_sub_plans_echantillons_laboratory__sub_plans_echantillons_id:
            sub_plans_echantillon.sub_plans_echantillons_id,
          sub_plans_echantillons_laboratory_types: laboratoryTypes
        })
        .execute();
    }
    const check = laboratory_agreement_checks.find(
      ({ programming_sub_plan_id, substance_kind }) =>
        programming_sub_plan_id ===
          sub_plans_echantillon.fk_sub_plans_echantillons__sub_plans_id &&
        sub_plans_echantillon.sub_plans_echantillons_substance_kinds.includes(
          substance_kind
        )
    );

    if (check) {
      await db
        .updateTable('sub_plans_echantillons_raw')
        .set({
          fk_sub_plans_echantillons__users_checked_by: check.checked_by,
          sub_plans_echantillons_checked_at: check.checked_at
        })
        .where(
          'sub_plans_echantillons_id',
          '=',
          sub_plans_echantillon.sub_plans_echantillons_id
        )
        .execute();
    }
  }
  await sql`DROP TABLE laboratory_agreements`.execute(db);
  await sql`DROP TABLE laboratory_agreement_checks`.execute(db);
}
