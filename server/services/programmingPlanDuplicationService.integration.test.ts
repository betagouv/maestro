import { RegionList, Regions } from 'maestro-shared/referential/Region';
import type { ProgrammingPlanDomainId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanDomain';
import type { ProgrammingPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanId';
import {
  defaultProgrammingPlanSample,
  type ProgrammingPlanSampleSetting
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting';
import {
  emptyProgrammingPlanSettings,
  ProgrammingPlanSettings
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSettings';
import type { ProgrammingSubPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import { genDocument } from 'maestro-shared/test/documentFixtures';
import {
  DAOAInProgressProgrammingPlanFixture,
  DAOAVolailleInProgressSubPlanFixture,
  PPVInProgressProgrammingPlanFixture,
  PPVSubmittedProgrammingPlanFixture
} from 'maestro-shared/test/programmingPlanFixtures';
import {
  AdminFixture,
  NationalCoordinatorDaoaFixture
} from 'maestro-shared/test/userFixtures';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  onTestFinished,
  test
} from 'vitest';
import { documentRepository } from '../repositories/documentRepository';
import { kysely, newKysely2 } from '../repositories/kysely';
import { programmingSubPlanRepository } from '../repositories/programmingSubPlanRepository';
import { programmingPlanDuplicationService } from './programmingPlanDuplicationService';

const sourcePlanId = DAOAInProgressProgrammingPlanFixture.id;
const sourceSubPlanId = DAOAVolailleInProgressSubPlanFixture.id;

const echantillons: ProgrammingPlanSampleSetting[] = [
  { ...defaultProgrammingPlanSample, substanceKinds: ['Mono'] }
];

const findOwnSettings = (id: ProgrammingSubPlanId) =>
  kysely
    .selectFrom('programmingSubPlans')
    .select(ProgrammingPlanSettings.keyof().options)
    .where('id', '=', id)
    .executeTakeFirstOrThrow();

const prescriptionsOf = (id: ProgrammingSubPlanId) =>
  kysely
    .selectFrom('prescriptions')
    .leftJoin(
      'localPrescriptions',
      'localPrescriptions.prescriptionId',
      'prescriptions.id'
    )
    .select([
      'prescriptions.sampleCount as prescriptionSampleCount',
      'localPrescriptions.region',
      'localPrescriptions.department',
      'localPrescriptions.companySiret',
      'localPrescriptions.sampleCount'
    ])
    .where('prescriptions.programmingSubPlanId', '=', id)
    .orderBy([
      'localPrescriptions.region',
      'localPrescriptions.department',
      'localPrescriptions.companySiret'
    ])
    .execute();

const expectEmptyPrescription = async (id: ProgrammingSubPlanId) => {
  const rows = await prescriptionsOf(id);

  expect(rows).toHaveLength(
    RegionList.length +
      RegionList.flatMap((region) => Regions[region].departments).length
  );
  for (const row of rows) {
    expect(row).toMatchObject({
      prescriptionSampleCount: 0,
      companySiret: 'None',
      sampleCount: 0
    });
  }
};

const createdSubPlanIds: ProgrammingSubPlanId[] = [];
const createdPlanIds: ProgrammingPlanId[] = [];
const createdDomainIds: ProgrammingPlanDomainId[] = [];

const duplicateSubPlan = async () => {
  const id = await programmingPlanDuplicationService.duplicateSubPlan(
    sourceSubPlanId,
    sourcePlanId
  );
  createdSubPlanIds.push(id);
  return id;
};

const duplicatePlan = async () => {
  const id = await programmingPlanDuplicationService.duplicatePlan(
    sourcePlanId,
    NationalCoordinatorDaoaFixture.id
  );
  createdPlanIds.push(id);
  return id;
};

const duplicateDomain = async () => {
  const id = await programmingPlanDuplicationService.duplicateDomain(
    DAOAInProgressProgrammingPlanFixture.domainId,
    NationalCoordinatorDaoaFixture.id
  );
  createdDomainIds.push(id);
  return id;
};

beforeEach(async () => {
  await newKysely2.transaction().execute(
    async (trx) =>
      await programmingSubPlanRepository.updateSettings(
        sourceSubPlanId,
        {
          echantillons,
          echantillonsManaged: true
        },
        trx
      )
  );
});

afterEach(async () => {
  const planIds = [
    ...createdPlanIds,
    ...(createdDomainIds.length > 0
      ? (
          await kysely
            .selectFrom('programmingPlans')
            .select('id')
            .where('domainId', 'in', createdDomainIds)
            .execute()
        ).map((_) => _.id)
      : [])
  ];

  if (planIds.length > 0) {
    await kysely
      .deleteFrom('programmingSubPlansRaw')
      .where('programmingPlanId', 'in', planIds)
      .execute();
    await kysely
      .deleteFrom('programmingPlanLocalStatus')
      .where('programmingPlanId', 'in', planIds)
      .execute();
    await kysely
      .deleteFrom('programmingPlanNationalCoordinators')
      .where('programmingPlanId', 'in', planIds)
      .execute();
    await kysely
      .deleteFrom('programmingPlans')
      .where('id', 'in', planIds)
      .execute();
  }

  if (createdSubPlanIds.length > 0) {
    await kysely
      .deleteFrom('programmingSubPlansRaw')
      .where('id', 'in', createdSubPlanIds)
      .execute();
  }

  if (createdDomainIds.length > 0) {
    await kysely
      .deleteFrom('programmingPlanDomains')
      .where('id', 'in', createdDomainIds)
      .execute();
  }

  createdSubPlanIds.length = 0;
  createdPlanIds.length = 0;
  createdDomainIds.length = 0;

  await newKysely2.transaction().execute(async (trx) => {
    await programmingSubPlanRepository.updateSettings(
      sourceSubPlanId,
      {
        echantillons: DAOAVolailleInProgressSubPlanFixture.echantillons,
        echantillonsManaged:
          DAOAVolailleInProgressSubPlanFixture.echantillonsManaged
      },
      trx
    );
  });
});

describe('duplicateSubPlan', () => {
  test('should give the copy the number following the source', async () => {
    const copiedSubPlanId = await duplicateSubPlan();

    await expect(
      programmingSubPlanRepository.findUnique(copiedSubPlanId)
    ).resolves.toMatchObject({
      subPlanNumber: 'M03',
      matrices: DAOAVolailleInProgressSubPlanFixture.matrices,
      context: DAOAVolailleInProgressSubPlanFixture.context,
      programmingPlanId: sourcePlanId
    });
  });

  test('should skip a number taken by another plan of the year', async () => {
    createdSubPlanIds.push(
      await programmingSubPlanRepository.insert({
        ...emptyProgrammingPlanSettings(false),
        programmingPlanId: PPVInProgressProgrammingPlanFixture.id,
        subPlanNumber: 'M03'
      })
    );

    const copiedSubPlanId = await duplicateSubPlan();

    await expect(
      programmingSubPlanRepository.findUnique(copiedSubPlanId)
    ).resolves.toMatchObject({ subPlanNumber: 'M04' });
  });

  test('should copy the own settings, echantillons included', async () => {
    const copiedSubPlanId = await duplicateSubPlan();

    await expect(findOwnSettings(copiedSubPlanId)).resolves.toStrictEqual(
      await findOwnSettings(sourceSubPlanId)
    );
  });

  test('should copy the matrix', async () => {
    const copiedSubPlanId = await duplicateSubPlan();

    await expect(
      programmingSubPlanRepository.findUnique(copiedSubPlanId)
    ).resolves.toMatchObject({
      matrices: DAOAVolailleInProgressSubPlanFixture.matrices
    });
  });

  test('should leave the copy in draft', async () => {
    const copiedSubPlanId = await duplicateSubPlan();

    await expect(
      programmingSubPlanRepository.findUnique(copiedSubPlanId)
    ).resolves.toMatchObject({ settingsCompleted: false });
  });

  test('should copy the sampler form fields and their options', async () => {
    const copiedSubPlanId = await duplicateSubPlan();

    const fieldsOf = (id: ProgrammingSubPlanId) =>
      kysely
        .selectFrom('programmingSubPlanFieldsRaw')
        .select(['fieldId', 'required', 'order', 'inheritance'])
        .where('programmingSubPlanId', '=', id)
        .orderBy('order')
        .execute();

    await expect(fieldsOf(copiedSubPlanId)).resolves.toStrictEqual(
      await fieldsOf(sourceSubPlanId)
    );

    const optionCountOf = async (id: ProgrammingSubPlanId) =>
      (
        await kysely
          .selectFrom('programmingSubPlanFieldOptions')
          .innerJoin(
            'programmingSubPlanFieldsRaw',
            'programmingSubPlanFieldsRaw.id',
            'programmingSubPlanFieldOptions.programmingSubPlanFieldId'
          )
          .select('specificDataFieldOptionId')
          .where('programmingSubPlanFieldsRaw.programmingSubPlanId', '=', id)
          .execute()
      ).length;

    await expect(optionCountOf(copiedSubPlanId)).resolves.toBe(
      await optionCountOf(sourceSubPlanId)
    );
  });

  test('should copy the laboratory agreements', async () => {
    const copiedSubPlanId = await duplicateSubPlan();

    const agreementsOf = (id: ProgrammingSubPlanId) =>
      kysely
        .selectFrom('laboratoryAgreements')
        .select(['laboratoryId', 'substanceKind', 'detectionAnalysis'])
        .where('programmingSubPlanId', '=', id)
        .orderBy(['laboratoryId', 'substanceKind'])
        .execute();

    await expect(agreementsOf(copiedSubPlanId)).resolves.toStrictEqual(
      await agreementsOf(sourceSubPlanId)
    );
  });

  test('should not copy the laboratory agreement checks', async () => {
    await kysely
      .insertInto('laboratoryAgreementChecks')
      .values({
        programmingSubPlanId: sourceSubPlanId,
        substanceKind: 'Mono',
        checkedBy: AdminFixture.id,
        checkedAt: new Date()
      })
      .execute();
    onTestFinished(async () => {
      await kysely
        .deleteFrom('laboratoryAgreementChecks')
        .where('programmingSubPlanId', '=', sourceSubPlanId)
        .execute();
    });

    const copiedSubPlanId = await duplicateSubPlan();

    await expect(
      kysely
        .selectFrom('laboratoryAgreementChecks')
        .select('substanceKind')
        .where('programmingSubPlanId', '=', copiedSubPlanId)
        .execute()
    ).resolves.toStrictEqual([]);
  });

  test('should give the copy its own empty prescription, leaving the source untouched', async () => {
    const sourcePrescriptions = await prescriptionsOf(sourceSubPlanId);

    const copiedSubPlanId = await duplicateSubPlan();

    await expectEmptyPrescription(copiedSubPlanId);
    await expect(prescriptionsOf(sourceSubPlanId)).resolves.toStrictEqual(
      sourcePrescriptions
    );
  });
});

describe('duplicatePlan', () => {
  test('should suffix the title and keep the domain and the campaign', async () => {
    const copiedPlanId = await duplicatePlan();

    await expect(
      kysely
        .selectFrom('programmingPlans')
        .select([
          'title',
          'domainId',
          'year',
          'settingsCompleted',
          'launchedAt'
        ])
        .where('id', '=', copiedPlanId)
        .executeTakeFirstOrThrow()
    ).resolves.toMatchObject({
      title: `${DAOAInProgressProgrammingPlanFixture.title} (copie)`,
      domainId: DAOAInProgressProgrammingPlanFixture.domainId,
      year: DAOAInProgressProgrammingPlanFixture.year,
      settingsCompleted: false,
      launchedAt: null
    });
  });

  test('should reset every local status', async () => {
    const copiedPlanId = await duplicatePlan();

    const statuses = await kysely
      .selectFrom('programmingPlanLocalStatus')
      .select(['status', 'sentAt', 'lastSentAt'])
      .where('programmingPlanId', '=', copiedPlanId)
      .execute();

    expect(statuses.length).toBeGreaterThan(0);
    for (const status of statuses) {
      expect(status).toStrictEqual({
        status: 'InProgress',
        sentAt: null,
        lastSentAt: null
      });
    }
  });

  test('should copy the national coordinators', async () => {
    const copiedPlanId = await duplicatePlan();

    const coordinatorsOf = (planId: ProgrammingPlanId) =>
      kysely
        .selectFrom('programmingPlanNationalCoordinators')
        .select('userId')
        .where('programmingPlanId', '=', planId)
        .orderBy('userId')
        .execute();

    await expect(coordinatorsOf(copiedPlanId)).resolves.toStrictEqual(
      await coordinatorsOf(sourcePlanId)
    );
  });

  test('should link the copy to the documents of its source', async () => {
    const document = genDocument({
      createdBy: NationalCoordinatorDaoaFixture.id,
      year: null,
      programmingPlanIds: [sourcePlanId]
    });
    await documentRepository.insert(document);

    const copiedPlanId = await duplicatePlan();

    await expect(
      kysely
        .selectFrom('documentProgrammingPlans')
        .select('documentId')
        .where('programmingPlanId', '=', copiedPlanId)
        .execute()
    ).resolves.toStrictEqual([{ documentId: document.id }]);

    await kysely
      .deleteFrom('documents')
      .where('id', '=', document.id)
      .execute();
  });

  test('should renumber the copied sub-plans to keep their numbers unique in the year', async () => {
    const copiedPlanId = await duplicatePlan();

    const numbersOf = async (planId: ProgrammingPlanId) =>
      (
        await kysely
          .selectFrom('programmingSubPlansRaw')
          .select('subPlanNumber')
          .where('programmingPlanId', '=', planId)
          .orderBy('subPlanNumber')
          .execute()
      ).map((_) => _.subPlanNumber);

    await expect(numbersOf(sourcePlanId)).resolves.toStrictEqual([
      'M01',
      'M02'
    ]);
    await expect(numbersOf(copiedPlanId)).resolves.toStrictEqual([
      'M03',
      'M04'
    ]);
  });

  test('should give each copied sub-plan an empty prescription', async () => {
    const copiedPlanId = await duplicatePlan();

    const copiedSubPlans = await kysely
      .selectFrom('programmingSubPlansRaw')
      .select('id')
      .where('programmingPlanId', '=', copiedPlanId)
      .execute();

    expect(copiedSubPlans.length).toBeGreaterThan(0);
    for (const { id } of copiedSubPlans) {
      await expectEmptyPrescription(id);
    }
  });
});

describe('duplicateDomain', () => {
  test('should suffix the domain label and keep the campaign', async () => {
    const copiedDomainId = await duplicateDomain();

    const source = await kysely
      .selectFrom('programmingPlanDomains')
      .selectAll()
      .where('id', '=', DAOAInProgressProgrammingPlanFixture.domainId)
      .executeTakeFirstOrThrow();

    await expect(
      kysely
        .selectFrom('programmingPlanDomains')
        .select(['label', 'year'])
        .where('id', '=', copiedDomainId)
        .executeTakeFirstOrThrow()
    ).resolves.toStrictEqual({
      label: `${source.label} (copie)`,
      year: source.year
    });
  });

  test('should renumber the copied sub-plans to keep their numbers unique in the year', async () => {
    const copiedDomainId = await duplicateDomain();

    const copiedNumbers = (
      await kysely
        .selectFrom('programmingSubPlansRaw')
        .innerJoin(
          'programmingPlans',
          'programmingPlans.id',
          'programmingSubPlansRaw.programmingPlanId'
        )
        .select('programmingSubPlansRaw.subPlanNumber')
        .where('programmingPlans.domainId', '=', copiedDomainId)
        .orderBy('programmingSubPlansRaw.subPlanNumber')
        .execute()
    ).map((_) => _.subPlanNumber);

    expect(copiedNumbers).toStrictEqual(['M03', 'M04', 'PPV02']);

    const numbers = await programmingSubPlanRepository.findYearSubPlanNumbers(
      DAOAInProgressProgrammingPlanFixture.year
    );
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  test('should copy its plans without suffixing their titles', async () => {
    const copiedDomainId = await duplicateDomain();

    const titlesOf = async (domainId: ProgrammingPlanDomainId) =>
      (
        await kysely
          .selectFrom('programmingPlans')
          .select('title')
          .where('domainId', '=', domainId)
          .orderBy('title')
          .execute()
      ).map((_) => _.title);

    await expect(titlesOf(copiedDomainId)).resolves.toStrictEqual(
      await titlesOf(DAOAInProgressProgrammingPlanFixture.domainId)
    );
  });
});

describe('duplicateCampaign', () => {
  const sourceYear = PPVSubmittedProgrammingPlanFixture.year;
  const document = genDocument({
    createdBy: NationalCoordinatorDaoaFixture.id,
    year: null,
    programmingPlanIds: [PPVSubmittedProgrammingPlanFixture.id]
  });

  const duplicateCampaign = async () => {
    await programmingPlanDuplicationService.duplicateCampaign(
      sourceYear,
      NationalCoordinatorDaoaFixture.id
    );
    const copiedDomains = await kysely
      .selectFrom('programmingPlanDomains')
      .selectAll()
      .where('year', '=', sourceYear + 1)
      .execute();
    createdDomainIds.push(...copiedDomains.map((_) => _.id));
    return copiedDomains;
  };

  const plansOfYear = (year: number) =>
    kysely
      .selectFrom('programmingPlans')
      .innerJoin(
        'programmingPlanDomains',
        'programmingPlanDomains.id',
        'programmingPlans.domainId'
      )
      .select([
        'programmingPlans.id',
        'programmingPlans.title',
        'programmingPlans.year',
        'programmingPlans.settingsCompleted',
        'programmingPlans.closedAt',
        'programmingPlanDomains.label'
      ])
      .where('programmingPlanDomains.year', '=', year)
      .orderBy('programmingPlans.title')
      .execute();

  const subPlanNumbersOfYear = async (year: number) =>
    (
      await kysely
        .selectFrom('programmingSubPlansRaw')
        .innerJoin(
          'programmingPlans',
          'programmingPlans.id',
          'programmingSubPlansRaw.programmingPlanId'
        )
        .select('programmingSubPlansRaw.subPlanNumber')
        .where('programmingPlans.year', '=', year)
        .orderBy('programmingSubPlansRaw.subPlanNumber')
        .execute()
    ).map((_) => _.subPlanNumber);

  beforeEach(async () => {
    await documentRepository.insert(document);
    await kysely
      .updateTable('programmingPlans')
      .set({
        closedAt: new Date(),
        closedBy: NationalCoordinatorDaoaFixture.id
      })
      .where('id', '=', PPVSubmittedProgrammingPlanFixture.id)
      .execute();
  });

  afterEach(async () => {
    await kysely
      .deleteFrom('documents')
      .where('id', '=', document.id)
      .execute();
    await kysely
      .updateTable('programmingPlans')
      .set({ closedAt: null, closedBy: null })
      .where('id', '=', PPVSubmittedProgrammingPlanFixture.id)
      .execute();
  });

  test('should copy the domains of the year into the next one, labels unchanged', async () => {
    const copiedDomains = await duplicateCampaign();

    const sourceDomains = await kysely
      .selectFrom('programmingPlanDomains')
      .select('label')
      .where('year', '=', sourceYear)
      .execute();

    expect(copiedDomains.map((_) => _.label)).toStrictEqual(
      sourceDomains.map((_) => _.label)
    );
  });

  test('should copy the plans into the next year, titles unchanged and settings, launch and closure reset', async () => {
    await duplicateCampaign();

    const sourcePlans = await plansOfYear(sourceYear);
    const copiedPlans = await plansOfYear(sourceYear + 1);

    expect(copiedPlans.map((_) => [_.label, _.title])).toStrictEqual(
      sourcePlans.map((_) => [_.label, _.title])
    );
    for (const plan of copiedPlans) {
      expect(plan).toMatchObject({
        year: sourceYear + 1,
        settingsCompleted: false,
        closedAt: null
      });
    }
  });

  test('should keep the sub-plan numbers and give each copy an empty prescription', async () => {
    await duplicateCampaign();

    await expect(subPlanNumbersOfYear(sourceYear + 1)).resolves.toStrictEqual(
      await subPlanNumbersOfYear(sourceYear)
    );

    const copiedSubPlans = await kysely
      .selectFrom('programmingSubPlansRaw')
      .innerJoin(
        'programmingPlans',
        'programmingPlans.id',
        'programmingSubPlansRaw.programmingPlanId'
      )
      .select('programmingSubPlansRaw.id')
      .where('programmingPlans.year', '=', sourceYear + 1)
      .execute();

    expect(copiedSubPlans.length).toBeGreaterThan(0);
    for (const { id } of copiedSubPlans) {
      const rows = await prescriptionsOf(id);
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row).toMatchObject({
          prescriptionSampleCount: 0,
          sampleCount: 0
        });
      }
    }
  });

  test('should link the copied plans to the documents of their source', async () => {
    await duplicateCampaign();

    const [copiedPlan] = (await plansOfYear(sourceYear + 1)).filter(
      (plan) => plan.title === PPVSubmittedProgrammingPlanFixture.title
    );

    await expect(
      kysely
        .selectFrom('documentProgrammingPlans')
        .select('programmingPlanId')
        .where('documentId', '=', document.id)
        .orderBy('programmingPlanId')
        .execute()
    ).resolves.toStrictEqual(
      [PPVSubmittedProgrammingPlanFixture.id, copiedPlan.id]
        .sort()
        .map((programmingPlanId) => ({ programmingPlanId }))
    );
  });
});
