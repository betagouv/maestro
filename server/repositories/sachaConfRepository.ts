import type { Selectable, Updateable } from 'kysely';
import { newKysely2 } from './kysely';
import type { SachaConf } from './kysely.types2';

const get = async (
  trx = newKysely2
): Promise<Omit<Selectable<SachaConf>, 'singleton'>> => {
  return await trx
    .selectFrom('sacha_conf')
    .select([
      'version_reference_standardisees',
      'version_reference_prescripteur'
    ])
    .executeTakeFirstOrThrow();
};

const update = async (
  newConf: Updateable<SachaConf>,
  trx = newKysely2
): Promise<void> => {
  await trx.updateTable('sacha_conf').set(newConf).execute();
};

export const sachaConfRepository = { get, update };
