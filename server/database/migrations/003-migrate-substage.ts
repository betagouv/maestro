import type { Kysely } from 'kysely';
import { sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`UPDATE programming_sub_plans_raw
SET stages = (
  SELECT jsonb_agg(
    jsonb_set(
      elem,
      '{subStages}',
      (
        SELECT jsonb_agg(
          CASE
            WHEN sub = '"AMONT_USINE"'::jsonb THEN '"ELEVAGE"'::jsonb
            ELSE sub
          END
        )
        FROM jsonb_array_elements(elem -> 'subStages') AS sub
      )
    )
  )
  FROM jsonb_array_elements(stages) AS elem
)
WHERE stages::text LIKE '%AMONT_USINE%';`.execute(db);

  await sql`UPDATE programming_sub_plans_raw
SET stages = (
  SELECT jsonb_agg(
    jsonb_set(
      elem,
      '{subStages}',
      (
        SELECT jsonb_agg(
          CASE
            WHEN sub = '"AMONT_FOURNISSEUR"'::jsonb THEN '"HORS_ELEVAGE"'::jsonb
            ELSE sub
          END
        )
        FROM jsonb_array_elements(elem -> 'subStages') AS sub
      )
    )
  )
  FROM jsonb_array_elements(stages) AS elem
)
WHERE stages::text LIKE '%AMONT_FOURNISSEUR%';`.execute(db);
}

export async function down(_db: Kysely<any>): Promise<void> {}
