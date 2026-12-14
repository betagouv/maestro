import { groupBy } from 'lodash-es';
import type { SachaContextSigle } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import type { SachaContext } from 'maestro-shared/schema/SachaContext/SachaContext';
import { toKysely2 } from '../utils/kysely.utils';
import { kysely } from './kysely';
import type { NewKyselyMaestro } from './kysely.types2';

const findUsable = async (
  sigle?: SachaContextSigle
): Promise<SachaContext[]> => {
  const contexts = await kysely
    .selectFrom('sachaContexts')
    .select(['sigle', 'libelle'])
    .where('deprecated', '=', false)
    .$if(sigle !== undefined, (qb) =>
      qb.where('sigle', '=', sigle as SachaContextSigle)
    )
    .orderBy('sigle')
    .execute();

  if (contexts.length === 0) {
    return [];
  }

  const commemoratifs = await kysely
    .selectFrom('sachaContextCommemoratifs as scc')
    .innerJoin('sachaCommemoratifs as sc', 'sc.sigle', 'scc.commemoratifSigle')
    .select(['scc.contextSigle', 'scc.commemoratifSigle', 'scc.level'])
    .where('scc.deprecated', '=', false)
    .where('sc.deprecated', '=', false)
    .$if(sigle !== undefined, (qb) =>
      qb.where('scc.contextSigle', '=', sigle as SachaContextSigle)
    )
    .orderBy('scc.commemoratifSigle')
    .execute();
  const commemoratifsByContext = groupBy(commemoratifs, 'contextSigle');

  return contexts.map(({ sigle, libelle }) => ({
    sigle,
    libelle,
    commemoratifs: (commemoratifsByContext[sigle] ?? []).map(
      ({ commemoratifSigle, level }) => ({ sigle: commemoratifSigle, level })
    )
  }));
};

const findUsableBySigle = async (
  sigle: SachaContextSigle
): Promise<SachaContext | undefined> => (await findUsable(sigle))[0];

const synchronize = async (
  contexts: SachaContext[],
  trx: NewKyselyMaestro
): Promise<void> => {
  const sigles = contexts.map(({ sigle }) => sigle);

  await trx
    .insertInto('sacha_contexts')
    .values(
      contexts.map(({ sigle, libelle }) => ({
        sigle,
        libelle,
        deprecated: false
      }))
    )
    .onConflict((oc) =>
      oc.column('sigle').doUpdateSet((eb) => ({
        libelle: eb.ref('excluded.libelle'),
        deprecated: false
      }))
    )
    .execute();

  await trx
    .updateTable('sacha_contexts')
    .set({ deprecated: true })
    .where('sigle', 'not in', sigles)
    .execute();

  const lines = contexts.flatMap(({ sigle, commemoratifs }) =>
    commemoratifs.map((commemoratif) => ({
      contextSigle: sigle,
      commemoratifSigle: commemoratif.sigle,
      level: commemoratif.level,
      deprecated: false
    }))
  );

  if (lines.length > 0) {
    await trx
      .insertInto('sacha_context_commemoratifs')
      .values(lines.map((line) => toKysely2(line)))
      .onConflict((oc) =>
        oc
          .columns(['context_sigle', 'commemoratif_sigle'])
          .doUpdateSet((eb) => ({
            level: eb.ref('excluded.level'),
            deprecated: false
          }))
      )
      .execute();
  }

  await trx
    .updateTable('sacha_context_commemoratifs')
    .set({ deprecated: true })
    .where('context_sigle', 'in', sigles)
    .$if(lines.length > 0, (qb) =>
      qb.where((eb) =>
        eb(
          eb.refTuple('context_sigle', 'commemoratif_sigle'),
          'not in',
          lines.map(({ contextSigle, commemoratifSigle }) =>
            eb.tuple(contextSigle, commemoratifSigle)
          )
        )
      )
    )
    .execute();
};

export const sachaContextRepository = {
  findUsable,
  findUsableBySigle,
  synchronize
};
