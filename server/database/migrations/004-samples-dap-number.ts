import { type Kysely, sql } from 'kysely';
import { Regions } from 'maestro-shared/referential/Region.ts';

export const up = async (db: Kysely<any>) => {
  await sql
    .raw(
      `ALTER TABLE samples ADD COLUMN dap_number varchar, ADD CONSTRAINT unique_dap_number UNIQUE(dap_number)`
    )
    .execute(db);
  await sql
    .raw(
      `UPDATE samples
     set dap_number = concat('9600', substring(reference FROM 5 FOR 2), lpad(substring(reference FROM 8), 6, '0'))
     where sent_at > TIMESTAMP '2026-10-27 10:06:00.000 +0100'
       and sent_at is not null`
    )
    .execute(db);

  const samples = await sql<{ reference: string }>`SELECT reference FROM samples
     WHERE sent_at <= TIMESTAMP '2026-10-27 10:06:00.000 +0100'
    AND sent_at >= TIMESTAMP '2026-01-01 00:00:00.000 +0000'
    AND sent_at is not  null`.execute(db);

  for (const sample of samples.rows) {
    const [regionShortName, _year, index] = sample.reference.split('-');
    const regionId = Object.entries(Regions).find(([_id, { shortName }]) => {
      return shortName === regionShortName;
    })?.[0];
    await sql
      .raw(
        `UPDATE samples set dap_number = 2026${regionId}${index.padStart(6, '0')} where reference = '${sample.reference}'`
      )
      .execute(db);
  }

  const samplesWithoutDap: { reference: string }[] = await db
    .selectFrom('samples')
    .select('reference')
    .where('dap_number', 'is', null)
    .execute();
  for (let index = 0; index < samplesWithoutDap.length; index++) {
    const sample = samplesWithoutDap[index];

    await sql
      .raw(
        `UPDATE samples
     set dap_number = concat('960025', lpad(${index}::varchar, 6, '0'))
     where reference = '${sample.reference}'`
      )
      .execute(db);
  }

  await sql
    .raw('ALTER TABLE samples ALTER COLUMN dap_number SET NOT NULL')
    .execute(db);
};

export const down = async (_db: Kysely<any>) => {};
