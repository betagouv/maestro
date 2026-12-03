import { newKysely2 } from '../../repositories/kysely';

export const seedStatic = async () => {
  await newKysely2
    .insertInto('sacha_conf')
    .values([
      {
        version_reference_standardisees: 'v0',
        version_reference_prescripteur: 'v0'
      }
    ])
    .execute();
  await newKysely2
    .insertInto('notices')
    .values([{ type: 'root' }, { type: 'dashboard' }])
    .execute();
};
