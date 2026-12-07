import { initKnex } from '../../../repositories/db';
import { initKysely, migrateToLatest } from '../../../repositories/kysely';
import { seedMatrices } from '../../../test/seed/011-matrices';
import { seedStatic } from '../../../test/seed/012-static';
import config from '../../../utils/config';
import { departmentsSeed } from '../departments/departmentsSeed';
import { seed as companiesSeed } from './001-companies';
import { seed as laboratoriesSeed } from './002-laboratories';
import { seed as usersSeed } from './003-users';
import { seed as programmingPlansSeed } from './004-programming-plans';
import { seed as alanPrescriptionsSeed } from './005-prescriptions-alan';
import { seed as daoaPrescriptionsSeed } from './005-prescriptions-daoa';
import { seed as ppvPrescriptionsSeed } from './005-prescriptions-ppv';
import { seed as specificDataFieldsSeed } from './005-specific-data-fields';
import { seed as samplesSeed } from './006-samples';
import { seed as substanceAnalysisSeed } from './007-substance-analysis';
import { seed as laboratoryAgreementsSeed } from './008-laboratory-agreements';
import { seed as documentsSeed } from './009-documents';
import { seed as analysisSeed } from './010-analysis';
import { seed as laboratoryAgreementChecksSeed } from './011-laboratory-agreement-checks';
import { seed as companyWorkshopsSeed } from './012-company-workshops';
import { seed as laboratoryAgreementDiffusionsSeed } from './013-laboratory-agreement-diffusions';

const run = async () => {
  initKnex();
  const kysely = initKysely(config.databaseUrl);
  await migrateToLatest(kysely);

  await companiesSeed();
  await companyWorkshopsSeed();
  await laboratoriesSeed();
  await usersSeed();
  await programmingPlansSeed();
  await ppvPrescriptionsSeed();
  await specificDataFieldsSeed();
  await daoaPrescriptionsSeed();
  await alanPrescriptionsSeed();
  await samplesSeed();
  await substanceAnalysisSeed();
  await laboratoryAgreementsSeed();
  await documentsSeed();
  await analysisSeed();
  await laboratoryAgreementChecksSeed();
  await laboratoryAgreementDiffusionsSeed();
  await seedMatrices();
  await seedStatic();

  try {
    await departmentsSeed();
  } catch (e) {
    console.warn(
      'Seed des contours départementaux ignoré (source distante injoignable)',
      e
    );
  }
};
run()
  .then(() => {
    process.exit();
  })
  .catch((e) => {
    console.error('Erreur', e);
    process.exit(1);
  });
