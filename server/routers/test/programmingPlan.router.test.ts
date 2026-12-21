import { constants } from 'node:http2';
import type { Department } from 'maestro-shared/referential/Department';
import {
  type Region,
  RegionList,
  Regions
} from 'maestro-shared/referential/Region';
import type { SubPlanStages } from 'maestro-shared/referential/Stage';
import type {
  Matrix,
  MatrixKind
} from 'maestro-shared/schema/Matrix/MatrixReferential';
import type { Prescription } from 'maestro-shared/schema/Prescription/Prescription';
import { planDistributionKind } from 'maestro-shared/schema/ProgrammingPlan/DistributionKind';
import {
  type ProgrammingPlanId,
  programmingPlanIdValidator
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanId';
import { defaultProgrammingPlanSample } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting';
import {
  emptyProgrammingPlanSettings,
  pickProgrammingPlanSettings
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSettings';
import type { ProgrammingPlanStatus } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanStatus';
import type { ProgrammingPlanChecked } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlans';
import type {
  ProgrammingSubPlanId,
  SachaContextSigle
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import type { SubPlanMatrices } from 'maestro-shared/schema/ProgrammingPlan/SubPlanMatrices';
import type { UserRefined } from 'maestro-shared/schema/User/User';
import { genDocument } from 'maestro-shared/test/documentFixtures';
import { LaboratoryFixture } from 'maestro-shared/test/laboratoryFixtures';
import { genPrescription } from 'maestro-shared/test/prescriptionFixtures.ts';
import {
  DAOABovinInProgressSubPlanFixture,
  DAOAInProgressProgrammingPlanFixture,
  DAOAValidatedProgrammingPlanFixture,
  DAOAVolailleInProgressSubPlanFixture,
  DAOAVolailleValidatedSubPlanFixture,
  genProgrammingSubPlan,
  NationalCoordinatorAlanId,
  PesticideResidueDomainId,
  PPVClosedProgrammingPlanFixture,
  PPVInProgressProgrammingPlanFixture,
  PPVInProgressSubPlanFixture,
  PPVSubmittedProgrammingPlanFixture,
  PPVValidatedDromProgrammingPlanFixture,
  PPVValidatedProgrammingPlanFixture,
  PPVValidatedSubPlanFixture
} from 'maestro-shared/test/programmingPlanFixtures';
import { DAOAVolailleFieldConfigs } from 'maestro-shared/test/specificDataFixtures';
import { oneOf } from 'maestro-shared/test/testFixtures';
import {
  AdminBGIRFixture,
  AdminFixture,
  DepartmentalCoordinator,
  genUser,
  NationalCoordinator,
  NationalCoordinatorDaoaFixture,
  Region1Fixture,
  RegionalCoordinator,
  RegionalDaoaCoordinator,
  RegionalDromCoordinator,
  Sampler1Fixture,
  SamplerDromFixture
} from 'maestro-shared/test/userFixtures';
import { withISOStringDates } from 'maestro-shared/utils/date';
import request from 'supertest';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test
} from 'vitest';
import {
  Documents,
  documentRepository
} from '../../repositories/documentRepository';
import { newKysely2 } from '../../repositories/kysely';
import { LocalPrescriptionChanges } from '../../repositories/localPrescriptionChangeRepository';
import { PrescriptionChanges } from '../../repositories/prescriptionChangeRepository';
import prescriptionRepository, {
  Prescriptions
} from '../../repositories/prescriptionRepository';
import programmingPlanRepository, {
  type ProgrammingPlanDBChecked,
  ProgrammingPlanLocalStatusOld,
  ProgrammingPlansRawOld
} from '../../repositories/programmingPlanRepository';
import { toProgrammingPlanSettingsRow } from '../../repositories/programmingPlanSettingsRow';
import {
  ProgrammingSubPlansRaw,
  programmingSubPlanRepository
} from '../../repositories/programmingSubPlanRepository';
import {
  UserCompanies,
  Users,
  userRepository
} from '../../repositories/userRepository';
import { createServer } from '../../server';
import prescriptionDiffusionService from '../../services/prescriptionDiffusionService';
import { programmingPlanSettingsService } from '../../services/programmingPlanSettingsService';
import {
  genDeletableProgrammingPlanDB,
  genProgrammingPlanDB
} from '../../test/programmingPlanFixtures';
import { mockSendNotification } from '../../test/setupTests';
import { TEST_LOGGED_SECRET, tokenProvider } from '../../test/testUtils';

describe('ProgrammingPlan router', () => {
  const { app } = createServer();

  const insertPrescriptionInPlan = async (
    programmingPlanId: ProgrammingPlanId,
    sampleCount = 10
  ) => {
    const subPlan = genProgrammingSubPlan({ programmingPlanId });
    const prescription = genPrescription({
      programmingSubPlanId: subPlan.id,
      sampleCount
    });
    await ProgrammingSubPlansRaw().insert(
      toProgrammingPlanSettingsRow(subPlan)
    );
    await Prescriptions().insert(prescription);
    return prescription;
  };

  const deletePrescription = async (prescription: Prescription) => {
    await Prescriptions().where({ id: prescription.id }).delete();
    await programmingSubPlanRepository.deleteOne(
      prescription.programmingSubPlanId
    );
  };

  const daoaInProgressSubPlanFixtures = [
    DAOAVolailleInProgressSubPlanFixture,
    DAOABovinInProgressSubPlanFixture
  ];

  const resetDaoaInProgressSettings = async () => {
    await programmingPlanSettingsService.savePlanSettings(
      DAOAInProgressProgrammingPlanFixture.id,
      {
        ...emptyProgrammingPlanSettings(false),
        settingsCompleted: false,
        nationalCoordinators:
          DAOAInProgressProgrammingPlanFixture.nationalCoordinators,
        technicalInstruction: null,
        fields: []
      }
    );
    await newKysely2.transaction().execute(async (trx) => {
      for (const subPlan of daoaInProgressSubPlanFixtures) {
        await programmingSubPlanRepository.updateSettings(
          subPlan.id,
          {
            ...pickProgrammingPlanSettings(subPlan),
            matrices: subPlan.matrices,
            context: subPlan.context,
            subPlanNumber: subPlan.subPlanNumber,
            sachaContextSigle: subPlan.sachaContextSigle,
            settingsCompleted: false
          },
          trx
        );
      }
    });
  };

  const programmingPlansMatch = (programmingPlans: ProgrammingPlanChecked[]) =>
    expect.arrayContaining(
      programmingPlans.map((programmingPlan) =>
        expect.objectContaining({
          ...withISOStringDates(programmingPlan),
          regionalStatus: expect.arrayContaining(
            programmingPlan.regionalStatus.map((regionalStatus) =>
              expect.objectContaining(regionalStatus)
            )
          )
        })
      )
    );

  const expectedBody = (
    body: any,
    programmingPlans: ProgrammingPlanChecked[],
    region?: Region | null
  ) => {
    for (const programmingPlan of programmingPlans) {
      const actual = body.find((_: any) => _.id === programmingPlan.id);
      expect(
        actual,
        `expected plan ${programmingPlan.id} in body`
      ).toBeDefined();

      const expectedRegionalStatus = programmingPlan.regionalStatus.filter(
        (regionalStatus) => (region ? regionalStatus.region === region : true)
      );
      expect(withISOStringDates(actual)).toMatchObject({
        ...withISOStringDates(programmingPlan),
        regionalStatus: expect.arrayContaining(
          expectedRegionalStatus.map((regionalStatus) =>
            expect.objectContaining(regionalStatus)
          )
        ),
        departmentalStatus: []
      });
    }
  };

  const notExpectedBody = (
    body: any,
    programmingPlans: ProgrammingPlanChecked[],
    region?: Region | null
  ) => {
    const regionalProgrammingPlans = programmingPlans.map(
      (programmingPlan) => ({
        ...programmingPlan,
        regionalStatus: programmingPlan.regionalStatus.filter(
          (regionalStatus) => (region ? regionalStatus.region === region : true)
        )
      })
    );
    expect(body).not.toMatchObject(
      programmingPlansMatch(regionalProgrammingPlans)
    );
  };

  describe('GET /programming-plans', () => {
    const testRoute = (params?: Record<string, string>) =>
      `/api/programming-plans?${new URLSearchParams(params).toString()}`;

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .get(testRoute())
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should find all the programmingPlans for the national coordinator', async () => {
      const res = await request(app)
        .get(testRoute())
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      expectedBody(res.body, [
        PPVValidatedProgrammingPlanFixture,
        PPVValidatedDromProgrammingPlanFixture,
        PPVSubmittedProgrammingPlanFixture,
        PPVInProgressProgrammingPlanFixture,
        PPVClosedProgrammingPlanFixture
      ]);
    });

    test('should find all the programmingPlans for the administrator', async () => {
      const res = await request(app)
        .get(testRoute())
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_OK);

      expectedBody(res.body, [
        PPVValidatedProgrammingPlanFixture,
        PPVValidatedDromProgrammingPlanFixture,
        PPVSubmittedProgrammingPlanFixture,
        PPVInProgressProgrammingPlanFixture,
        PPVClosedProgrammingPlanFixture,
        DAOAInProgressProgrammingPlanFixture,
        DAOAValidatedProgrammingPlanFixture
      ]);
    });

    test('should find regional submitted and validated programming plans for a regional coordinator', async () => {
      const res1 = await request(app)
        .get(testRoute())
        .use(tokenProvider(RegionalDromCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      expectedBody(
        res1.body,
        [
          PPVValidatedDromProgrammingPlanFixture,
          PPVSubmittedProgrammingPlanFixture
        ],
        RegionalDromCoordinator.region
      );
      notExpectedBody(
        res1.body,
        [PPVInProgressProgrammingPlanFixture],
        RegionalDromCoordinator.region
      );

      const res2 = await request(app)
        .get(testRoute())
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      expectedBody(
        res2.body,
        [
          PPVValidatedProgrammingPlanFixture,
          PPVSubmittedProgrammingPlanFixture
        ],
        RegionalCoordinator.region
      );
      notExpectedBody(
        res2.body,
        [
          PPVValidatedDromProgrammingPlanFixture,
          PPVInProgressProgrammingPlanFixture
        ],
        RegionalCoordinator.region
      );
    });

    test('should find regional validated programming plans for a sampler', async () => {
      const res1 = await request(app)
        .get(testRoute())
        .use(tokenProvider(SamplerDromFixture))
        .expect(constants.HTTP_STATUS_OK);

      expectedBody(
        res1.body,
        [PPVValidatedDromProgrammingPlanFixture],
        SamplerDromFixture.region
      );
      notExpectedBody(
        res1.body,
        [
          PPVValidatedProgrammingPlanFixture,
          PPVSubmittedProgrammingPlanFixture,
          PPVInProgressProgrammingPlanFixture
        ],
        SamplerDromFixture.region
      );

      const res2 = await request(app)
        .get(testRoute())
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);

      expectedBody(
        res2.body,
        [PPVValidatedProgrammingPlanFixture],
        Sampler1Fixture.region
      );
      notExpectedBody(
        res2.body,
        [
          PPVValidatedDromProgrammingPlanFixture,
          PPVInProgressProgrammingPlanFixture,
          PPVSubmittedProgrammingPlanFixture
        ],
        Sampler1Fixture.region
      );
    });

    test('should hide a validated plan from samplers until its campaign is launched', async () => {
      const initial = await ProgrammingPlansRawOld()
        .where({ id: PPVValidatedProgrammingPlanFixture.id })
        .first();

      try {
        await ProgrammingPlansRawOld()
          .where({ id: PPVValidatedProgrammingPlanFixture.id })
          .update({ launchedAt: null, launchedBy: null });

        const samplerRes = await request(app)
          .get(testRoute())
          .use(tokenProvider(Sampler1Fixture))
          .expect(constants.HTTP_STATUS_OK);
        notExpectedBody(
          samplerRes.body,
          [PPVValidatedProgrammingPlanFixture],
          Sampler1Fixture.region
        );

        await request(app)
          .get(
            `/api/programming-plans/${PPVValidatedProgrammingPlanFixture.id}`
          )
          .use(tokenProvider(Sampler1Fixture))
          .expect(constants.HTTP_STATUS_FORBIDDEN);

        await request(app)
          .get(
            `/api/programming-plans/${PPVValidatedProgrammingPlanFixture.id}`
          )
          .use(tokenProvider(NationalCoordinator))
          .expect(constants.HTTP_STATUS_OK);

        await request(app)
          .post('/api/programming-plans/launch-campaign')
          .send({ programmingPlanIds: [PPVValidatedProgrammingPlanFixture.id] })
          .use(tokenProvider(AdminBGIRFixture))
          .expect(constants.HTTP_STATUS_OK);

        const launched = await ProgrammingPlansRawOld()
          .where({ id: PPVValidatedProgrammingPlanFixture.id })
          .first();
        expect(launched?.launchedAt).not.toBeNull();

        const afterLaunch = await request(app)
          .get(testRoute())
          .use(tokenProvider(Sampler1Fixture))
          .expect(constants.HTTP_STATUS_OK);
        expect(
          afterLaunch.body.some(
            (_: { id: string }) =>
              _.id === PPVValidatedProgrammingPlanFixture.id
          )
        ).toBe(true);

        await request(app)
          .post('/api/programming-plans/launch-campaign')
          .send({ programmingPlanIds: [PPVValidatedProgrammingPlanFixture.id] })
          .use(tokenProvider(AdminBGIRFixture))
          .expect(constants.HTTP_STATUS_OK);

        const relaunched = await ProgrammingPlansRawOld()
          .where({ id: PPVValidatedProgrammingPlanFixture.id })
          .first();
        expect(relaunched?.launchedAt).toEqual(launched?.launchedAt);
      } finally {
        await ProgrammingPlansRawOld()
          .where({ id: PPVValidatedProgrammingPlanFixture.id })
          .update({
            launchedAt: initial?.launchedAt ?? null,
            launchedBy: initial?.launchedBy ?? null
          });
      }
    });

    test('launching a campaign notifies the coordinators and the samplers of the validated scopes', async () => {
      const initial = await ProgrammingPlansRawOld()
        .where({ id: PPVValidatedProgrammingPlanFixture.id })
        .first();

      try {
        await ProgrammingPlansRawOld()
          .where({ id: PPVValidatedProgrammingPlanFixture.id })
          .update({ launchedAt: null, launchedBy: null });
        mockSendNotification.mockClear();

        await request(app)
          .post('/api/programming-plans/launch-campaign')
          .send({ programmingPlanIds: [PPVValidatedProgrammingPlanFixture.id] })
          .use(tokenProvider(AdminBGIRFixture))
          .expect(constants.HTTP_STATUS_OK);

        const launchCalls = mockSendNotification.mock.calls.filter(
          ([notification]) =>
            notification.category === 'ProgrammingPlanCampaignLaunched'
        );
        expect(launchCalls.length).toBeGreaterThan(0);

        for (const [notification, , params, options] of launchCalls) {
          expect(notification.link).toContain(
            `${PPVValidatedProgrammingPlanFixture.year}`
          );
          expect(params.object).toContain(
            `Campagne PSPC ${PPVValidatedProgrammingPlanFixture.year}`
          );
          expect(params.content).toContain(
            PPVValidatedProgrammingPlanFixture.title
          );
          expect(options.message).toContain(
            `Lancement de la campagne ${PPVValidatedProgrammingPlanFixture.year} sur un ou plusieurs plans :`
          );
          expect(options.message).toContain(
            PPVValidatedProgrammingPlanFixture.title
          );
          expect(options.message).toContain(
            'saisir des prélèvements sur ces plans'
          );
        }

        expect(
          launchCalls.some(([notification]) =>
            notification.link.includes('tab=PlanTrackingTab')
          )
        ).toBe(true);

        mockSendNotification.mockClear();

        await request(app)
          .post('/api/programming-plans/launch-campaign')
          .send({ programmingPlanIds: [PPVValidatedProgrammingPlanFixture.id] })
          .use(tokenProvider(AdminBGIRFixture))
          .expect(constants.HTTP_STATUS_OK);

        expect(mockSendNotification).not.toHaveBeenCalled();
      } finally {
        await ProgrammingPlansRawOld()
          .where({ id: PPVValidatedProgrammingPlanFixture.id })
          .update({
            launchedAt: initial?.launchedAt ?? null,
            launchedBy: initial?.launchedBy ?? null
          });
      }
    });

    test('should refuse the campaign launch to anyone but the BGIR administrator', async () => {
      for (const user of [NationalCoordinator, AdminFixture, Sampler1Fixture]) {
        await request(app)
          .post('/api/programming-plans/launch-campaign')
          .send({ programmingPlanIds: [PPVValidatedProgrammingPlanFixture.id] })
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_FORBIDDEN);
      }
    });

    describe('for a sampler with a department working on both PPV and DAOA', () => {
      const multiPlanSampler = genUser({
        roles: ['Sampler'],
        programmingSubPlans: [
          PPVValidatedSubPlanFixture,
          DAOAVolailleValidatedSubPlanFixture
        ],
        region: Region1Fixture,
        department: Regions[Region1Fixture].departments[0]
      });

      const departmentalStatus = {
        programmingPlanId: DAOAValidatedProgrammingPlanFixture.id,
        region: Region1Fixture,
        department: multiPlanSampler.department,
        status: 'Validated' as const
      };

      beforeAll(async () => {
        const userToInsert = {
          ...multiPlanSampler,
          loggedSecrets: [TEST_LOGGED_SECRET]
        };
        await userRepository.insert(userToInsert);
        await ProgrammingPlanLocalStatusOld().insert(departmentalStatus);
      });

      afterAll(async () => {
        await ProgrammingPlanLocalStatusOld()
          .delete()
          .where(departmentalStatus);
        await UserCompanies().delete().where('userId', multiPlanSampler.id);
        await Users().delete().where('id', multiPlanSampler.id);
      });

      test('should find both the regional and the departmental validated programming plans', async () => {
        const res = await request(app)
          .get(testRoute())
          .use(tokenProvider(multiPlanSampler))
          .expect(constants.HTTP_STATUS_OK);

        expect(res.body).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: PPVValidatedProgrammingPlanFixture.id,
              regionalStatus: [
                expect.objectContaining({
                  region: Region1Fixture,
                  status: 'Validated'
                })
              ]
            }),
            expect.objectContaining({
              id: DAOAValidatedProgrammingPlanFixture.id,
              departmentalStatus: [
                expect.objectContaining({
                  region: Region1Fixture,
                  department: multiPlanSampler.department,
                  status: 'Validated'
                })
              ]
            })
          ])
        );
      });
    });

    test('should filter programming plans by status and user authorization', async () => {
      const res = await request(app)
        .get(testRoute({ status: 'SubmittedToRegion' }))
        .use(tokenProvider(RegionalDromCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      expectedBody(
        res.body,
        [PPVSubmittedProgrammingPlanFixture],
        RegionalDromCoordinator.region
      );
      notExpectedBody(
        res.body,
        [
          PPVValidatedDromProgrammingPlanFixture,
          PPVValidatedProgrammingPlanFixture,
          PPVInProgressProgrammingPlanFixture
        ],
        RegionalDromCoordinator.region
      );
    });
  });

  describe('GET /programming-plans/:programmingPlanId', () => {
    const testRoute = (programmingPlanId: string) =>
      `/api/programming-plans/${programmingPlanId}`;

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .get(testRoute('2025'))
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should get a valid programming plan id', async () => {
      await request(app)
        .get(testRoute('invalid'))
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_BAD_REQUEST);
    });

    test('should fail if the programmingPlan does not exist', async () => {
      await request(app)
        .get(testRoute(crypto.randomUUID()))
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_NOT_FOUND);
    });

    test('should fail if the user is not authorized to access the programming plan regarding the regional status', async () => {
      await request(app)
        .get(testRoute(PPVInProgressProgrammingPlanFixture.id))
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);

      await request(app)
        .get(testRoute(PPVValidatedDromProgrammingPlanFixture.id))
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);

      await request(app)
        .get(testRoute(PPVValidatedDromProgrammingPlanFixture.id))
        .use(tokenProvider(SamplerDromFixture))
        .expect(constants.HTTP_STATUS_OK);
    });

    test('should find the programmingPlan', async () => {
      const res = await request(app)
        .get(testRoute(PPVValidatedProgrammingPlanFixture.id))
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body).toMatchObject({
        ...PPVValidatedProgrammingPlanFixture,
        createdAt: PPVValidatedProgrammingPlanFixture.createdAt.toISOString(),
        launchedAt: PPVValidatedProgrammingPlanFixture.launchedAt?.toISOString()
      });
    });

    test('a pending National edit targeting one region stays invisible to everyone but National itself; the region it targets is unaffected', async () => {
      const targetRegion = RegionalCoordinator.region as Region;
      const modifiedPrescription = await insertPrescriptionInPlan(
        PPVSubmittedProgrammingPlanFixture.id
      );
      await LocalPrescriptionChanges().insert({
        prescriptionId: modifiedPrescription.id,
        region: targetRegion,
        department: 'None',
        companySiret: 'None',
        echelon: 'National',
        kind: 'sampleCount',
        sampleCount: modifiedPrescription.sampleCount + 1,
        previousSampleCount: modifiedPrescription.sampleCount,
        changedAt: new Date()
      });

      const nationalRes = await request(app)
        .get(testRoute(PPVSubmittedProgrammingPlanFixture.id))
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_OK);
      expect(nationalRes.body.nationalStatus).toMatchObject({
        hasPendingChange: true
      });

      expect(
        nationalRes.body.regionalStatus.find(
          (_: any) => _.region === targetRegion
        )
      ).toMatchObject({ hasPendingChange: false });

      const adminRes = await request(app)
        .get(testRoute(PPVSubmittedProgrammingPlanFixture.id))
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_OK);
      expect(adminRes.body.nationalStatus).toMatchObject({
        hasPendingChange: false
      });
      expect(
        adminRes.body.regionalStatus.find((_: any) => _.region === targetRegion)
      ).toMatchObject({ hasPendingChange: false });

      const regionRes = await request(app)
        .get(testRoute(PPVSubmittedProgrammingPlanFixture.id))
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_OK);
      expect(
        regionRes.body.regionalStatus.find(
          (_: any) => _.region === targetRegion
        )
      ).toMatchObject({ hasPendingChange: false });

      await deletePrescription(modifiedPrescription);
    });

    test('once diffused, a region whose live data outran its own sentAt shows needsResend to everyone, but only the region itself gets folded into hasPendingChange', async () => {
      const targetRegion = RegionalCoordinator.region as Region;
      const originalSentAt = new Date('2020-01-01');
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
          region: targetRegion
        })
        .update({ sentAt: originalSentAt, lastSentAt: originalSentAt });

      const modifiedPrescription = await insertPrescriptionInPlan(
        PPVValidatedProgrammingPlanFixture.id
      );
      await LocalPrescriptionChanges().insert({
        prescriptionId: modifiedPrescription.id,
        region: targetRegion,
        department: 'None',
        companySiret: 'None',
        echelon: 'National',
        kind: 'sampleCount',
        sampleCount: modifiedPrescription.sampleCount + 1,
        previousSampleCount: modifiedPrescription.sampleCount,
        changedAt: new Date()
      });
      await prescriptionDiffusionService.commitPendingNationalChanges(
        PPVValidatedProgrammingPlanFixture.id
      );

      const nationalRes = await request(app)
        .get(testRoute(PPVValidatedProgrammingPlanFixture.id))
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_OK);
      expect(
        nationalRes.body.regionalStatus.find(
          (_: any) => _.region === targetRegion
        )
      ).toMatchObject({ needsResend: true, hasPendingChange: false });

      const adminRes = await request(app)
        .get(testRoute(PPVValidatedProgrammingPlanFixture.id))
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_OK);
      expect(
        adminRes.body.regionalStatus.find((_: any) => _.region === targetRegion)
      ).toMatchObject({ needsResend: true, hasPendingChange: false });

      const regionRes = await request(app)
        .get(testRoute(PPVValidatedProgrammingPlanFixture.id))
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_OK);
      expect(
        regionRes.body.regionalStatus.find(
          (_: any) => _.region === targetRegion
        )
      ).toMatchObject({ needsResend: true, hasPendingChange: true });

      // Cleanup
      await deletePrescription(modifiedPrescription);
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
          region: targetRegion
        })
        .update({ sentAt: null });
    });

    test('SLAUGHTERHOUSE: a Regional-authored pending edit for one department stays invisible everywhere but the region aggregate — department itself unaffected until Regional sends', async () => {
      const region = RegionalDaoaCoordinator.region as Region;
      const department = Regions[region].departments[0] as Department;

      await ProgrammingPlanLocalStatusOld().insert(
        Regions[region].departments.map((dept) => ({
          programmingPlanId: DAOAValidatedProgrammingPlanFixture.id,
          region,
          department: dept,
          status: 'Validated' as const,
          sentAt: new Date('2020-01-01')
        }))
      );

      const modifiedPrescription = await insertPrescriptionInPlan(
        DAOAValidatedProgrammingPlanFixture.id
      );
      await LocalPrescriptionChanges().insert({
        prescriptionId: modifiedPrescription.id,
        region,
        department,
        companySiret: 'None',
        echelon: 'Regional',
        kind: 'sampleCount',
        sampleCount: modifiedPrescription.sampleCount + 1,
        previousSampleCount: modifiedPrescription.sampleCount,
        changedAt: new Date()
      });

      const regionRes = await request(app)
        .get(testRoute(DAOAValidatedProgrammingPlanFixture.id))
        .use(tokenProvider(RegionalDaoaCoordinator))
        .expect(constants.HTTP_STATUS_OK);
      expect(
        regionRes.body.regionalStatus.find((_: any) => _.region === region)
      ).toMatchObject({ hasPendingChange: true });
      expect(
        regionRes.body.departmentalStatus.find(
          (_: any) => _.region === region && _.department === department
        )
      ).toMatchObject({ status: 'Validated', hasPendingChange: false });

      const departmentalRes = await request(app)
        .get(testRoute(DAOAValidatedProgrammingPlanFixture.id))
        .use(tokenProvider(DepartmentalCoordinator))
        .expect(constants.HTTP_STATUS_OK);
      expect(
        departmentalRes.body.departmentalStatus.find(
          (_: any) => _.region === region && _.department === department
        )
      ).toMatchObject({ status: 'Validated', hasPendingChange: false });

      // Cleanup
      await deletePrescription(modifiedPrescription);
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: DAOAValidatedProgrammingPlanFixture.id,
          region
        })
        .andWhere('department', '!=', 'None')
        .delete();
    });
  });

  describe('PUT /programming-plans/:programmingPlanId', () => {
    const testRoute = (programmingPlanId: string) =>
      `/api/programming-plans/${programmingPlanId}`;

    const validBody = {
      status: 'Closed' as const
    };

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .put(testRoute(PPVValidatedProgrammingPlanFixture.id))
        .send(validBody)
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should fail if the user is not authorized', async () => {
      await request(app)
        .put(testRoute(PPVValidatedProgrammingPlanFixture.id))
        .send(validBody)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should fail if the programming plan does not exist', async () => {
      await request(app)
        .put(testRoute(crypto.randomUUID()))
        .send(validBody)
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_NOT_FOUND);
    });

    test('should get a valid body', async () => {
      const badRequestTest = async (payload?: Record<string, unknown>) =>
        request(app)
          .put(testRoute(PPVValidatedProgrammingPlanFixture.id))
          .send({ ...validBody, ...payload })
          .use(tokenProvider(NationalCoordinator))
          .expect(constants.HTTP_STATUS_BAD_REQUEST);

      await badRequestTest({
        status: 'Invalid'
      });
    });

    test('should fail if the status update is forbidden', async () => {
      const badRequestTest = async (
        programmingPlan: ProgrammingPlanChecked,
        status: ProgrammingPlanStatus
      ) =>
        request(app)
          .put(testRoute(programmingPlan.id))
          .send({ status })
          .use(tokenProvider(NationalCoordinator))
          .expect(constants.HTTP_STATUS_BAD_REQUEST);

      await badRequestTest(PPVInProgressProgrammingPlanFixture, 'InProgress');
      await badRequestTest(PPVInProgressProgrammingPlanFixture, 'Validated');
      await badRequestTest(PPVInProgressProgrammingPlanFixture, 'Closed');
      await badRequestTest(
        PPVSubmittedProgrammingPlanFixture,
        'SubmittedToRegion'
      );
      await badRequestTest(PPVSubmittedProgrammingPlanFixture, 'InProgress');
      await badRequestTest(PPVSubmittedProgrammingPlanFixture, 'Validated');
      await badRequestTest(PPVSubmittedProgrammingPlanFixture, 'Closed');
      await badRequestTest(PPVValidatedProgrammingPlanFixture, 'InProgress');
      await badRequestTest(
        PPVValidatedProgrammingPlanFixture,
        'SubmittedToRegion'
      );
      await badRequestTest(PPVValidatedProgrammingPlanFixture, 'Validated');
    });

    test('should update a validated programming plan to closed', async () => {
      const res = await request(app)
        .put(testRoute(PPVValidatedProgrammingPlanFixture.id))
        .send(validBody)
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body).toMatchObject(
        withISOStringDates({
          ...PPVValidatedProgrammingPlanFixture,
          closedAt: expect.any(String),
          closedBy: NationalCoordinator.id,
          regionalStatus: expect.arrayContaining(
            RegionList.map((region) =>
              expect.objectContaining({
                region,
                status: 'Closed' as const
              })
            )
          )
        })
      );

      await expect(
        ProgrammingPlanLocalStatusOld().where({
          programmingPlanId: PPVValidatedProgrammingPlanFixture.id
        })
      ).resolves.toMatchObject(
        expect.arrayContaining(
          RegionList.map((region) =>
            expect.objectContaining({
              programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
              region,
              status: 'Closed',
              department: 'None'
            })
          )
        )
      );
      await expect(
        ProgrammingPlansRawOld()
          .where('id', PPVValidatedProgrammingPlanFixture.id)
          .first()
      ).resolves.toMatchObject({
        id: PPVValidatedProgrammingPlanFixture.id,
        closedAt: expect.any(Date),
        closedBy: NationalCoordinator.id
      });

      //Cleanup
      await ProgrammingPlanLocalStatusOld()
        .where('programmingPlanId', PPVValidatedProgrammingPlanFixture.id)
        .update({ status: 'Validated' });
      await ProgrammingPlansRawOld()
        .where('id', PPVValidatedProgrammingPlanFixture.id)
        .update({ closedAt: null, closedBy: null });
    });
  });

  describe('PUT /programming-plans/:programmingPlanId/local-status', () => {
    const programmingPlanLocalStatusList = [
      {
        status: 'Validated' as const,
        region: oneOf(RegionList)
      }
    ];

    const testRoute = (programmingPlanId: string) =>
      `/api/programming-plans/${programmingPlanId}/local-status`;

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .put(testRoute(PPVValidatedProgrammingPlanFixture.id))
        .send(programmingPlanLocalStatusList)
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should fail if the user is not authorized', async () => {
      await request(app)
        .put(testRoute(PPVValidatedProgrammingPlanFixture.id))
        .send({ programmingPlanLocalStatusList })
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should fail if the programming plan does not exist', async () => {
      await request(app)
        .put(testRoute(crypto.randomUUID()))
        .send({ programmingPlanLocalStatusList })
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_NOT_FOUND);
    });

    test('should get a valid body', async () => {
      const badRequestTest = async (payload?: Record<string, unknown>) =>
        request(app)
          .put(testRoute(PPVValidatedProgrammingPlanFixture.id))
          .send({ programmingPlanLocalStatusList: [payload] })
          .use(tokenProvider(NationalCoordinator))
          .expect(constants.HTTP_STATUS_BAD_REQUEST);

      await badRequestTest({
        status: 'Invalid'
      });
    });

    test('should fail if the status update is forbidden', async () => {
      const badRequestTest = async (
        programmingPlan: ProgrammingPlanChecked,
        status: ProgrammingPlanStatus
      ) =>
        request(app)
          .put(testRoute(programmingPlan.id))
          .send({ status })
          .use(tokenProvider(NationalCoordinator))
          .expect(constants.HTTP_STATUS_BAD_REQUEST);

      await badRequestTest(PPVInProgressProgrammingPlanFixture, 'InProgress');
      await badRequestTest(PPVInProgressProgrammingPlanFixture, 'Validated');
      await badRequestTest(
        PPVSubmittedProgrammingPlanFixture,
        'SubmittedToRegion'
      );
      await badRequestTest(PPVSubmittedProgrammingPlanFixture, 'InProgress');
      await badRequestTest(PPVSubmittedProgrammingPlanFixture, 'Validated');
      await badRequestTest(PPVValidatedProgrammingPlanFixture, 'InProgress');
      await badRequestTest(
        PPVValidatedProgrammingPlanFixture,
        'SubmittedToRegion'
      );
      await badRequestTest(PPVValidatedProgrammingPlanFixture, 'Validated');
    });

    test('should update a Submitted programming plan to Approved', async () => {
      const res = await request(app)
        .put(testRoute(PPVSubmittedProgrammingPlanFixture.id))
        .send({ programmingPlanLocalStatusList })
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body).toMatchObject(
        withISOStringDates({
          ...PPVSubmittedProgrammingPlanFixture,
          regionalStatus: expect.arrayContaining(
            PPVSubmittedProgrammingPlanFixture.regionalStatus.map(
              (regionalStatus) =>
                expect.objectContaining(
                  regionalStatus.region ===
                    programmingPlanLocalStatusList[0].region
                    ? programmingPlanLocalStatusList[0]
                    : regionalStatus
                )
            )
          )
        })
      );

      await expect(
        ProgrammingPlanLocalStatusOld()
          .where({
            programmingPlanId: PPVSubmittedProgrammingPlanFixture.id,
            region: programmingPlanLocalStatusList[0].region
          })
          .first()
      ).resolves.toMatchObject({
        region: programmingPlanLocalStatusList[0].region,
        status: 'Validated'
      });

      //Cleanup
      await ProgrammingPlanLocalStatusOld()
        .where('programmingPlanId', PPVSubmittedProgrammingPlanFixture.id)
        .update({ status: 'SubmittedToRegion' });
    });

    test('should validate a programming plan', async () => {
      const res = await request(app)
        .put(testRoute(PPVSubmittedProgrammingPlanFixture.id))
        .send({ programmingPlanLocalStatusList })
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body).toMatchObject(
        withISOStringDates({
          ...PPVSubmittedProgrammingPlanFixture,
          regionalStatus: expect.arrayContaining(
            PPVSubmittedProgrammingPlanFixture.regionalStatus.map(
              (regionalStatus) =>
                expect.objectContaining(
                  regionalStatus.region ===
                    programmingPlanLocalStatusList[0].region
                    ? programmingPlanLocalStatusList[0]
                    : regionalStatus
                )
            )
          )
        })
      );

      await expect(
        ProgrammingPlanLocalStatusOld()
          .where({
            programmingPlanId: PPVSubmittedProgrammingPlanFixture.id,
            region: programmingPlanLocalStatusList[0].region
          })
          .first()
      ).resolves.toMatchObject({
        region: programmingPlanLocalStatusList[0].region,
        status: 'Validated'
      });

      //Cleanup
      await ProgrammingPlanLocalStatusOld()
        .where('programmingPlanId', PPVSubmittedProgrammingPlanFixture.id)
        .update({ status: 'SubmittedToRegion' });
    });

    test('departmental re-diffusion (Lancer la campagne) keeps the first sentAt', async () => {
      const region = DepartmentalCoordinator.region as Region;
      const department = DepartmentalCoordinator.department as Department;

      await ProgrammingPlanLocalStatusOld().insert(
        Regions[region].departments.map((dept) => ({
          programmingPlanId: DAOAValidatedProgrammingPlanFixture.id,
          region,
          department: dept,
          status: 'Validated' as const,
          sentAt: new Date('2020-01-01')
        }))
      );

      await request(app)
        .put(testRoute(DAOAValidatedProgrammingPlanFixture.id))
        .send({
          programmingPlanLocalStatusList: [
            { region, department, status: 'Validated' as const }
          ]
        })
        .use(tokenProvider(DepartmentalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      const after = await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: DAOAValidatedProgrammingPlanFixture.id,
          region,
          department
        })
        .first();
      expect(new Date(after?.sentAt as unknown as string).getTime()).toBe(
        new Date('2020-01-01').getTime()
      );

      // Cleanup
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: DAOAValidatedProgrammingPlanFixture.id,
          region
        })
        .andWhere('department', '!=', 'None')
        .delete();
    });

    test('a DEPARTMENTAL plan lets the departmental coordinator diffuse to the samplers', async () => {
      const region = DepartmentalCoordinator.region as Region;
      const department = DepartmentalCoordinator.department as Department;

      const departmentalPlanId = programmingPlanIdValidator.parse(
        crypto.randomUUID()
      );
      const departmentalPlan = genProgrammingPlanDB({
        id: departmentalPlanId,
        domainId: PesticideResidueDomainId,
        createdBy: NationalCoordinator.id,
        nationalCoordinators: [],
        subPlans: [
          genProgrammingSubPlan({
            programmingPlanId: departmentalPlanId,
            subPlanNumber: 'DEP01',
            stages: [{ stage: 'TRANSFORMATION', subStages: [] }]
          })
        ],
        nationalStatus: { status: 'SubmittedToRegion' },
        regionalStatus: RegionList.map((regionColumn) => ({
          region: regionColumn,
          status: 'SubmittedToDepartments' as const
        }))
      });
      await programmingPlanRepository.insert(departmentalPlan);
      await ProgrammingPlanLocalStatusOld().insert(
        Regions[region].departments.map((dept) => ({
          programmingPlanId: departmentalPlanId,
          region,
          department: dept,
          status: 'SubmittedToDepartments' as const
        }))
      );

      const res = await request(app)
        .put(testRoute(departmentalPlanId))
        .send({
          programmingPlanLocalStatusList: [
            { region, department, status: 'Validated' as const }
          ]
        })
        .use(tokenProvider(DepartmentalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      expect(planDistributionKind(res.body)).toBe('DEPARTMENTAL');

      await expect(
        ProgrammingPlanLocalStatusOld()
          .where({ programmingPlanId: departmentalPlanId, region, department })
          .first()
      ).resolves.toMatchObject({ status: 'Validated' });

      // Cleanup
      await ProgrammingPlansRawOld().where({ id: departmentalPlanId }).delete();
    });
  });

  describe('POST /programming-plans/send-to-regions', () => {
    const testRoute = '/api/programming-plans/send-to-regions';

    test('a plan holding a sub-plan left at 0 is skipped by the national coordinator', async () => {
      const planId = PPVInProgressProgrammingPlanFixture.id;
      const prescription = await insertPrescriptionInPlan(planId, 0);

      try {
        await request(app)
          .post(testRoute)
          .send({ programmingPlanIds: [planId] })
          .use(tokenProvider(NationalCoordinator))
          .expect(constants.HTTP_STATUS_OK);

        const national = await ProgrammingPlanLocalStatusOld()
          .where({ programmingPlanId: planId, region: 'None' })
          .first();
        expect(national?.status).toBe('InProgress');
        expect(national?.sentAt).toBeNull();
      } finally {
        await deletePrescription(prescription);
        await ProgrammingPlanLocalStatusOld()
          .where('programmingPlanId', planId)
          .update({ status: 'InProgress', sentAt: null });
      }
    });

    test('the administrator relay is blocked by the same unprogrammed sub-plan', async () => {
      const planId = PPVInProgressProgrammingPlanFixture.id;
      const prescription = await insertPrescriptionInPlan(planId, 0);

      try {
        await ProgrammingPlanLocalStatusOld()
          .where({ programmingPlanId: planId, region: 'None' })
          .update({ status: 'SubmittedToAdmin', sentAt: new Date() });

        await request(app)
          .post(testRoute)
          .send({ programmingPlanIds: [planId] })
          .use(tokenProvider(AdminBGIRFixture))
          .expect(constants.HTTP_STATUS_OK);

        const regionalRows = await ProgrammingPlanLocalStatusOld()
          .where('programmingPlanId', planId)
          .andWhere('region', '!=', 'None');
        expect(regionalRows.every((row) => row.status === 'InProgress')).toBe(
          true
        );
      } finally {
        await deletePrescription(prescription);
        await ProgrammingPlanLocalStatusOld()
          .where('programmingPlanId', planId)
          .update({ status: 'InProgress', sentAt: null });
      }
    });

    test('a first submission carrying pending edits still reaches the administrator', async () => {
      const planId = PPVInProgressProgrammingPlanFixture.id;
      const prescription = await insertPrescriptionInPlan(planId);

      try {
        await LocalPrescriptionChanges().insert({
          prescriptionId: prescription.id,
          region: RegionalCoordinator.region as Region,
          department: 'None',
          companySiret: 'None',
          echelon: 'National',
          kind: 'sampleCount',
          sampleCount: 12,
          previousSampleCount: 0,
          changedAt: new Date(),
          diffusedAt: null,
          appliedAt: null,
          changesViewedAt: null,
          changesViewedBy: null,
          substanceKindsLaboratories: null
        });

        await request(app)
          .post(testRoute)
          .send({ programmingPlanIds: [planId] })
          .use(tokenProvider(NationalCoordinator))
          .expect(constants.HTTP_STATUS_OK);

        const national = await ProgrammingPlanLocalStatusOld()
          .where({ programmingPlanId: planId, region: 'None' })
          .first();
        expect(national?.status).toBe('SubmittedToAdmin');
      } finally {
        await LocalPrescriptionChanges()
          .where('prescription_id', prescription.id)
          .delete();
        await deletePrescription(prescription);
        await ProgrammingPlanLocalStatusOld()
          .where('programmingPlanId', planId)
          .update({ status: 'InProgress', sentAt: null });
      }
    });

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .post(testRoute)
        .send({ programmingPlanIds: [PPVInProgressProgrammingPlanFixture.id] })
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should fail if the user is not authorized', async () => {
      await request(app)
        .post(testRoute)
        .send({ programmingPlanIds: [PPVInProgressProgrammingPlanFixture.id] })
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('admin: first send cascades every region and sets the national sentAt', async () => {
      await request(app)
        .post(testRoute)
        .send({ programmingPlanIds: [PPVInProgressProgrammingPlanFixture.id] })
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      mockSendNotification.mockClear();

      const res = await request(app)
        .post(testRoute)
        .send({ programmingPlanIds: [PPVInProgressProgrammingPlanFixture.id] })
        .use(tokenProvider(AdminBGIRFixture))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body[0]).toMatchObject({
        id: PPVInProgressProgrammingPlanFixture.id,
        nationalStatus: expect.objectContaining({
          status: 'SubmittedToRegion'
        })
      });

      await expect(
        ProgrammingPlanLocalStatusOld()
          .where({
            programmingPlanId: PPVInProgressProgrammingPlanFixture.id,
            region: 'None'
          })
          .first()
      ).resolves.toMatchObject({
        status: 'SubmittedToRegion',
        sentAt: expect.any(Date)
      });

      const regionalRows = await ProgrammingPlanLocalStatusOld()
        .where('programmingPlanId', PPVInProgressProgrammingPlanFixture.id)
        .andWhere('region', '!=', 'None');
      expect(
        regionalRows.every((row) => row.status === 'SubmittedToRegion')
      ).toBe(true);

      expect(mockSendNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'ProgrammingPlanSubmittedToRegion'
        }),
        expect.anything(),
        expect.objectContaining({
          object: expect.stringContaining('Campagne PSPC')
        }),
        expect.objectContaining({ message: expect.any(String) })
      );

      //Cleanup
      await ProgrammingPlanLocalStatusOld()
        .where('programmingPlanId', PPVInProgressProgrammingPlanFixture.id)
        .update({ status: 'InProgress', sentAt: null });
    });

    test('admin: sending a plan the national coordinator has not submitted yet is a no-op', async () => {
      mockSendNotification.mockClear();

      const res = await request(app)
        .post(testRoute)
        .send({ programmingPlanIds: [PPVInProgressProgrammingPlanFixture.id] })
        .use(tokenProvider(AdminBGIRFixture))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body[0]).toMatchObject({
        id: PPVInProgressProgrammingPlanFixture.id,
        nationalStatus: expect.objectContaining({
          status: 'InProgress',
          sentAt: null
        })
      });

      const regionalRows = await ProgrammingPlanLocalStatusOld()
        .where('programmingPlanId', PPVInProgressProgrammingPlanFixture.id)
        .andWhere('region', '!=', 'None');
      expect(
        regionalRows.every(
          (row) => row.status === 'InProgress' && row.sentAt === null
        )
      ).toBe(true);

      expect(mockSendNotification).not.toHaveBeenCalled();
    });

    test('national: first send marks the plan SubmittedToAdmin and notifies administrators, regions untouched', async () => {
      mockSendNotification.mockClear();

      const res = await request(app)
        .post(testRoute)
        .send({ programmingPlanIds: [PPVInProgressProgrammingPlanFixture.id] })
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body[0]).toMatchObject({
        id: PPVInProgressProgrammingPlanFixture.id,
        nationalStatus: expect.objectContaining({
          status: 'SubmittedToAdmin',
          sentAt: expect.any(String)
        })
      });

      const regionalRows = await ProgrammingPlanLocalStatusOld()
        .where('programmingPlanId', PPVInProgressProgrammingPlanFixture.id)
        .andWhere('region', '!=', 'None');
      expect(
        regionalRows.every(
          (row) => row.status === 'InProgress' && row.sentAt === null
        )
      ).toBe(true);

      expect(mockSendNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'ProgrammingPlanReadyForAdminReview'
        }),
        expect.anything(),
        expect.objectContaining({
          object: expect.stringContaining('Campagne PSPC')
        }),
        expect.objectContaining({ message: expect.any(String) })
      );

      //Cleanup
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVInProgressProgrammingPlanFixture.id,
          region: 'None'
        })
        .update({ status: 'InProgress', sentAt: null });
    });

    test('admin: resend after modification is a no-op, only the national coordinator can do it', async () => {
      const modifiedRegion =
        PPVSubmittedProgrammingPlanFixture.regionalStatus[0].region;
      const previousSentAt = new Date('2020-01-01');

      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVSubmittedProgrammingPlanFixture.id,
          region: 'None'
        })
        .update({
          sentAt: previousSentAt,
          lastModifiedAt: new Date('2020-06-01')
        });
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVSubmittedProgrammingPlanFixture.id,
          region: modifiedRegion
        })
        .update({ lastModifiedAt: new Date('2020-06-01') });

      mockSendNotification.mockClear();

      await request(app)
        .post(testRoute)
        .send({ programmingPlanIds: [PPVSubmittedProgrammingPlanFixture.id] })
        .use(tokenProvider(AdminBGIRFixture))
        .expect(constants.HTTP_STATUS_OK);

      const updatedNational = await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVSubmittedProgrammingPlanFixture.id,
          region: 'None'
        })
        .first();
      expect(updatedNational?.status).toBe('SubmittedToRegion');
      expect(
        new Date(updatedNational?.sentAt as unknown as string).getTime()
      ).toBe(previousSentAt.getTime());

      const regionalRows = await ProgrammingPlanLocalStatusOld()
        .where('programmingPlanId', PPVSubmittedProgrammingPlanFixture.id)
        .andWhere('region', '!=', 'None');
      expect(
        regionalRows.every((row) => row.status === 'SubmittedToRegion')
      ).toBe(true);

      expect(mockSendNotification).not.toHaveBeenCalled();

      //Cleanup
      await ProgrammingPlanLocalStatusOld()
        .where('programmingPlanId', PPVSubmittedProgrammingPlanFixture.id)
        .update({ sentAt: null, lastModifiedAt: null });
    });

    test('national: a single call branches per plan (never sent vs already sent)', async () => {
      const modifiedRegion =
        PPVSubmittedProgrammingPlanFixture.regionalStatus[0].region;
      const previousSentAt = new Date('2020-01-01');

      const modifiedPrescription = await insertPrescriptionInPlan(
        PPVSubmittedProgrammingPlanFixture.id
      );
      await PrescriptionChanges().insert({
        prescriptionId: modifiedPrescription.id,
        sampleCount: modifiedPrescription.sampleCount + 1,
        previousSampleCount: modifiedPrescription.sampleCount,
        changedAt: new Date('2020-06-01')
      });

      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVSubmittedProgrammingPlanFixture.id,
          region: 'None'
        })
        .update({
          sentAt: previousSentAt,
          lastModifiedAt: new Date('2020-06-01')
        });
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVSubmittedProgrammingPlanFixture.id,
          region: modifiedRegion
        })
        .update({ lastModifiedAt: new Date('2020-06-01') });

      mockSendNotification.mockClear();

      await request(app)
        .post(testRoute)
        .send({
          programmingPlanIds: [
            PPVInProgressProgrammingPlanFixture.id,
            PPVSubmittedProgrammingPlanFixture.id
          ]
        })
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      const inProgressRegionalRows = await ProgrammingPlanLocalStatusOld()
        .where('programmingPlanId', PPVInProgressProgrammingPlanFixture.id)
        .andWhere('region', '!=', 'None');
      expect(
        inProgressRegionalRows.every(
          (row) => row.status === 'InProgress' && row.sentAt === null
        )
      ).toBe(true);

      const inProgressNationalRow = await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVInProgressProgrammingPlanFixture.id,
          region: 'None'
        })
        .first();
      expect(inProgressNationalRow).toMatchObject({
        status: 'SubmittedToAdmin',
        sentAt: expect.any(Date)
      });

      const updatedNational = await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVSubmittedProgrammingPlanFixture.id,
          region: 'None'
        })
        .first();
      expect(
        new Date(updatedNational?.sentAt as unknown as string).getTime()
      ).toBe(previousSentAt.getTime());

      expect(mockSendNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'ProgrammingPlanReadyForAdminReview'
        }),
        expect.anything(),
        expect.objectContaining({
          object: expect.stringContaining('Campagne PSPC')
        }),
        expect.objectContaining({ message: expect.any(String) })
      );
      expect(mockSendNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'ProgrammingPlanModifiedAfterSubmission'
        }),
        expect.anything(),
        expect.objectContaining({
          object: expect.stringContaining('Campagne PSPC')
        }),
        expect.objectContaining({ message: expect.any(String) })
      );

      //Cleanup
      await ProgrammingPlanLocalStatusOld()
        .where('programmingPlanId', PPVSubmittedProgrammingPlanFixture.id)
        .update({ sentAt: null, lastModifiedAt: null });
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVInProgressProgrammingPlanFixture.id,
          region: 'None'
        })
        .update({ status: 'InProgress', sentAt: null });
      await deletePrescription(modifiedPrescription);
    });
  });

  describe('POST /programming-plans/send-to-departments', () => {
    const testRoute = '/api/programming-plans/send-to-departments';

    test('a first share-out carrying pending edits still reaches the departments', async () => {
      const planId = DAOAInProgressProgrammingPlanFixture.id;
      const region = RegionalCoordinator.region as Region;
      const prescription = await insertPrescriptionInPlan(planId);

      try {
        await ProgrammingPlanLocalStatusOld()
          .where({ programmingPlanId: planId, region })
          .update({ status: 'SubmittedToRegion', sentAt: null });
        await LocalPrescriptionChanges().insert({
          prescriptionId: prescription.id,
          region,
          department: DepartmentalCoordinator.department as Department,
          companySiret: 'None',
          echelon: 'Regional',
          kind: 'sampleCount',
          sampleCount: 5,
          previousSampleCount: 0,
          changedAt: new Date(),
          diffusedAt: null,
          appliedAt: null,
          changesViewedAt: null,
          changesViewedBy: null,
          substanceKindsLaboratories: null
        });

        await request(app)
          .post(testRoute)
          .send({ programmingPlanIds: [planId] })
          .use(tokenProvider(RegionalCoordinator))
          .expect(constants.HTTP_STATUS_OK);

        const regional = await ProgrammingPlanLocalStatusOld()
          .where({ programmingPlanId: planId, region, department: 'None' })
          .first();
        expect(regional?.status).toBe('SubmittedToDepartments');

        const departmental = await ProgrammingPlanLocalStatusOld()
          .where({ programmingPlanId: planId, region })
          .whereNot({ department: 'None' });
        expect(departmental.length).toBeGreaterThan(0);
        expect(
          departmental.every((_) => _.status === 'SubmittedToDepartments')
        ).toBe(true);
      } finally {
        await LocalPrescriptionChanges()
          .where('prescription_id', prescription.id)
          .delete();
        await deletePrescription(prescription);
        await ProgrammingPlanLocalStatusOld()
          .where({ programmingPlanId: planId, region })
          .whereNot({ department: 'None' })
          .delete();
        await ProgrammingPlanLocalStatusOld()
          .where({ programmingPlanId: planId, region })
          .update({ status: 'InProgress', sentAt: null });
      }
    });

    test('a REGIONAL plan is untouched by this route: it goes straight to the samplers', async () => {
      const planId = PPVSubmittedProgrammingPlanFixture.id;
      const region = RegionalCoordinator.region as Region;

      const before = await ProgrammingPlanLocalStatusOld()
        .where({ programmingPlanId: planId, region, department: 'None' })
        .first();

      await request(app)
        .post(testRoute)
        .send({ programmingPlanIds: [planId] })
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      const after = await ProgrammingPlanLocalStatusOld()
        .where({ programmingPlanId: planId, region, department: 'None' })
        .first();
      expect(after?.status).toBe(before?.status);
    });

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .post(testRoute)
        .send({
          programmingPlanIds: [DAOAInProgressProgrammingPlanFixture.id]
        })
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should fail if the user is not authorized', async () => {
      await request(app)
        .post(testRoute)
        .send({
          programmingPlanIds: [DAOAInProgressProgrammingPlanFixture.id]
        })
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('first send cascades every department of the region and sets the regional sentAt', async () => {
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: DAOAInProgressProgrammingPlanFixture.id,
          region: RegionalCoordinator.region
        })
        .update({ status: 'SubmittedToRegion' });

      mockSendNotification.mockClear();

      const res = await request(app)
        .post(testRoute)
        .send({
          programmingPlanIds: [DAOAInProgressProgrammingPlanFixture.id]
        })
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body[0]).toMatchObject({
        id: DAOAInProgressProgrammingPlanFixture.id,
        regionalStatus: expect.arrayContaining([
          expect.objectContaining({
            region: RegionalCoordinator.region,
            status: 'SubmittedToDepartments'
          })
        ])
      });

      await expect(
        ProgrammingPlanLocalStatusOld()
          .where({
            programmingPlanId: DAOAInProgressProgrammingPlanFixture.id,
            region: RegionalCoordinator.region,
            department: 'None'
          })
          .first()
      ).resolves.toMatchObject({
        status: 'SubmittedToDepartments',
        sentAt: expect.any(Date)
      });

      const departmentRows = await ProgrammingPlanLocalStatusOld()
        .where('programmingPlanId', DAOAInProgressProgrammingPlanFixture.id)
        .andWhere('region', RegionalCoordinator.region)
        .andWhere('department', '!=', 'None');
      expect(departmentRows.length).toBeGreaterThan(0);
      expect(
        departmentRows.every((row) => row.status === 'SubmittedToDepartments')
      ).toBe(true);

      expect(mockSendNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'ProgrammingPlanSubmittedToDepartments'
        }),
        expect.anything(),
        expect.objectContaining({
          object: expect.stringContaining('Campagne PSPC')
        }),
        expect.objectContaining({ message: expect.any(String) })
      );

      //Cleanup
      await ProgrammingPlanLocalStatusOld()
        .where('programmingPlanId', DAOAInProgressProgrammingPlanFixture.id)
        .andWhere('region', RegionalCoordinator.region)
        .andWhere('department', '!=', 'None')
        .delete();
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: DAOAInProgressProgrammingPlanFixture.id,
          region: RegionalCoordinator.region
        })
        .update({ status: 'InProgress', sentAt: null });
    });

    test('a REGIONAL plan is silently ignored (no department cascade)', async () => {
      mockSendNotification.mockClear();

      await request(app)
        .post(testRoute)
        .send({ programmingPlanIds: [PPVInProgressProgrammingPlanFixture.id] })
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      expect(mockSendNotification).not.toHaveBeenCalled();
    });

    test('resend after modification keeps the regional sentAt and notifies the modified departments', async () => {
      const departments = Regions[RegionalCoordinator.region].departments;
      const modifiedDepartment = departments[0];
      await ProgrammingPlanLocalStatusOld().insert(
        departments.map((department) => ({
          programmingPlanId: DAOAValidatedProgrammingPlanFixture.id,
          region: RegionalCoordinator.region,
          department,
          status: 'Validated' as const
        }))
      );

      const modifiedPrescription = await insertPrescriptionInPlan(
        DAOAValidatedProgrammingPlanFixture.id
      );
      await LocalPrescriptionChanges().insert({
        prescriptionId: modifiedPrescription.id,
        region: RegionalCoordinator.region,
        department: 'None',
        companySiret: 'None',
        echelon: 'Regional',
        kind: 'sampleCount',
        sampleCount: modifiedPrescription.sampleCount + 1,
        previousSampleCount: modifiedPrescription.sampleCount,
        changedAt: new Date('2020-06-01')
      });

      const previousSentAt = new Date('2020-01-01');

      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: DAOAValidatedProgrammingPlanFixture.id,
          region: RegionalCoordinator.region,
          department: 'None'
        })
        .update({
          sentAt: previousSentAt,
          lastModifiedAt: new Date('2020-06-01')
        });
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: DAOAValidatedProgrammingPlanFixture.id,
          region: RegionalCoordinator.region,
          department: modifiedDepartment
        })
        .update({ lastModifiedAt: new Date('2020-06-01') });

      mockSendNotification.mockClear();

      await request(app)
        .post(testRoute)
        .send({
          programmingPlanIds: [DAOAValidatedProgrammingPlanFixture.id]
        })
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      const updatedRegional = await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: DAOAValidatedProgrammingPlanFixture.id,
          region: RegionalCoordinator.region,
          department: 'None'
        })
        .first();
      expect(
        new Date(updatedRegional?.sentAt as unknown as string).getTime()
      ).toBe(previousSentAt.getTime());

      const departmentRows = await ProgrammingPlanLocalStatusOld()
        .where('programmingPlanId', DAOAValidatedProgrammingPlanFixture.id)
        .andWhere('region', RegionalCoordinator.region)
        .andWhere('department', '!=', 'None');
      expect(departmentRows.every((row) => row.status === 'Validated')).toBe(
        true
      );

      expect(mockSendNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'ProgrammingPlanModifiedAfterSubmission'
        }),
        expect.anything(),
        expect.objectContaining({
          object: expect.stringContaining('Campagne PSPC')
        }),
        expect.objectContaining({ message: expect.any(String) })
      );

      //Cleanup
      await ProgrammingPlanLocalStatusOld()
        .where('programmingPlanId', DAOAValidatedProgrammingPlanFixture.id)
        .andWhere('region', RegionalCoordinator.region)
        .andWhere('department', '!=', 'None')
        .delete();
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: DAOAValidatedProgrammingPlanFixture.id,
          region: RegionalCoordinator.region,
          department: 'None'
        })
        .update({ sentAt: null, lastModifiedAt: null });
      await deletePrescription(modifiedPrescription);
    });
  });

  describe('POST /programming-plans/send-to-samplers', () => {
    const testRoute = '/api/programming-plans/send-to-samplers';

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .post(testRoute)
        .send({
          programmingPlanIds: [PPVSubmittedProgrammingPlanFixture.id]
        })
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should fail if the user is not authorized', async () => {
      await request(app)
        .post(testRoute)
        .send({
          programmingPlanIds: [PPVSubmittedProgrammingPlanFixture.id]
        })
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('a SLAUGHTERHOUSE plan is silently ignored', async () => {
      mockSendNotification.mockClear();

      await request(app)
        .post(testRoute)
        .send({
          programmingPlanIds: [DAOAInProgressProgrammingPlanFixture.id]
        })
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      expect(mockSendNotification).not.toHaveBeenCalled();
    });

    test('first send validates the region and notifies samplers', async () => {
      mockSendNotification.mockClear();

      const res = await request(app)
        .post(testRoute)
        .send({
          programmingPlanIds: [PPVSubmittedProgrammingPlanFixture.id]
        })
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body[0]).toMatchObject({
        id: PPVSubmittedProgrammingPlanFixture.id,
        regionalStatus: expect.arrayContaining([
          expect.objectContaining({
            region: RegionalCoordinator.region,
            status: 'Validated'
          })
        ])
      });

      expect(mockSendNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'ProgrammingPlanCampaignLaunched'
        }),
        expect.arrayContaining([
          expect.objectContaining({ roles: ['Sampler'] })
        ]),
        expect.anything(),
        expect.anything()
      );

      //Cleanup
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVSubmittedProgrammingPlanFixture.id,
          region: RegionalCoordinator.region
        })
        .update({ status: 'SubmittedToRegion' });
    });

    test('resend after modification only notifies national coordinators and samplers', async () => {
      const previousSentAt = new Date('2020-01-01');

      const modifiedPrescription = await insertPrescriptionInPlan(
        PPVValidatedProgrammingPlanFixture.id
      );
      await LocalPrescriptionChanges().insert({
        prescriptionId: modifiedPrescription.id,
        region: RegionalCoordinator.region,
        department: 'None',
        companySiret: 'None',
        echelon: 'Regional',
        kind: 'sampleCount',
        sampleCount: modifiedPrescription.sampleCount + 1,
        previousSampleCount: modifiedPrescription.sampleCount,
        changedAt: new Date('2020-06-01')
      });

      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
          region: RegionalCoordinator.region
        })
        .update({
          status: 'Validated',
          sentAt: previousSentAt,
          lastModifiedAt: new Date('2020-06-01')
        });

      mockSendNotification.mockClear();

      await request(app)
        .post(testRoute)
        .send({
          programmingPlanIds: [PPVValidatedProgrammingPlanFixture.id]
        })
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      expect(mockSendNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'ProgrammingPlanModifiedAfterSubmission'
        }),
        expect.anything(),
        expect.objectContaining({
          object: expect.stringContaining('Campagne PSPC')
        }),
        expect.objectContaining({ message: expect.any(String) })
      );

      //Cleanup
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
          region: RegionalCoordinator.region
        })
        .update({ status: 'Validated', sentAt: null, lastModifiedAt: null });
      await deletePrescription(modifiedPrescription);
    });

    test('resend after a NATIONAL correction (not Regional-authored) keeps the first sentAt and notifies', async () => {
      const previousSentAt = new Date('2020-01-01');
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
          region: RegionalCoordinator.region
        })
        .update({ status: 'Validated', sentAt: previousSentAt });

      const modifiedPrescription = await insertPrescriptionInPlan(
        PPVValidatedProgrammingPlanFixture.id
      );
      await LocalPrescriptionChanges().insert({
        prescriptionId: modifiedPrescription.id,
        region: RegionalCoordinator.region,
        department: 'None',
        companySiret: 'None',
        echelon: 'National',
        kind: 'sampleCount',
        sampleCount: modifiedPrescription.sampleCount + 1,
        previousSampleCount: modifiedPrescription.sampleCount,
        changedAt: new Date()
      });
      await prescriptionDiffusionService.commitPendingNationalChanges(
        PPVValidatedProgrammingPlanFixture.id
      );

      mockSendNotification.mockClear();

      await request(app)
        .post(testRoute)
        .send({
          programmingPlanIds: [PPVValidatedProgrammingPlanFixture.id]
        })
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_OK);

      const updatedRegional = await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
          region: RegionalCoordinator.region
        })
        .first();
      expect(
        new Date(updatedRegional?.sentAt as unknown as string).getTime()
      ).toBe(previousSentAt.getTime());

      expect(mockSendNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'ProgrammingPlanModifiedAfterSubmission'
        }),
        expect.anything(),
        expect.objectContaining({
          object: expect.stringContaining('Campagne PSPC')
        }),
        expect.objectContaining({ message: expect.any(String) })
      );

      //Cleanup
      await ProgrammingPlanLocalStatusOld()
        .where({
          programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
          region: RegionalCoordinator.region
        })
        .update({ status: 'Validated', sentAt: null, lastModifiedAt: null });
      await deletePrescription(modifiedPrescription);
    });
  });

  describe('/programming-plans/:programmingPlanId/settings', () => {
    const testRoute = (programmingPlanId: string) =>
      `/api/programming-plans/${programmingPlanId}/settings`;

    const validBody = {
      ...emptyProgrammingPlanSettings(false),
      stages: [
        { stage: 'TRANSFORMATION', subStages: [] }
      ] satisfies SubPlanStages,
      stagesManaged: true,
      echantillons: [],
      settingsCompleted: false,
      nationalCoordinators: [
        {
          id: NationalCoordinatorDaoaFixture.id,
          name: NationalCoordinatorDaoaFixture.name,
          email: NationalCoordinatorDaoaFixture.email
        }
      ],
      technicalInstruction: null,
      fields: []
    };

    afterEach(resetDaoaInProgressSettings);

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .get(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
      await request(app)
        .put(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .send(validBody)
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should fail if the user does not have the permission', async () => {
      await request(app)
        .get(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
      await request(app)
        .put(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .send(validBody)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should let a national coordinator read but not update a plan they do not own', async () => {
      await request(app)
        .get(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_OK);
      await request(app)
        .put(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .send(validBody)
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should get a valid body', async () => {
      await request(app)
        .put(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .send({ ...validBody, stages: ['INVALID'] })
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_BAD_REQUEST);
    });

    test('should get the whole level state, switches included', async () => {
      await request(app)
        .put(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .send({
          stages: [{ stage: 'TRANSFORMATION', subStages: [] }],
          fields: []
        })
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_BAD_REQUEST);
    });

    test('should refuse a descriptor listed twice', async () => {
      const fieldId = DAOAVolailleFieldConfigs[0].id;

      await request(app)
        .put(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .send({
          ...validBody,
          fields: [
            { fieldId, required: true, optionIds: [] },
            { fieldId, required: false, optionIds: [] }
          ]
        })
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_BAD_REQUEST);
    });

    test('should fail if the programming plan does not exist', async () => {
      await request(app)
        .get(testRoute(crypto.randomUUID()))
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_NOT_FOUND);
      await request(app)
        .put(testRoute(crypto.randomUUID()))
        .send(validBody)
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_NOT_FOUND);
    });

    test('should refuse to resume a completed settings form as a draft', async () => {
      await request(app)
        .put(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .send({ ...validBody, settingsCompleted: true })
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_NO_CONTENT);

      await request(app)
        .put(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .send(validBody)
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_CONFLICT);
    });

    test('should update the plan settings', async () => {
      await request(app)
        .put(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .send(validBody)
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_NO_CONTENT);

      const res = await request(app)
        .get(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body).toStrictEqual(validBody);

      await expect(
        programmingSubPlanRepository.findUnique(
          DAOAVolailleInProgressSubPlanFixture.id
        )
      ).resolves.toMatchObject({
        stages: validBody.stages,
        stagesManaged: false
      });
    });

    test('should create a new technical instruction and link it to the plan', async () => {
      const previousTechnicalInstruction = genDocument({
        kind: 'TechnicalInstruction',
        createdBy: NationalCoordinator.id,
        year: undefined,
        programmingPlanIds: [
          DAOAInProgressProgrammingPlanFixture.id,
          PPVInProgressProgrammingPlanFixture.id
        ]
      });
      await documentRepository.insert(previousTechnicalInstruction);
      const technicalInstruction = {
        id: crypto.randomUUID(),
        filename: 'it.pdf'
      };

      await request(app)
        .put(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .send({ ...validBody, technicalInstruction })
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_NO_CONTENT);

      const res = await request(app)
        .get(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body.technicalInstruction).toEqual(technicalInstruction);
      await expect(
        documentRepository.findUnique(technicalInstruction.id)
      ).resolves.toMatchObject({
        kind: 'TechnicalInstruction',
        name: `Instruction technique ${DAOAInProgressProgrammingPlanFixture.title} ${DAOAInProgressProgrammingPlanFixture.year}`,
        createdBy: AdminFixture.id,
        programmingPlanIds: [DAOAInProgressProgrammingPlanFixture.id]
      });
      await expect(
        documentRepository.findUnique(previousTechnicalInstruction.id)
      ).resolves.toMatchObject({
        programmingPlanIds: [PPVInProgressProgrammingPlanFixture.id]
      });

      await request(app)
        .put(testRoute(DAOAInProgressProgrammingPlanFixture.id))
        .send({
          ...validBody,
          technicalInstruction: {
            id: previousTechnicalInstruction.id,
            filename: previousTechnicalInstruction.filename
          }
        })
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_NO_CONTENT);

      await expect(
        documentRepository.findUnique(technicalInstruction.id)
      ).resolves.toMatchObject({ programmingPlanIds: [] });
      await expect(
        documentRepository.findUnique(previousTechnicalInstruction.id)
      ).resolves.toMatchObject({
        programmingPlanIds: expect.arrayContaining([
          DAOAInProgressProgrammingPlanFixture.id,
          PPVInProgressProgrammingPlanFixture.id
        ])
      });

      await Documents()
        .delete()
        .whereIn('id', [
          technicalInstruction.id,
          previousTechnicalInstruction.id
        ]);
    });
  });

  describe('/programming-plans/:programmingPlanId/sub-plans/:programmingSubPlanId/settings', () => {
    const testRoute = (
      programmingPlanId: string,
      programmingSubPlanId: string
    ) =>
      `/api/programming-plans/${programmingPlanId}/sub-plans/${programmingSubPlanId}/settings`;

    const daoaVolailleRoute = testRoute(
      DAOAInProgressProgrammingPlanFixture.id,
      DAOAVolailleInProgressSubPlanFixture.id
    );

    const validBody = {
      ...emptyProgrammingPlanSettings(true),
      stages: [
        { stage: 'TRANSFORMATION', subStages: [] }
      ] satisfies SubPlanStages,
      settingsCompleted: false,
      matrices: {
        operator: 'And',
        items: [
          { matrixKind: 'A01SN' as MatrixKind, matrices: [] },
          {
            matrixKind: 'A01QX' as MatrixKind,
            matrices: ['A01XF#F28.A0C0S' as Matrix]
          }
        ]
      } satisfies SubPlanMatrices,
      context: 'Control' as const,
      fields: []
    };

    beforeAll(async () => {
      await newKysely2
        .insertInto('sacha_contexts')
        .values(
          ['PR17_2026_RPDA_PVOL', 'PR17_2027_RPDA_PVOL'].map((sigle) => ({
            sigle: sigle as SachaContextSigle,
            libelle: 'Plan de surveillance résidus de pesticides volaille'
          }))
        )
        .onConflict((oc) => oc.column('sigle').doNothing())
        .execute();
    });

    afterEach(resetDaoaInProgressSettings);

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .get(daoaVolailleRoute)
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
      await request(app)
        .put(daoaVolailleRoute)
        .send(validBody)
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should fail if the user does not have the permission', async () => {
      await request(app)
        .get(daoaVolailleRoute)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
      await request(app)
        .put(daoaVolailleRoute)
        .send(validBody)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should let a national coordinator read but not update a sub-plan they do not own', async () => {
      await request(app)
        .get(daoaVolailleRoute)
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_OK);
      await request(app)
        .put(daoaVolailleRoute)
        .send(validBody)
        .use(tokenProvider(NationalCoordinator))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should let only an administrator change the sub-plan number', async () => {
      await request(app)
        .put(daoaVolailleRoute)
        .send({ ...validBody, subPlanNumber: 'M09' })
        .use(tokenProvider(NationalCoordinatorDaoaFixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should change the sub-plan number', async () => {
      const before = await request(app)
        .get(daoaVolailleRoute)
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_OK);

      await request(app)
        .put(daoaVolailleRoute)
        .send({ ...before.body, subPlanNumber: 'M09' })
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_NO_CONTENT);

      await expect(
        programmingSubPlanRepository.findUnique(
          DAOAVolailleInProgressSubPlanFixture.id
        )
      ).resolves.toMatchObject({ subPlanNumber: 'M09' });
    });

    test('should let only an administrator change the SIGAL context', async () => {
      await request(app)
        .put(daoaVolailleRoute)
        .send({ ...validBody, sachaContextSigle: 'PR17_2026_RPDA_PBOV' })
        .use(tokenProvider(NationalCoordinatorDaoaFixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should refuse a SIGAL context unknown or frozen in the referential', async () => {
      const before = await request(app)
        .get(daoaVolailleRoute)
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_OK);

      await request(app)
        .put(daoaVolailleRoute)
        .send({ ...before.body, sachaContextSigle: 'PR17_2027_INCONNU' })
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_BAD_REQUEST);
    });

    test('should change the SIGAL context', async () => {
      const before = await request(app)
        .get(daoaVolailleRoute)
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_OK);

      await request(app)
        .put(daoaVolailleRoute)
        .send({ ...before.body, sachaContextSigle: ' PR17_2027_RPDA_PVOL ' })
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_NO_CONTENT);

      await expect(
        programmingSubPlanRepository.findUnique(
          DAOAVolailleInProgressSubPlanFixture.id
        )
      ).resolves.toMatchObject({ sachaContextSigle: 'PR17_2027_RPDA_PVOL' });
    });

    test('should get a valid body', async () => {
      await request(app)
        .put(daoaVolailleRoute)
        .send({ ...validBody, stages: ['INVALID'] })
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_BAD_REQUEST);
    });

    test('should fail if the sub-plan does not belong to the programming plan', async () => {
      const foreignRoute = testRoute(
        DAOAInProgressProgrammingPlanFixture.id,
        PPVInProgressSubPlanFixture.id
      );

      await request(app)
        .get(foreignRoute)
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_NOT_FOUND);
      await request(app)
        .put(foreignRoute)
        .send(validBody)
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_NOT_FOUND);
    });

    test('should fail to inherit a setting the plan does not manage', async () => {
      await request(app)
        .put(daoaVolailleRoute)
        .send({ ...validBody, stagesManaged: false })
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_CONFLICT);
    });

    test('should refuse to resume a completed settings form as a draft', async () => {
      const body = (
        await request(app)
          .get(daoaVolailleRoute)
          .use(tokenProvider(AdminFixture))
          .expect(constants.HTTP_STATUS_OK)
      ).body;

      await request(app)
        .put(daoaVolailleRoute)
        .send({
          ...body,
          echantillons: [
            {
              ...defaultProgrammingPlanSample,
              substanceKinds: body.substanceKinds
            }
          ],
          settingsCompleted: true
        })
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_NO_CONTENT);

      await request(app)
        .put(daoaVolailleRoute)
        .send(body)
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_CONFLICT);
    });

    test('should return the whole settings form, sampler descriptors included', async () => {
      const res = await request(app)
        .get(daoaVolailleRoute)
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body).toMatchObject({
        stages: DAOAVolailleInProgressSubPlanFixture.stages,
        stagesManaged: true,
        settingsCompleted: false,
        fields: DAOAVolailleFieldConfigs.map(() => ({
          inheritance: 'Own',
          managedAtPlanLevel: false
        }))
      });
    });

    test('should update the sub-plan settings and leave its form untouched when written back', async () => {
      const before = await request(app)
        .get(daoaVolailleRoute)
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_OK);

      await request(app)
        .put(daoaVolailleRoute)
        .send({ ...before.body, ...validBody, fields: before.body.fields })
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_NO_CONTENT);

      const after = await request(app)
        .get(daoaVolailleRoute)
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_OK);

      expect(after.body).toStrictEqual({
        ...validBody,
        fields: before.body.fields
      });
      await expect(
        programmingSubPlanRepository.findUnique(
          DAOAVolailleInProgressSubPlanFixture.id
        )
      ).resolves.toMatchObject({
        stages: validBody.stages,
        stagesManaged: true,
        matrices: validBody.matrices
      });
    });
  });

  describe('POST /programming-plans', () => {
    const testRoute = '/api/programming-plans';
    const createdPlanIds: ProgrammingPlanId[] = [];

    afterEach(async () => {
      for (const id of createdPlanIds.splice(0)) {
        await programmingPlanRepository.deleteOne(id);
      }
    });

    const createPlan = async (user: UserRefined, title: string) => {
      const res = await request(app)
        .post(testRoute)
        .send({ domainId: PesticideResidueDomainId, title })
        .use(tokenProvider(user))
        .expect(constants.HTTP_STATUS_CREATED);
      createdPlanIds.push(res.body.id);
      return res.body;
    };

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .post(testRoute)
        .send({ domainId: PesticideResidueDomainId, title: 'Nouveau plan' })
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should fail if the user does not have the permission', async () => {
      await request(app)
        .post(testRoute)
        .send({ domainId: PesticideResidueDomainId, title: 'Nouveau plan' })
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should create an empty plan in the domain, coordinated by its national coordinator creator', async () => {
      const body = await createPlan(NationalCoordinator, '  Nouveau plan  ');

      expect(body).toMatchObject({
        domainId: PesticideResidueDomainId,
        year: new Date().getFullYear(),
        title: 'Nouveau plan',
        subPlans: [],
        settingsCompleted: false,
        createdBy: NationalCoordinator.id,
        nationalStatus: { status: 'InProgress' },
        nationalCoordinators: [
          expect.objectContaining({ id: NationalCoordinator.id })
        ]
      });
      expect(body.regionalStatus).toHaveLength(RegionList.length);
      expect(
        body.regionalStatus.every(
          ({ status }: { status: ProgrammingPlanStatus }) =>
            status === 'InProgress'
        )
      ).toBe(true);
    });

    test('should create a plan without national coordinator when the creator is an administrator', async () => {
      const body = await createPlan(AdminFixture, 'Plan administrateur');

      expect(body).toMatchObject({
        createdBy: AdminFixture.id,
        nationalCoordinators: []
      });
    });
  });

  describe('POST /programming-plans/:programmingPlanId/sub-plans', () => {
    const subPlansRoute = (programmingPlanId: string) =>
      `/api/programming-plans/${programmingPlanId}/sub-plans`;

    const genPlan = (launchedAt: Date | null, subPlanNumber = 'PPV01') => {
      const planId = programmingPlanIdValidator.parse(crypto.randomUUID());
      return genDeletableProgrammingPlanDB({
        id: planId,
        stagesManaged: true,
        subPlans: [
          genProgrammingSubPlan({
            programmingPlanId: planId,
            subPlanNumber,
            stagesManaged: false,
            settingsCompleted: false
          })
        ],
        launchedAt,
        launchedBy: launchedAt && NationalCoordinator.id
      });
    };

    const localPrescriptionsOf = (programmingSubPlanId: ProgrammingSubPlanId) =>
      newKysely2
        .selectFrom('prescriptions')
        .innerJoin(
          'local_prescriptions',
          'local_prescriptions.prescription_id',
          'prescriptions.id'
        )
        .select([
          'prescriptions.sample_count as prescription_sample_count',
          'local_prescriptions.region',
          'local_prescriptions.department',
          'local_prescriptions.company_siret',
          'local_prescriptions.sample_count'
        ])
        .where(
          'prescriptions.programming_sub_plan_id',
          '=',
          programmingSubPlanId
        )
        .orderBy('region', 'asc')
        .execute();

    let inProgressPlan: ProgrammingPlanDBChecked;
    let inProgressDAOAPlan: ProgrammingPlanDBChecked;
    let launchedPlan: ProgrammingPlanDBChecked;

    beforeEach(async () => {
      inProgressPlan = genPlan(null);
      inProgressDAOAPlan = genPlan(null, 'ALAN1');
      launchedPlan = genPlan(new Date('2026-03-01'));
      await programmingPlanRepository.insert(inProgressPlan);
      await programmingPlanRepository.insert(inProgressDAOAPlan);
      await programmingPlanRepository.insert(launchedPlan);
    });

    afterEach(async () => {
      await programmingPlanRepository.deleteOne(inProgressPlan.id);
      await programmingPlanRepository.deleteOne(inProgressDAOAPlan.id);
      await programmingPlanRepository.deleteOne(launchedPlan.id);
    });

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .post(subPlansRoute(inProgressPlan.id))
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should fail if the user does not have the permission', async () => {
      await request(app)
        .post(subPlansRoute(inProgressPlan.id))
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should fail if the user does not coordinate the plan', async () => {
      const tested = await request(app)
        .post(subPlansRoute(inProgressPlan.id))
        .use(
          tokenProvider({
            ...NationalCoordinator,
            id: NationalCoordinatorAlanId
          })
        );
      expect(tested.statusCode, JSON.stringify(tested.body)).toBe(
        constants.HTTP_STATUS_FORBIDDEN
      );
    });

    test('should fail if the campaign is launched', async () => {
      await request(app)
        .post(subPlansRoute(launchedPlan.id))
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should create an empty sub-plan numbered after the last one, managing what the plan does not', async () => {
      const res = await request(app)
        .post(subPlansRoute(inProgressPlan.id))
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_CREATED);

      expect(res.body).toMatchObject({
        programmingPlanId: inProgressPlan.id,
        subPlanNumber: 'PPV02',
        settingsCompleted: false
      });

      await expect(
        newKysely2
          .selectFrom('programming_sub_plans_raw')
          .select([
            'stages',
            'stages_managed',
            'substance_kinds',
            'substance_kinds_managed'
          ])
          .where('id', '=', res.body.id)
          .executeTakeFirst()
      ).resolves.toEqual({
        stages: null,
        stages_managed: false,
        substance_kinds: null,
        substance_kinds_managed: true
      });
    });

    test('should give a PPV sub-plan an empty prescription in each region', async () => {
      const res = await request(app)
        .post(subPlansRoute(inProgressPlan.id))
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_CREATED);

      const localPrescriptions = await localPrescriptionsOf(res.body.id);

      expect(localPrescriptions).toHaveLength(RegionList.length);
      expect(localPrescriptions).toEqual(
        expect.arrayContaining(
          RegionList.map((region) => ({
            prescription_sample_count: 0,
            region,
            department: 'None',
            company_siret: 'None',
            sample_count: 0
          }))
        )
      );
    });

    test('should give a non PPV sub-plan an empty prescription in each region and each department', async () => {
      const res = await request(app)
        .post(subPlansRoute(inProgressDAOAPlan.id))
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_CREATED);

      expect(res.body.subPlanNumber).toBe('ALAN2');

      const departmentRows = RegionList.flatMap((region) =>
        Regions[region].departments.map((department) => ({
          prescription_sample_count: 0,
          region,
          department,
          company_siret: 'None',
          sample_count: 0
        }))
      );
      const localPrescriptions = await localPrescriptionsOf(res.body.id);

      expect(localPrescriptions).toHaveLength(
        RegionList.length + departmentRows.length
      );
      expect(localPrescriptions).toEqual(
        expect.arrayContaining(departmentRows)
      );
    });
  });

  describe('DELETE /programming-plans/:programmingPlanId', () => {
    const planRoute = (programmingPlanId: string) =>
      `/api/programming-plans/${programmingPlanId}`;

    let deletablePlan: ProgrammingPlanDBChecked;

    beforeEach(async () => {
      deletablePlan = genDeletableProgrammingPlanDB();
      await programmingPlanRepository.insert(deletablePlan);
      await prescriptionRepository.insertEmpty(deletablePlan.subPlans[0]);
      await newKysely2
        .insertInto('laboratory_agreements')
        .values({
          programming_sub_plan_id: deletablePlan.subPlans[0].id,
          laboratory_id: LaboratoryFixture.id,
          substance_kind: 'Mono',
          reference_laboratory: false,
          detection_analysis: true,
          confirmation_analysis: false
        })
        .execute();
    });

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .delete(planRoute(deletablePlan.id))
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should fail if the user does not have the permission', async () => {
      await request(app)
        .delete(planRoute(deletablePlan.id))
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should fail if the user does not coordinate the plan', async () => {
      const tested = await request(app)
        .delete(planRoute(deletablePlan.id))
        .use(
          tokenProvider({
            ...NationalCoordinator,
            id: NationalCoordinatorAlanId
          })
        );
      expect(tested.statusCode, JSON.stringify(tested.body)).toBe(
        constants.HTTP_STATUS_FORBIDDEN
      );
    });

    test('should refuse to delete a plan carrying echantillons', async () => {
      const res = await request(app)
        .delete(planRoute(DAOAInProgressProgrammingPlanFixture.id))
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_CONFLICT);

      expect(res.body.message).toContain('des prélèvements y sont rattachés');

      await expect(
        programmingPlanRepository.findUnique(
          DAOAInProgressProgrammingPlanFixture.id
        )
      ).resolves.toBeDefined();
    });

    test('should delete the plan along with its sub-plans, their prescriptions and their laboratory agreements', async () => {
      await request(app)
        .delete(planRoute(deletablePlan.id))
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_NO_CONTENT);

      await expect(
        programmingPlanRepository.findUnique(deletablePlan.id)
      ).resolves.toBeUndefined();
      await expect(
        programmingSubPlanRepository.findUnique(deletablePlan.subPlans[0].id)
      ).resolves.toBeUndefined();
      await expect(
        newKysely2
          .selectFrom('laboratory_agreements')
          .selectAll()
          .where('programming_sub_plan_id', '=', deletablePlan.subPlans[0].id)
          .execute()
      ).resolves.toEqual([]);
      await expect(
        newKysely2
          .selectFrom('prescriptions')
          .selectAll()
          .where('programming_sub_plan_id', '=', deletablePlan.subPlans[0].id)
          .execute()
      ).resolves.toEqual([]);
    });
  });

  describe('DELETE /programming-plans/:programmingPlanId/sub-plans/:programmingSubPlanId', () => {
    const subPlanRoute = (
      programmingPlanId: string,
      programmingSubPlanId: string
    ) =>
      `/api/programming-plans/${programmingPlanId}/sub-plans/${programmingSubPlanId}`;

    let deletablePlan: ProgrammingPlanDBChecked;

    beforeEach(async () => {
      const planId = programmingPlanIdValidator.parse(crypto.randomUUID());

      deletablePlan = genDeletableProgrammingPlanDB({
        id: planId,
        subPlans: [
          genProgrammingSubPlan({
            programmingPlanId: planId,
            subPlanNumber: 'TEST1',
            settingsCompleted: false
          }),
          genProgrammingSubPlan({
            programmingPlanId: planId,
            subPlanNumber: 'TEST2',
            settingsCompleted: false
          })
        ]
      });
      await programmingPlanRepository.insert(deletablePlan);
      await prescriptionRepository.insertEmpty(deletablePlan.subPlans[0]);
    });

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .delete(subPlanRoute(deletablePlan.id, deletablePlan.subPlans[0].id))
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should fail if the user does not have the permission', async () => {
      await request(app)
        .delete(subPlanRoute(deletablePlan.id, deletablePlan.subPlans[0].id))
        .use(tokenProvider(RegionalCoordinator))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should fail if the user does not coordinate the plan', async () => {
      const tested = await request(app)
        .delete(subPlanRoute(deletablePlan.id, deletablePlan.subPlans[0].id))
        .use(
          tokenProvider({
            ...NationalCoordinator,
            id: NationalCoordinatorAlanId
          })
        );
      expect(tested.statusCode, JSON.stringify(tested.body)).toBe(
        constants.HTTP_STATUS_FORBIDDEN
      );
    });

    test('should delete the sub-plan with its prescription and leave the plan with its other sub-plans', async () => {
      await request(app)
        .delete(subPlanRoute(deletablePlan.id, deletablePlan.subPlans[0].id))
        .use(tokenProvider(AdminFixture))
        .expect(constants.HTTP_STATUS_NO_CONTENT);

      await expect(
        programmingSubPlanRepository.findUnique(deletablePlan.subPlans[0].id)
      ).resolves.toBeUndefined();
      await expect(
        programmingPlanRepository.findUnique(deletablePlan.id)
      ).resolves.toMatchObject({
        subPlans: [{ id: deletablePlan.subPlans[1].id }]
      });
      await expect(
        newKysely2
          .selectFrom('prescriptions')
          .selectAll()
          .where('programming_sub_plan_id', '=', deletablePlan.subPlans[0].id)
          .execute()
      ).resolves.toEqual([]);
    });
  });
});
