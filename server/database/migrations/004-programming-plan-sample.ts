import type { Kysely } from 'kysely';
import { sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`CREATE TABLE sub_plans_echantillons(
    sub_plans_echantillons_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
fk_sub_plans_echantillons_id_sub_plans_id uuid NOT NULL, 
sub_plans_echantillons_substance_kinds text[] NOT NULL,
sub_plans_echantillons_copy2_required boolean NOT NULL DEFAULT false,
sub_plans_echantillons_copy2_recipient_kinds text[] NOT NULL ,
sub_plans_echantillons_copy3_required boolean NOT NULL DEFAULT false,
sub_plans_echantillons_copy3_recipient_kinds text[] NOT NULL)
  `.execute(db);

  await sql`
    ALTER TABLE ONLY public.sub_plans_echantillons ADD CONSTRAINT sub_plans_echantillons_pkey PRIMARY KEY (sub_plans_echantillons_id);
  `.execute(db);

  await sql`ALTER TABLE ONLY public.sub_plans_echantillons
    ADD CONSTRAINT fk_sub_plans_echantillons_id_sub_plans_id_foreign FOREIGN KEY (fk_sub_plans_echantillons_id_sub_plans_id) REFERENCES public.programming_sub_plans_raw(id) ON UPDATE CASCADE ON DELETE CASCADE`.execute(
    db
  );

  await sql`CREATE TABLE plans_echantillons(
    plans_echantillons_id uuid default public.uuid_generate_v4() not null,
  fk_plans_echantillons_id_plans_id uuid not null, 
  plans_echantillons_substance_kinds text[] not null,
plans_echantillons_copy2_required boolean not null default false,
plans_echantillons_copy2_recipient_kinds text[] not null ,
plans_echantillons_copy3_required boolean not null default false,
plans_echantillons_copy3_recipient_kinds text[] not null)
  `.execute(db);

  await sql`
    ALTER TABLE ONLY public.plans_echantillons ADD CONSTRAINT plans_echantillons_pkey PRIMARY KEY (plans_echantillons_id);
  `.execute(db);

  await sql`alter table only public.plans_echantillons
    add constraint fk_plans_echantillons_id_plans_id_foreign FOREIGN KEY (fk_plans_echantillons_id_plans_id) REFERENCES public.programming_plans(id) ON UPDATE CASCADE ON DELETE CASCADE`.execute(
    db
  );

  const planSamples: {
    id: string;
    samples: {
      copies: { required: boolean; recipientKinds: string[] }[];
      substanceKinds: string[];
    }[];
  }[] = await db
    .selectFrom('programming_plans')
    .select(['id', 'samples'])
    .execute();
  for (const planSample of planSamples) {
    if (planSample.samples) {
      for (const sample of planSample.samples) {
        await db
          .insertInto('plans_echantillons')
          .values({
            fk_plans_echantillons_id_plans_id: planSample.id,
            plans_echantillons_substance_kinds: sample.substanceKinds,
            plans_echantillons_copy2_required: sample.copies[1].required,
            plans_echantillons_copy2_recipient_kinds:
              sample.copies[1].recipientKinds,
            plans_echantillons_copy3_required: sample.copies[2].required,
            plans_echantillons_copy3_recipient_kinds:
              sample.copies[2].recipientKinds
          })
          .execute();
      }
    }
  }
  const subplanSamples: {
    id: string;
    samples: {
      copies: { required: boolean; recipientKinds: string[] }[];
      substanceKinds: string[];
    }[];
  }[] = await db
    .selectFrom('programming_sub_plans_raw')
    .select(['id', 'samples'])
    .execute();
  for (const subplanSample of subplanSamples) {
    if (subplanSample.samples) {
      for (const sample of subplanSample.samples) {
        await db
          .insertInto('sub_plans_echantillons')
          .values({
            fk_sub_plans_echantillons_id_sub_plans_id: subplanSample.id,
            sub_plans_echantillons_substance_kinds: sample.substanceKinds,
            sub_plans_echantillons_copy2_required: sample.copies[1].required,
            sub_plans_echantillons_copy2_recipient_kinds:
              sample.copies[1].recipientKinds,
            sub_plans_echantillons_copy3_required: sample.copies[2].required,
            sub_plans_echantillons_copy3_recipient_kinds:
              sample.copies[2].recipientKinds
          })
          .execute();
      }
    }
  }
  await sql`DROP VIEW programming_sub_plans`.execute(db);
  await sql`ALTER TABLE programming_plans DROP COLUMN samples`.execute(db);
  await sql`ALTER TABLE programming_plans RENAME COLUMN samples_managed TO echantillons_managed`.execute(
    db
  );
  await sql`ALTER TABLE programming_sub_plans_raw DROP COLUMN samples`.execute(
    db
  );
  await sql`ALTER TABLE programming_sub_plans_raw RENAME COLUMN samples_managed TO echantillons_managed`.execute(
    db
  );
  await sql`ALTER TABLE programming_plans RENAME TO programming_plans_raw`.execute(
    db
  );
  await sql`
CREATE OR REPLACE VIEW public.programming_plans AS
SELECT pp.*,
(SELECT jsonb_agg(
	json_build_object(
		'substanceKinds', plans_echantillons_substance_kinds,
		'copies', json_build_array(
			json_build_object(
				'required', true, 
				'recipientKinds', json_build_array('Laboratory')
			),
			json_build_object(
				'required', plans_echantillons_copy2_required, 
				'recipientKinds', plans_echantillons_copy2_recipient_kinds
			),
			json_build_object(
				'required', plans_echantillons_copy3_required, 
				'recipientKinds', plans_echantillons_copy3_recipient_kinds
			)
		)
	)
)
FROM plans_echantillons
WHERE fk_plans_echantillons_id_plans_id = pp.id) AS echantillons
  from programming_plans_raw pp
`.execute(db);

  await sql`
CREATE OR REPLACE VIEW public.programming_sub_plans AS
 SELECT sp.id,
    sp.programming_plan_id,
    sp.sub_plan_number,
        CASE
            WHEN sp.context_managed THEN sp.context
            ELSE pp.context
        END AS context,
    sp.context_managed,
    sp.contact_list_id,
    sp.with_sacha,
    sp.sacha_context_sigle,
        CASE
            WHEN sp.substance_kinds_managed THEN sp.substance_kinds
            ELSE pp.substance_kinds
        END AS substance_kinds,
    sp.substance_kinds_managed,
        CASE
            WHEN sp.stages_managed THEN sp.stages
            ELSE pp.stages
        END AS stages,
    sp.stages_managed,
    sp.settings_completed,
        CASE
            WHEN sp.echantillons_managed THEN (SELECT jsonb_agg(
	json_build_object(
		'substanceKinds', sub_plans_echantillons_substance_kinds,
		'copies', json_build_array(
			json_build_object(
				'required', true, 
				'recipientKinds', json_build_array('Laboratory')
			),
			json_build_object(
				'required', sub_plans_echantillons_copy2_required, 
				'recipientKinds', sub_plans_echantillons_copy2_recipient_kinds
			),
			json_build_object(
				'required', sub_plans_echantillons_copy3_required, 
				'recipientKinds', sub_plans_echantillons_copy3_recipient_kinds
			)
		)
	)
)
FROM sub_plans_echantillons
WHERE fk_sub_plans_echantillons_id_sub_plans_id = sp.id)
            ELSE pp.echantillons
        END AS echantillons,
    sp.echantillons_managed,
        CASE
            WHEN sp.matrices_managed THEN sp.matrices
            ELSE pp.matrices
        END AS matrices,
    sp.matrices_managed,
        CASE
            WHEN sp.programming_instruction_managed THEN sp.programming_instruction
            ELSE pp.programming_instruction
        END AS programming_instruction,
    sp.programming_instruction_managed,
        CASE
            WHEN sp.notes_managed THEN sp.notes
            ELSE pp.notes
        END AS notes,
    sp.notes_managed,
        CASE
            WHEN sp.mono_substances_managed THEN sp.mono_substances
            ELSE pp.mono_substances
        END AS mono_substances,
    sp.mono_substances_managed,
        CASE
            WHEN sp.multi_substances_managed THEN sp.multi_substances
            ELSE pp.multi_substances
        END AS multi_substances,
    sp.multi_substances_managed,
        CASE
            WHEN sp.sample_procedure_managed THEN sp.sample_procedure
            ELSE pp.sample_procedure
        END AS sample_procedure,
    sp.sample_procedure_managed,
        CASE
            WHEN sp.delegated_managed THEN sp.delegated
            ELSE pp.delegated
        END AS delegated,
    sp.delegated_managed
   FROM (public.programming_sub_plans_raw sp
     JOIN public.programming_plans pp ON ((pp.id = sp.programming_plan_id)));
`.execute(db);
}

export async function down(_db: Kysely<any>): Promise<void> {}
