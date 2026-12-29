import type {
  CommemoratifSigle,
  SachaCommemoratif,
  SachaCommemoratifRecord
} from 'maestro-shared/schema/SachaCommemoratif/SachaCommemoratif';
import { toKysely2 } from '../utils/kysely.utils';
import { kysely, newKysely2 } from './kysely';
import type { NewKyselyMaestro } from './kysely.helpers';

type ImportedCommemoratif = Omit<SachaCommemoratif, 'values'> & {
  values: SachaCommemoratif['values'][number][];
};

const findAll = async (): Promise<SachaCommemoratifRecord> => {
  const commemoratifs = await kysely
    .selectFrom('sachaCommemoratifs')
    .select(['sigle', 'libelle', 'typeDonnee', 'unite'])
    .where('deprecated', '=', false)
    .execute();

  const values = await kysely
    .selectFrom('sachaCommemoratifValues')
    .select(['sigle', 'commemoratifSigle', 'libelle'])
    .where('deprecated', '=', false)
    .execute();

  return Object.fromEntries(
    commemoratifs.map((c) => [
      c.sigle,
      {
        ...c,
        values: Object.fromEntries(
          values
            .filter((v) => v.commemoratifSigle === c.sigle)
            .map(({ sigle, libelle }) => [sigle, { sigle, libelle }])
        )
      }
    ])
  );
};

const findAllSigles = async (
  trx: NewKyselyMaestro = newKysely2
): Promise<CommemoratifSigle[]> =>
  (await trx.selectFrom('sacha_commemoratifs').select('sigle').execute()).map(
    ({ sigle }) => sigle
  );

const upsertAll = async (
  commemoratifs: ImportedCommemoratif[],
  trx: NewKyselyMaestro = newKysely2
): Promise<void> => {
  const execute = async (db: NewKyselyMaestro) => {
    for (const commemoratif of commemoratifs) {
      const { values, ...commemoratifData } = commemoratif;

      await db
        .insertInto('sacha_commemoratifs')
        .values(toKysely2({ ...commemoratifData, deprecated: false }))
        .onConflict((oc) =>
          oc.column('sigle').doUpdateSet({
            libelle: commemoratifData.libelle,
            type_donnee: commemoratifData.typeDonnee,
            unite: commemoratifData.unite,
            deprecated: false
          })
        )
        .execute();

      for (const value of values) {
        await db
          .insertInto('sacha_commemoratif_values')
          .values(
            toKysely2({
              ...value,
              commemoratifSigle: commemoratif.sigle,
              deprecated: false
            })
          )
          .onConflict((oc) =>
            oc.column('sigle').doUpdateSet({
              libelle: value.libelle,
              commemoratif_sigle: commemoratif.sigle,
              deprecated: false
            })
          )
          .execute();
      }
    }
  };

  if (trx === newKysely2) {
    await trx.transaction().execute(execute);
  } else {
    await execute(trx);
  }
};

const deprecateMissing = async (
  commemoratifs: ImportedCommemoratif[],
  trx: NewKyselyMaestro = newKysely2
): Promise<void> => {
  const sigles = commemoratifs.map(({ sigle }) => sigle);

  await trx
    .updateTable('sacha_commemoratifs')
    .set({ deprecated: true })
    .where('sigle', 'not in', sigles)
    .execute();

  for (const { sigle, values } of commemoratifs) {
    await trx
      .updateTable('sacha_commemoratif_values')
      .set({ deprecated: true })
      .where('commemoratif_sigle', '=', sigle)
      .$if(values.length > 0, (qb) =>
        qb.where(
          'sigle',
          'not in',
          values.map((value) => value.sigle)
        )
      )
      .execute();
  }
};

export const sachaCommemoratifRepository = {
  findAll,
  findAllSigles,
  upsertAll,
  deprecateMissing
};
