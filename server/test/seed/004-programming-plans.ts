import { ProgrammingPlanDomainFixtures } from 'maestro-shared/test/programmingPlanFixtures';
import { kysely } from '../../repositories/kysely';
import programmingPlanRepository, {
  type ProgrammingPlanDBChecked
} from '../../repositories/programmingPlanRepository';
import {
  DAOAInProgressProgrammingPlanFixtureDB,
  DAOAValidatedProgrammingPlanFixtureDB,
  PPVClosedProgrammingPlanFixtureDB,
  PPVInProgressProgrammingPlanFixtureDB,
  PPVSubmittedProgrammingPlanFixtureDB,
  PPVValidatedDromProgrammingPlanFixtureDB,
  PPVValidatedProgrammingPlanFixtureDB
} from '../programmingPlanFixtures';

export const seed = async (): Promise<void> => {
  await kysely
    .insertInto('programmingPlanDomains')
    .values(ProgrammingPlanDomainFixtures)
    .onConflict((oc) =>
      oc.column('id').doUpdateSet((eb) => ({
        label: eb.ref('excluded.label'),
        year: eb.ref('excluded.year')
      }))
    )
    .execute();

  const defaultProgrammingPlans: ProgrammingPlanDBChecked[] = [
    PPVClosedProgrammingPlanFixtureDB,
    PPVValidatedProgrammingPlanFixtureDB,
    PPVValidatedDromProgrammingPlanFixtureDB,
    PPVInProgressProgrammingPlanFixtureDB,
    PPVSubmittedProgrammingPlanFixtureDB,
    DAOAValidatedProgrammingPlanFixtureDB,
    DAOAInProgressProgrammingPlanFixtureDB
  ];

  for (const programmingPlan of defaultProgrammingPlans) {
    await programmingPlanRepository.insert(programmingPlan);
  }
};
