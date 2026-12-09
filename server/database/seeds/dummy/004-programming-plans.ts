import { planDistributionKind } from 'maestro-shared/schema/ProgrammingPlan/DistributionKind';
import { hasSentOnward } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanDisplayStatus';
import { ProgrammingPlanDomainFixtures } from 'maestro-shared/test/programmingPlanFixtures';
import { kysely } from '../../../repositories/kysely';
import {
  formatProgrammingPlan,
  ProgrammingPlanLocalStatusOld,
  ProgrammingPlanNationalCoordinators,
  ProgrammingPlansRawOld
} from '../../../repositories/programmingPlanRepository';
import { toProgrammingPlanSettingsRow } from '../../../repositories/programmingPlanSettingsRow';
import { ProgrammingSubPlansRaw } from '../../../repositories/programmingSubPlanRepository';
import { Users } from '../../../repositories/userRepository';
import {
  ALANProgrammingPlanFixtureDB,
  DAOAInProgressProgrammingPlanFixtureDB,
  DAOAValidatedProgrammingPlanFixtureDB,
  PPVClosedProgrammingPlanFixtureDB,
  PPVInProgressProgrammingPlanFixtureDB,
  PPVValidatedProgrammingPlanFixtureDB
} from '../../../test/programmingPlanFixtures';

export const seed = async () => {
  const plans = [
    PPVClosedProgrammingPlanFixtureDB,
    PPVValidatedProgrammingPlanFixtureDB,
    PPVInProgressProgrammingPlanFixtureDB,
    DAOAValidatedProgrammingPlanFixtureDB,
    DAOAInProgressProgrammingPlanFixtureDB,
    ALANProgrammingPlanFixtureDB
  ];

  await kysely
    .insertInto('programmingPlanDomains')
    .values(
      ProgrammingPlanDomainFixtures.filter((domain) =>
        plans.some((plan) => plan.domainId === domain.id)
      )
    )
    .onConflict((oc) =>
      oc.column('id').doUpdateSet((eb) => ({
        label: eb.ref('excluded.label'),
        year: eb.ref('excluded.year')
      }))
    )
    .execute();

  const user = await Users()
    .where('email', 'coordinateur.national@maestro.beta.gouv.fr')
    .first();

  if (!user) {
    return;
  }

  await ProgrammingPlansRawOld().insert(
    plans.map((plan) => ({
      ...formatProgrammingPlan(plan),
      ...(plan.nationalStatus.status === 'InProgress'
        ? { launchedAt: null, launchedBy: null }
        : {})
    }))
  );

  await ProgrammingPlanLocalStatusOld().insert(
    plans.map((plan) => ({
      programmingPlanId: plan.id,
      region: 'None' as const,
      department: 'None' as const,
      status: plan.nationalStatus.status,
      sentAt: hasSentOnward(
        'National',
        planDistributionKind(plan),
        plan.nationalStatus.status
      )
        ? plan.createdAt
        : null,
      lastSentAt: hasSentOnward(
        'National',
        planDistributionKind(plan),
        plan.nationalStatus.status
      )
        ? plan.createdAt
        : null
    }))
  );

  await ProgrammingPlanLocalStatusOld().insert(
    plans.flatMap((plan) =>
      plan.regionalStatus.map((regionalStatus) => ({
        programmingPlanId: plan.id,
        region: regionalStatus.region,
        status: regionalStatus.status,
        sentAt: hasSentOnward(
          'Regional',
          planDistributionKind(plan),
          regionalStatus.status
        )
          ? plan.createdAt
          : null,
        lastSentAt: hasSentOnward(
          'Regional',
          planDistributionKind(plan),
          regionalStatus.status
        )
          ? plan.createdAt
          : null
      }))
    )
  );

  await ProgrammingPlanLocalStatusOld().insert(
    plans.flatMap((plan) =>
      plan.departmentalStatus?.map((departmentalStatus) => ({
        programmingPlanId: plan.id,
        region: departmentalStatus.region,
        department: departmentalStatus.department,
        status: departmentalStatus.status,
        sentAt: hasSentOnward(
          'Departmental',
          planDistributionKind(plan),
          departmentalStatus.status
        )
          ? plan.createdAt
          : null,
        lastSentAt: hasSentOnward(
          'Departmental',
          planDistributionKind(plan),
          departmentalStatus.status
        )
          ? plan.createdAt
          : null
      }))
    )
  );

  await ProgrammingPlanNationalCoordinators().insert(
    plans.flatMap((plan) =>
      plan.nationalCoordinators.map(({ id }) => ({
        programmingPlanId: plan.id,
        userId: id
      }))
    )
  );

  await ProgrammingSubPlansRaw().insert(
    plans.flatMap((plan) =>
      plan.subPlans.map((subPlan) => ({
        ...toProgrammingPlanSettingsRow(subPlan),
        programmingPlanId: plan.id
      }))
    )
  );
};
