import { type Kysely, sql } from 'kysely';

export const up = async (db: Kysely<any>) => {
  await sql
    .raw(
      'ALTER TABLE laboratories DROP CONSTRAINT laboratories_sacha_consistency_check'
    )
    .execute(db);

  await db.schema
    .alterTable('laboratories')
    .dropColumn('sacha_gpg_email')
    .dropColumn('sacha_gpg_public_key')
    .dropColumn('sacha_sftp_login')
    .dropColumn('sacha_communication_method')
    .execute();

  await sql
    .raw(`
    ALTER TABLE laboratories
    ADD CONSTRAINT laboratories_sacha_consistency_check CHECK (
      (legacy_dai = true
        AND sacha_activated = false
        AND sacha_sigle IS NULL
        AND sacha_recipient_email IS NULL)
      OR legacy_dai = false
    )
  `)
    .execute(db);

  await sql
    .raw('ALTER TABLE analysis_dai DROP CONSTRAINT analysis_dai_state_check')
    .execute(db);
  await sql
    .raw(`
    ALTER TABLE analysis_dai
    ADD CONSTRAINT analysis_dai_state_check
    CHECK (state IN ('PENDING', 'QUEUED', 'SENT', 'ERROR'))
  `)
    .execute(db);

  await sql
    .raw(`
    CREATE TABLE sacha_outgoing_file (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      file_type text NOT NULL CHECK (file_type IN ('DA01', 'AN01')),
      file_name text NOT NULL UNIQUE,
      laboratory_id uuid NOT NULL REFERENCES laboratories (id),
      document_id uuid NOT NULL REFERENCES documents (id),
      analysis_dai_id uuid REFERENCES analysis_dai (id) ON DELETE CASCADE,
      analysis_rai_id uuid REFERENCES analysis_rai (id) ON DELETE CASCADE,
      zip_name text,
      deposited_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT current_timestamp,
      CONSTRAINT sacha_outgoing_file_link_check CHECK (
        (file_type = 'DA01' AND analysis_dai_id IS NOT NULL AND analysis_rai_id IS NULL)
        OR (file_type = 'AN01' AND analysis_rai_id IS NOT NULL AND analysis_dai_id IS NULL)
      ),
      CONSTRAINT sacha_outgoing_file_deposit_check CHECK (
        (zip_name IS NULL) = (deposited_at IS NULL)
      )
    )
  `)
    .execute(db);
  await sql
    .raw(`
    CREATE INDEX sacha_outgoing_file_undeposited_idx
    ON sacha_outgoing_file (file_type)
    WHERE deposited_at IS NULL
  `)
    .execute(db);
};

export const down = async (_db: Kysely<any>) => {};
