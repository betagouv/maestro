import { constants } from 'node:http2';
import { fakerFR } from '@faker-js/faker';
import { addDays, format } from 'date-fns';
import { omit } from 'lodash-es';
import { type Region, Regions } from 'maestro-shared/referential/Region';
import type { MatrixKind } from 'maestro-shared/schema/Matrix/MatrixReferential';
import { ProgrammingSubPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import {
  DummyLaboratoryIds,
  type UserRefined
} from 'maestro-shared/schema/User/User';
import { genPartialAnalysis } from 'maestro-shared/test/analysisFixtures';
import {
  CompanyFixture,
  SlaughterhouseCompanyFixture1
} from 'maestro-shared/test/companyFixtures';
import { LaboratoryFixture } from 'maestro-shared/test/laboratoryFixtures';
import {
  genLocalPrescription,
  genPrescription,
  PrescriptionFixture
} from 'maestro-shared/test/prescriptionFixtures';
import {
  DAOAInProgressBovinSubPlanId,
  DAOAInProgressProgrammingPlanFixture,
  DAOAInProgressVolailleSubPlanId,
  genProgrammingSubPlan,
  PPVInProgressProgrammingPlanFixture,
  PPVSubmittedProgrammingPlanFixture,
  PPVValidatedProgrammingPlanFixture,
  PPVValidatedSubPlanFixture
} from 'maestro-shared/test/programmingPlanFixtures';
import {
  genCreatedPartialSample,
  genSampleContextData,
  genSampleItem,
  Sample2Fixture,
  Sample11Fixture,
  Sample12Fixture,
  Sample13Fixture,
  SampleDAOA1Fixture
} from 'maestro-shared/test/sampleFixtures';
import {
  AdminFixture,
  genUser,
  LaboratoryOfficeUserFixture,
  LaboratoryUserFixture,
  NationalCoordinator,
  NationalObserver,
  RegionalCoordinator,
  RegionalObserver,
  Sampler1Fixture,
  Sampler2Fixture,
  SamplerDaoaFixture
} from 'maestro-shared/test/userFixtures';
import { expectArrayToContainElements } from 'maestro-shared/test/utils';
import { toMaestroDate, withISOStringDates } from 'maestro-shared/utils/date';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { analysisRepository } from '../../repositories/analysisRepository';
import { kysely, newKysely2 } from '../../repositories/kysely';
import {
  formatLocalPrescription,
  LocalPrescriptions
} from '../../repositories/localPrescriptionRepository';
import { LocalPrescriptionSubstanceKindsLaboratories } from '../../repositories/localPrescriptionSubstanceKindLaboratoryRepository';
import { Prescriptions } from '../../repositories/prescriptionRepository';
import { ProgrammingPlansRawOld } from '../../repositories/programmingPlanRepository';
import { toProgrammingPlanSettingsRow } from '../../repositories/programmingPlanSettingsRow';
import { ProgrammingSubPlansRaw } from '../../repositories/programmingSubPlanRepository';
import { SampleItems } from '../../repositories/sampleItemRepository';
import {
  formatPartialSample,
  Samples
} from '../../repositories/sampleRepository';
import {
  UserCompanies,
  Users,
  userRepository
} from '../../repositories/userRepository';
import { createServer } from '../../server';
import {
  mockGenerateSampleSupportPDF,
  mockTchapSend,
  mockTriggerProcessing
} from '../../test/setupTests';
import {
  seedTestDepartments,
  TEST_LOGGED_SECRET,
  tokenProvider
} from '../../test/testUtils';

beforeAll(async () => {
  await seedTestDepartments();
});
describe('Sample router', () => {
  const { app } = createServer();

  const sample = genSampleContextData({
    programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
    sampler: RegionalCoordinator
  });

  describe('GET /samples/{sampleId}', () => {
    const testRoute = (sampleId: string) => `/api/samples/${sampleId}`;

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .get(testRoute(Sample11Fixture.id))
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should get a valid sample id', async () => {
      await request(app)
        .get(`${testRoute(fakerFR.string.alphanumeric(32))}`)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_BAD_REQUEST);
    });

    test('should fail if the sample does not exist', async () => {
      await request(app)
        .get(`${testRoute(crypto.randomUUID())}`)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_NOT_FOUND);
    });

    test('should fail if the sample does not belong to the user region for a regional user', async () => {
      const forbiddenRequestTest = async (user: UserRefined) =>
        request(app)
          .get(`${testRoute(Sample2Fixture.id)}`)
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_FORBIDDEN);

      await forbiddenRequestTest(Sampler1Fixture);
      await forbiddenRequestTest(RegionalCoordinator);
      await forbiddenRequestTest(RegionalObserver);
      await forbiddenRequestTest(LaboratoryUserFixture);
      await forbiddenRequestTest(LaboratoryOfficeUserFixture);
    });

    test('should get the sample', async () => {
      const successRequestTest = async (user: UserRefined) => {
        const res = await request(app)
          .get(`${testRoute(Sample11Fixture.id)}`)
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_OK);

        expect(res.body).toMatchObject(
          withISOStringDates({
            ...Sample11Fixture,
            createdAt: Sample11Fixture.createdAt,
            lastUpdatedAt: Sample11Fixture.lastUpdatedAt
          })
        );
      };

      await successRequestTest(Sampler1Fixture);
      await successRequestTest(RegionalCoordinator);
      await successRequestTest(RegionalObserver);
      await successRequestTest(NationalCoordinator);
      await successRequestTest(NationalObserver);
      await successRequestTest(AdminFixture);
    });
  });

  describe('GET /samples/{sampleId}/items/{itemNumber}/copy/{copyNumber}/document', () => {
    const testRoute = (
      sampleId: string,
      itemNumber: number,
      copyNumber: number
    ) =>
      `/api/samples/${sampleId}/items/${itemNumber}/copy/${copyNumber}/document`;

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .get(testRoute(Sample11Fixture.id, 1, 1))
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should get a valid sample id', async () => {
      await request(app)
        .get(`${testRoute(fakerFR.string.alphanumeric(32), 1, 1)}`)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_BAD_REQUEST);
    });

    test('should fail if the sample does not exist', async () => {
      await request(app)
        .get(`${testRoute(crypto.randomUUID(), 1, 1)}`)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_NOT_FOUND);
    });

    test('should fail if the sample does not belong to the user region', async () => {
      const forbiddenRequestTest = async (user: UserRefined) =>
        request(app)
          .get(`${testRoute(Sample2Fixture.id, 1, 1)}`)
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_FORBIDDEN);

      await forbiddenRequestTest(Sampler1Fixture);
      await forbiddenRequestTest(RegionalCoordinator);
      await forbiddenRequestTest(RegionalObserver);
      await forbiddenRequestTest(LaboratoryUserFixture);
      await forbiddenRequestTest(LaboratoryOfficeUserFixture);
    });

    test('should successfully get the document', async () => {
      const successRequestTest = async (user: UserRefined) => {
        const tested = await request(app)
          .get(`${testRoute(Sample11Fixture.id, 1, 1)}`)
          .use(tokenProvider(user));
        expect(tested.statusCode, JSON.stringify(tested.body)).toBe(
          constants.HTTP_STATUS_OK
        );
      };

      await successRequestTest(Sampler1Fixture);
      await successRequestTest(RegionalCoordinator);
      await successRequestTest(RegionalObserver);
      await successRequestTest(NationalCoordinator);
      await successRequestTest(NationalObserver);
      await successRequestTest(AdminFixture);

      expect(mockGenerateSampleSupportPDF).toHaveBeenCalledTimes(6);
    });
  });

  describe('GET /samples', () => {
    const testRoute = (params: Record<string, string>) =>
      `/api/samples?${new URLSearchParams(params).toString()}`;

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .get(testRoute({}))
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should find the samples with query parameters restricted to the user region', async () => {
      const successRequestTest = async (user: UserRefined) => {
        const res = await request(app)
          .get(
            testRoute({
              programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
              statuses: 'Sent'
            })
          )
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_OK);

        const expectedSamples = [
          expect.objectContaining({
            id: Sample13Fixture.id
          })
        ].map(withISOStringDates);
        expect(res.body).toHaveLength(expectedSamples.length);
        expectArrayToContainElements(res.body, expectedSamples);
      };

      await successRequestTest(Sampler1Fixture);
      await successRequestTest(RegionalCoordinator);
      await successRequestTest(RegionalObserver);
    });

    test('should find the samples with query parameters restricted to the user programming plan kinds', async () => {
      const res = await request(app)
        .get(testRoute({}))
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);

      const expectedSamples = [
        Sample11Fixture,
        Sample12Fixture,
        Sample13Fixture
      ]
        .map((sample) =>
          expect.objectContaining({
            id: sample.id
          })
        )
        .map(withISOStringDates);
      expect(res.body).toHaveLength(expectedSamples.length);
      expectArrayToContainElements(res.body, expectedSamples);
    });

    test('should find the samples with query parameters restricted to the daoa sampler company', async () => {
      const res = await request(app)
        .get(
          testRoute({
            programmingPlanId: DAOAInProgressProgrammingPlanFixture.id
          })
        )
        .use(tokenProvider(SamplerDaoaFixture))
        .expect(constants.HTTP_STATUS_OK);

      const expectedSamples = [
        expect.objectContaining({
          id: SampleDAOA1Fixture.id
        })
      ].map(withISOStringDates);
      expect(res.body).toHaveLength(expectedSamples.length);
      expectArrayToContainElements(res.body, expectedSamples);
    });

    test('should find national samples with a list of statuses', async () => {
      const successRequestTest = async (user: UserRefined) => {
        const res = await request(app)
          .get(
            testRoute({
              programmingPlanIds: PPVValidatedProgrammingPlanFixture.id,
              status: 'Sent,Draft'
            })
          )
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_OK);

        const expectedSamples = [
          {
            ...omit(Sample11Fixture, ['items']),
            createdAt: Sample11Fixture.createdAt,
            lastUpdatedAt: Sample11Fixture.lastUpdatedAt,
            documentIds: []
          },
          expect.objectContaining({
            id: Sample12Fixture.id
          }),
          expect.objectContaining({
            id: Sample2Fixture.id
          }),
          expect.objectContaining({
            id: Sample13Fixture.id
          })
        ].map(withISOStringDates);
        expect(res.body).toHaveLength(expectedSamples.length);
        expectArrayToContainElements(res.body, expectedSamples);
      };

      await successRequestTest(NationalCoordinator);
      await successRequestTest(NationalObserver);
      await successRequestTest(AdminFixture);
    });
  });

  describe('GET /samples/count', () => {
    const testRoute = (params: Record<string, string>) =>
      `/api/samples/count?${new URLSearchParams(params).toString()}`;

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .get(testRoute({}))
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should count the samples with query parameters restricted to the user region', async () => {
      const successRequestTest = async (user: UserRefined) => {
        const res = await request(app)
          .get(
            testRoute({
              programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
              statuses: 'Sent'
            })
          )
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_OK);

        expect(res.body).toMatchObject({ count: 1 });
      };

      await successRequestTest(Sampler1Fixture);
      await successRequestTest(RegionalCoordinator);
      await successRequestTest(RegionalObserver);
    });

    test('should count national samples with a list of statuses', async () => {
      const successRequestTest = async (user: UserRefined) => {
        const res = await request(app)
          .get(
            testRoute({
              programmingPlanIds: PPVValidatedProgrammingPlanFixture.id,
              status: 'Sent,Draft'
            })
          )
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_OK);

        expect(res.body).toMatchObject({ count: 4 });
      };

      await successRequestTest(NationalCoordinator);
      await successRequestTest(NationalObserver);
      await successRequestTest(AdminFixture);
    });
  });

  describe('POST /samples', () => {
    const testRoute = '/api/samples';

    const laterPlanIds = [
      PPVInProgressProgrammingPlanFixture.id,
      PPVSubmittedProgrammingPlanFixture.id
    ];

    beforeAll(async () => {
      await ProgrammingPlansRawOld()
        .whereIn('id', laterPlanIds)
        .update({ launchedAt: null, launchedBy: null });
    });

    afterAll(async () => {
      await ProgrammingPlansRawOld()
        .whereIn('id', laterPlanIds)
        .update({ launchedAt: new Date(), launchedBy: NationalCoordinator.id });
    });

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .post(testRoute)
        .send(genSampleContextData())
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should get a valid body', async () => {
      const badRequestTest = async (payload?: Record<string, unknown>) =>
        request(app)
          .post(testRoute)
          .send(payload)
          .use(tokenProvider(Sampler1Fixture))
          .expect(constants.HTTP_STATUS_BAD_REQUEST);

      await badRequestTest();
      await badRequestTest({ ...genSampleContextData(), resytalId: 123 });
      await badRequestTest({ ...genSampleContextData(), geolocation: '123' });
      await badRequestTest({
        ...genSampleContextData(),
        geolocation: {
          latitude: undefined
        }
      });
      const badRequest = await badRequestTest({
        ...genSampleContextData(),
        geolocation: {
          x: 0,
          y: 0
        }
      });
      expect(badRequest.text).toMatchInlineSnapshot(
        `"{"name":"BadCoordinatesError","message":"Coordonnées GPS incorrectes."}"`
      );

      await badRequestTest({
        ...genSampleContextData(),
        programmingPlanId: '123'
      });
      await badRequestTest({ ...genSampleContextData(), legalContext: '123' });
      await badRequestTest({
        ...genSampleContextData(),
        sampledDate: 'invalid-date'
      });
    });

    test('should fail if the user does not have the permission to create samples', async () => {
      const forbiddenRequestTest = async (user: UserRefined) =>
        request(app)
          .post(testRoute)
          .send(genSampleContextData())
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_FORBIDDEN);

      await forbiddenRequestTest(RegionalObserver);
      await forbiddenRequestTest(RegionalCoordinator);
      await forbiddenRequestTest(NationalCoordinator);
      await forbiddenRequestTest(NationalObserver);
      await forbiddenRequestTest(AdminFixture);
      await forbiddenRequestTest(LaboratoryUserFixture);
      await forbiddenRequestTest(LaboratoryOfficeUserFixture);
      const forbiddenRequest = await forbiddenRequestTest(Sampler2Fixture);
      expect(forbiddenRequest.text).toMatchInlineSnapshot(
        `"{"name":"BadDepartmentError","message":"Vous n'avez pas les droits dans le département Ardennes"}"`
      );
    });

    test('should fallback on the user department when the sample has no geolocation', async () => {
      const sampleId = crypto.randomUUID();
      const res = await request(app)
        .post(testRoute)
        .send({
          ...genSampleContextData({
            id: sampleId,
            programmingPlanId: DAOAInProgressProgrammingPlanFixture.id,
            programmingSubPlanId: DAOAInProgressBovinSubPlanId,
            sampler: SamplerDaoaFixture,
            geolocation: null
          })
        })
        .use(tokenProvider(SamplerDaoaFixture))
        .expect(constants.HTTP_STATUS_CREATED);

      expect(res.body).toMatchObject({
        department: SamplerDaoaFixture.department
      });

      await Samples().delete().where('id', sampleId);
    });

    test('should create a sample with incremental reference', async () => {
      const successRequestTest = async (
        user: UserRefined,
        expectedIncrement: string
      ) => {
        const sampleId = crypto.randomUUID();
        const res = await request(app)
          .post(testRoute)
          .send({
            ...sample,
            id: sampleId
          })
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_CREATED);

        expect(res.body).toMatchObject(
          withISOStringDates({
            ...sample,
            id: sampleId,
            createdAt: expect.any(String),
            sampler: {
              id: sample.sampler.id,
              name: sample.sampler.name
            },
            reference: `${Regions[user.region as Region].shortName}-${format(new Date(), 'yy')}-0000${expectedIncrement}`
          })
        );

        await expect(
          Samples().where({ id: res.body.id }).first()
        ).resolves.toBeDefined();
      };

      await successRequestTest(Sampler1Fixture, '1');
      await successRequestTest(Sampler1Fixture, '2');
    });
  });

  describe('PUT /samples/{sampleId}', () => {
    const testRoute = (sampleId: string) => `/api/samples/${sampleId}`;
    const specificMatrixSubPlan = genProgrammingSubPlan({
      ...PPVValidatedSubPlanFixture,
      id: ProgrammingSubPlanId.parse(crypto.randomUUID())
    });

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .put(`${testRoute(Sample11Fixture.id)}`)
        .send({})
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should get a valid sample id', async () => {
      await request(app)
        .put(`${testRoute(fakerFR.string.alphanumeric(32))}`)
        .send({})
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_BAD_REQUEST);
    });

    test('should fail if the sample does not exist', async () => {
      await request(app)
        .put(`${testRoute(crypto.randomUUID())}`)
        .send(genCreatedPartialSample())
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_NOT_FOUND);
    });

    test('should fail if the sample region does not match the user region', async () => {
      const forbiddenRequestTest = async (user: UserRefined) =>
        request(app)
          .put(`${testRoute(Sample2Fixture.id)}`)
          .send(Sample2Fixture)
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_FORBIDDEN);

      await forbiddenRequestTest(Sampler1Fixture);
      await forbiddenRequestTest(RegionalCoordinator);
    });

    test('should get a valid body', async () => {
      const badRequestTest = async (payload?: Record<string, unknown>) =>
        request(app)
          .put(`${testRoute(Sample11Fixture.id)}`)
          .send({ ...Sample11Fixture, ...payload })
          .use(tokenProvider(Sampler1Fixture))
          .expect(constants.HTTP_STATUS_BAD_REQUEST);

      await badRequestTest({
        matrices: [{ matrixKind: 'A00GY' as MatrixKind, matrix: 123 }]
      });
      await badRequestTest({
        items: [
          {
            ...genSampleItem({
              sampleId: Sample11Fixture.id,
              copyNumber: 1
            }),
            quantity: '123'
          }
        ]
      });
      await badRequestTest({
        items: [
          {
            ...genSampleItem({
              sampleId: Sample11Fixture.id,
              copyNumber: 1
            }),
            quantityUnit: 123
          }
        ]
      });
      const badRequest = await badRequestTest({
        ...genSampleContextData(),
        geolocation: {
          x: 0,
          y: 0
        }
      });
      expect(badRequest.text).toMatchInlineSnapshot(
        `"{"name":"BadCoordinatesError","message":"Coordonnées GPS incorrectes."}"`
      );
    });

    const validBody = {
      ...Sample11Fixture,
      matrices: [{ matrixKind: 'A00GY' as MatrixKind, matrix: 'A00HF' }],
      items: [
        genSampleItem({
          sampleId: Sample11Fixture.id,
          copyNumber: 1
        })
      ]
    };

    test('should fail if the user does not have the permission to update samples', async () => {
      const forbiddenRequestTest = async (user: UserRefined) =>
        request(app)
          .put(`${testRoute(Sample11Fixture.id)}`)
          .send(Sample11Fixture)
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_FORBIDDEN);

      await forbiddenRequestTest(RegionalObserver);
      await forbiddenRequestTest(RegionalCoordinator);
      await forbiddenRequestTest(NationalObserver);
      await forbiddenRequestTest(NationalCoordinator);
      await forbiddenRequestTest(AdminFixture);
    });

    test('should update a partial sample', async () => {
      const successRequestTest = async (user: UserRefined) => {
        const res = await request(app)
          .put(`${testRoute(Sample11Fixture.id)}`)
          .send(validBody)
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_OK);

        expect(res.body).toMatchObject(
          withISOStringDates({
            ...Sample11Fixture,
            createdAt: Sample11Fixture.createdAt,
            lastUpdatedAt: expect.any(String),
            matrices: validBody.matrices,
            items: validBody.items.map((item) => ({
              ...item,
              laboratoryId: LaboratoryFixture.id
            })),
            prescriptionId: PrescriptionFixture.id,
            monoSubstances: ['RF-1020-001-PPP'],
            multiSubstances: []
          })
        );

        await expect(
          Samples().where({ id: Sample11Fixture.id }).first()
        ).resolves.toMatchObject({ matrices: validBody.matrices });

        await expect(
          SampleItems()
            .where({ sampleId: Sample11Fixture.id, copyNumber: 1 })
            .first()
        ).resolves.toBeDefined();
      };

      await successRequestTest(Sampler1Fixture);
    });

    test('should create the sample items from the sub-plan samples settings when reaching the items step', async () => {
      const res = await request(app)
        .put(`${testRoute(Sample11Fixture.id)}`)
        .send({ ...Sample11Fixture, step: 'DraftItems', items: [] })
        .use(tokenProvider(Sampler1Fixture));

      expect(res.statusCode, JSON.stringify(res.body)).toBe(
        constants.HTTP_STATUS_OK
      );

      const expectedItems = [
        {
          sampleId: Sample11Fixture.id,
          itemNumber: 1,
          copyNumber: 1,
          recipientKind: 'Laboratory',
          substanceKinds: ['Mono', 'Multi'],
          laboratoryId: LaboratoryFixture.id
        }
      ];
      expect(res.body.items).toStrictEqual(expectedItems);
      await expect(
        SampleItems().where({ sampleId: Sample11Fixture.id })
      ).resolves.toMatchObject(expectedItems);
    });

    test('should derive prescriptionId from the sample sub-plan', async () => {
      const prescription = genPrescription({
        programmingSubPlanId: specificMatrixSubPlan.id
      });
      await ProgrammingSubPlansRaw().insert(
        toProgrammingPlanSettingsRow(specificMatrixSubPlan)
      );
      await Prescriptions().insert(prescription);

      const sampleId = crypto.randomUUID();
      const sample = genCreatedPartialSample({
        id: sampleId,
        sampler: Sampler1Fixture,
        region: Sample11Fixture.region,
        department: Sample11Fixture.department,
        programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
        programmingSubPlanId: specificMatrixSubPlan.id,
        context: 'Control',
        company: CompanyFixture
      });
      await Samples().insert(formatPartialSample(sample));

      const res = await request(app)
        .put(testRoute(sampleId))
        .send(sample)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body).toMatchObject({
        prescriptionId: prescription.id
      });

      await Samples().where({ id: sampleId }).delete();
      await Prescriptions().where({ id: prescription.id }).delete();
      await ProgrammingSubPlansRaw()
        .where({ id: specificMatrixSubPlan.id })
        .delete();
    });

    test('should update the laboratory from the local prescription when the sub-plan changes', async () => {
      const newLaboratoryId = DummyLaboratoryIds[0];
      const prescription = genPrescription({
        programmingSubPlanId: specificMatrixSubPlan.id
      });
      const localPrescription = genLocalPrescription({
        prescriptionId: prescription.id,
        region: Sample11Fixture.region
      });
      await ProgrammingSubPlansRaw().insert(
        toProgrammingPlanSettingsRow(specificMatrixSubPlan)
      );
      await Prescriptions().insert(prescription);
      await LocalPrescriptions().insert(
        omit(formatLocalPrescription(localPrescription), [
          'substanceKindsLaboratories',
          'realizedSampleCount',
          'notAdmissibleSampleCount',
          'inProgressSampleCount'
        ])
      );
      await LocalPrescriptionSubstanceKindsLaboratories().insert(
        (['Mono', 'Multi'] as const).map((substanceKind) => ({
          prescriptionId: prescription.id,
          region: localPrescription.region,
          department: 'None',
          substanceKind,
          laboratoryId: newLaboratoryId
        }))
      );

      const sampleId = crypto.randomUUID();
      const sample = genCreatedPartialSample({
        id: sampleId,
        reference: 'GS-08-24-999-A',
        sampler: Sampler1Fixture,
        region: Sample11Fixture.region,
        department: Sample11Fixture.department,
        programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
        context: 'Control',
        prescriptionId: PrescriptionFixture.id,
        company: CompanyFixture
      });
      const sampleItem = genSampleItem({
        sampleId,
        itemNumber: 1,
        copyNumber: 1,
        quantity: 42,
        sealId: '654321',
        substanceKinds: ['Mono', 'Multi'],
        laboratoryId: LaboratoryFixture.id
      });
      await Samples().insert(formatPartialSample(sample));
      await SampleItems().insert(sampleItem);

      await request(app)
        .put(testRoute(sampleId))
        .send({
          ...sample,
          programmingSubPlanId: specificMatrixSubPlan.id,
          items: [sampleItem]
        })
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);

      await expect(
        SampleItems().where({ sampleId, itemNumber: 1, copyNumber: 1 }).first()
      ).resolves.toMatchObject({
        laboratoryId: newLaboratoryId,
        quantity: sampleItem.quantity,
        sealId: sampleItem.sealId
      });

      await Samples().where({ id: sampleId }).delete();
      await Prescriptions().where({ id: prescription.id }).delete();
      await ProgrammingSubPlansRaw()
        .where({ id: specificMatrixSubPlan.id })
        .delete();
    });

    test('should be forbidden to send a sample with sampleAt in the future', async () => {
      await Samples()
        .where({
          id: Sample11Fixture.id
        })
        .update({
          step: 'Submitted',
          ownerAgreement: true,
          sentAt: null
        });

      await request(app)
        .put(`${testRoute(Sample11Fixture.id)}`)
        .send({
          ...Sample11Fixture,
          step: 'Sent',
          sampledDate: toMaestroDate(addDays(new Date(), 1))
        })
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should be forbidden to send a DAOA_BOVIN sample without seizure', async () => {
      const sampleId = crypto.randomUUID();
      const sample = genCreatedPartialSample({
        id: sampleId,
        sampler: SamplerDaoaFixture,
        programmingPlanId: DAOAInProgressProgrammingPlanFixture.id,
        region: SamplerDaoaFixture.region,
        department: SamplerDaoaFixture.department,
        company: SlaughterhouseCompanyFixture1,
        step: 'Submitted',
        ownerAgreement: true,
        matrices: [{ matrixKind: 'A0C0Z' as MatrixKind, matrix: 'A0BAV' }],
        programmingSubPlanId: DAOAInProgressBovinSubPlanId,
        geolocation: { x: 46.642117, y: -0.734475 },
        specificData: {
          killingCode: '1234',
          sampling: 'Aléatoire',
          animalUniqueIdentifier: 'FR1234567890',
          animalKind: 'TYPEA1',
          sex: 'SEX1',
          ageInMonths: 24,
          productionKind: 'PROD_1',
          outdoorAccess: 'PAT1'
        }
      });
      await Samples().insert(formatPartialSample(sample));

      await request(app)
        .put(`${testRoute(sampleId)}`)
        .send({
          ...sample,
          step: 'Sent'
        })
        .use(tokenProvider(SamplerDaoaFixture))
        .expect(constants.HTTP_STATUS_BAD_REQUEST);
    });

    test('should be forbidden to move a DAOA_BOVIN sample to DraftItems with incomplete specificData', async () => {
      const sampleId = crypto.randomUUID();
      const sample = genCreatedPartialSample({
        id: sampleId,
        sampler: SamplerDaoaFixture,
        programmingPlanId: DAOAInProgressProgrammingPlanFixture.id,
        region: SamplerDaoaFixture.region,
        department: SamplerDaoaFixture.department,
        company: SlaughterhouseCompanyFixture1,
        step: 'Draft',
        matrices: [{ matrixKind: 'A0C0Z' as MatrixKind, matrix: 'A0BAV' }],
        programmingSubPlanId: DAOAInProgressBovinSubPlanId,
        geolocation: { x: 46.642117, y: -0.734475 }
      });
      await Samples().insert(formatPartialSample(sample));

      await request(app)
        .put(`${testRoute(sampleId)}`)
        .send({
          ...sample,
          step: 'DraftItems'
        })
        .use(tokenProvider(SamplerDaoaFixture))
        .expect(constants.HTTP_STATUS_BAD_REQUEST);
    });

    test('should update the sample send date when sending the sample', async () => {
      const successRequestTest = async (user: UserRefined) => {
        await Samples()
          .where({
            id: Sample11Fixture.id
          })
          .update({
            step: 'Submitted',
            ownerAgreement: true,
            sentAt: null
          });

        const tested = await request(app)
          .put(`${testRoute(Sample11Fixture.id)}`)
          .send({
            ...Sample11Fixture,
            step: 'Sent'
          })
          .use(tokenProvider(user));

        expect(tested.statusCode, JSON.stringify(tested.body)).toBe(
          constants.HTTP_STATUS_OK
        );

        await expect(
          Samples()
            .where({
              id: Sample11Fixture.id
            })
            .first()
        ).resolves.toMatchObject({
          step: 'Sent',
          sentAt: expect.any(Date)
        });
      };

      await successRequestTest(Sampler1Fixture);
    });

    test('should trigger processor when sending a DAOA sample (Submitted → Sent)', async () => {
      await Samples()
        .where({ id: SampleDAOA1Fixture.id })
        .update({
          step: 'Submitted',
          matrices: JSON.stringify([
            { matrixKind: 'A0C0Z' as MatrixKind, matrix: 'A01GL' }
          ]),
          ownerAgreement: true,
          sentAt: null,
          programmingSubPlanId: DAOAInProgressVolailleSubPlanId
        });

      mockTriggerProcessing.mockClear();

      await request(app)
        .put(`${testRoute(SampleDAOA1Fixture.id)}`)
        .send({
          ...SampleDAOA1Fixture,
          step: 'Sent',
          programmingSubPlanId: DAOAInProgressVolailleSubPlanId,
          items: [
            {
              ...SampleDAOA1Fixture.items![0],
              laboratoryId: LaboratoryFixture.id
            }
          ],
          specificData: {
            ...SampleDAOA1Fixture.specificData,
            outdoorAccess: 'PAT1',
            breedingMethod: 'PROD_1',
            species: 'ESP7',
            ageInDays: 12,
            animalBatchIdentifier: 'id',
            sampling: 'Aléatoire'
          }
        })
        .use(tokenProvider(SamplerDaoaFixture))
        .expect(constants.HTTP_STATUS_OK);

      expect(mockTriggerProcessing).toHaveBeenCalledOnce();

      const daiRows = await kysely
        .selectFrom('analysisDai')
        .innerJoin('analysis', 'analysisDai.analysisId', 'analysis.id')
        .where('analysis.sampleId', '=', SampleDAOA1Fixture.id)
        .selectAll('analysisDai')
        .execute();

      expect(daiRows.length).toBe(0);
    });

    test('should trigger processor when sending a PPV sample (Submitted → Sent)', async () => {
      await Samples().where({ id: Sample11Fixture.id }).update({
        step: 'Submitted',
        ownerAgreement: true,
        sentAt: null
      });

      mockTriggerProcessing.mockClear();

      const tested = await request(app)
        .put(`${testRoute(Sample11Fixture.id)}`)
        .send({
          ...Sample11Fixture,
          items: [],
          step: 'Sent'
        })
        .use(tokenProvider(Sampler1Fixture));

      expect(tested.statusCode, JSON.stringify(tested.body)).toBe(
        constants.HTTP_STATUS_OK
      );

      expect(mockTriggerProcessing).toHaveBeenCalledOnce();
      expect(mockTchapSend).not.toHaveBeenCalled();

      const daiRows = await newKysely2
        .selectFrom('analysis_dai')
        .innerJoin('analysis', 'analysis_dai.analysis_id', 'analysis.id')
        .where('analysis.sample_id', '=', Sample11Fixture.id)
        .selectAll('analysis_dai')
        .execute();

      expect(daiRows.length).toBe(0);
    });
  });

  describe('PUT /samples/{sampleId}/compliance', () => {
    const testRoute = (sampleId: string) =>
      `/api/samples/${sampleId}/compliance`;

    const complianceData = {
      compliance: 'Compliant' as const,
      notesOnCompliance: 'RAS'
    };

    const DepartmentalCoordinatorDaoa = genUser({
      roles: ['DepartmentalCoordinator'],
      region: SamplerDaoaFixture.region,
      department: SamplerDaoaFixture.department
    });

    beforeAll(async () => {
      const userToInsert = {
        ...DepartmentalCoordinatorDaoa,
        loggedSecrets: [TEST_LOGGED_SECRET]
      };
      await userRepository.insert(userToInsert);
    });

    afterAll(async () => {
      await UserCompanies()
        .delete()
        .where('userId', DepartmentalCoordinatorDaoa.id);
      await Users().delete().where('id', DepartmentalCoordinatorDaoa.id);
    });

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .put(testRoute(SampleDAOA1Fixture.id))
        .send(complianceData)
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should get a valid sample id', async () => {
      await request(app)
        .put(testRoute(fakerFR.string.alphanumeric(32)))
        .send(complianceData)
        .use(tokenProvider(SamplerDaoaFixture))
        .expect(constants.HTTP_STATUS_BAD_REQUEST);
    });

    test('should fail if the sample does not exist', async () => {
      await request(app)
        .put(testRoute(crypto.randomUUID()))
        .send(complianceData)
        .use(tokenProvider(SamplerDaoaFixture))
        .expect(constants.HTTP_STATUS_NOT_FOUND);
    });

    test('should fail if the sample does not belong to the user region', async () => {
      await request(app)
        .put(testRoute(SampleDAOA1Fixture.id))
        .send(complianceData)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should fail if the user does not have the permission to update samples', async () => {
      const forbiddenRequestTest = async (user: UserRefined) =>
        request(app)
          .put(testRoute(SampleDAOA1Fixture.id))
          .send(complianceData)
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_FORBIDDEN);

      await forbiddenRequestTest(RegionalObserver);
      await forbiddenRequestTest(RegionalCoordinator);
      await forbiddenRequestTest(NationalObserver);
      await forbiddenRequestTest(NationalCoordinator);
      await forbiddenRequestTest(AdminFixture);
      await forbiddenRequestTest(SamplerDaoaFixture);
    });

    test('should be forbidden for a PPV sample', async () => {
      await request(app)
        .put(testRoute(Sample13Fixture.id))
        .send(complianceData)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should update the compliance of a non-PPV sample', async () => {
      const res = await request(app)
        .put(testRoute(SampleDAOA1Fixture.id))
        .send(complianceData)
        .use(tokenProvider(DepartmentalCoordinatorDaoa))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body).toMatchObject(complianceData);

      await expect(
        Samples().where({ id: SampleDAOA1Fixture.id }).first()
      ).resolves.toMatchObject({
        compliance: complianceData.compliance,
        notesOnCompliance: complianceData.notesOnCompliance
      });
    });
  });

  describe('DELETE /samples/{sampleId}', () => {
    const testRoute = (sampleId: string) => `/api/samples/${sampleId}`;

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .delete(testRoute(Sample11Fixture.id))
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should get a valid sample id', async () => {
      await request(app)
        .delete(testRoute(fakerFR.string.alphanumeric(32)))
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_BAD_REQUEST);
    });

    test('should fail if the sample does not exist', async () => {
      await request(app)
        .delete(testRoute(crypto.randomUUID()))
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_NOT_FOUND);
    });

    test('should fail if the sample does not belong to the user region', async () => {
      await request(app)
        .delete(testRoute(Sample11Fixture.id))
        .use(tokenProvider(Sampler2Fixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should fail if the user does not have the permission to delete samples', async () => {
      const forbiddenRequestTest = async (user: UserRefined) =>
        request(app)
          .delete(testRoute(Sample11Fixture.id))
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_FORBIDDEN);

      await forbiddenRequestTest(RegionalObserver);
      await forbiddenRequestTest(RegionalCoordinator);
      await forbiddenRequestTest(NationalObserver);
      await forbiddenRequestTest(NationalCoordinator);
      await forbiddenRequestTest(AdminFixture);
    });

    test('should be forbidden to delete a sample that has been sent to the laboratory', async () => {
      await request(app)
        .delete(testRoute(Sample13Fixture.id))
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_FORBIDDEN);
    });

    test('should delete a sample that is submitted but not sent yet', async () => {
      const sampleId = crypto.randomUUID();
      await Samples().insert([
        formatPartialSample(
          genCreatedPartialSample({
            id: sampleId,
            sampler: Sampler1Fixture,
            region: Sampler1Fixture.region ?? undefined,
            programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
            company: CompanyFixture,
            step: 'Submitted',
            status: 'Submitted'
          })
        )
      ]);
      await SampleItems().insert(genSampleItem({ sampleId }));

      await request(app)
        .delete(testRoute(sampleId))
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_NO_CONTENT);

      await expect(
        Samples().where({ id: sampleId }).first()
      ).resolves.toBeUndefined();
    });

    test('should delete the sample', async () => {
      const successRequestTest = async (user: UserRefined) => {
        const sampleId = crypto.randomUUID();
        await Samples().insert([
          formatPartialSample(
            genCreatedPartialSample({
              id: sampleId,
              sampler: user,
              region: user.region ?? undefined,
              programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
              company: CompanyFixture
            })
          )
        ]);
        await SampleItems().insert(
          genSampleItem({
            sampleId
          })
        );

        await request(app)
          .delete(testRoute(sampleId))
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_NO_CONTENT);

        await expect(
          Samples().where({ id: sampleId }).first()
        ).resolves.toBeUndefined();

        await expect(
          SampleItems().where({ sampleId }).first()
        ).resolves.toBeUndefined();
      };

      await successRequestTest(Sampler1Fixture);
    });
  });

  describe('PUT /samples/{sampleId}/items/{itemNumber}/copy/{copyNumber}', () => {
    const testRoute = (sampleId: string, itemNumber = 1, copyNumber = 1) =>
      `/api/samples/${sampleId}/items/${itemNumber}/copy/${copyNumber}`;

    const getAnalysis = () =>
      kysely
        .selectFrom('analysis')
        .selectAll()
        .where('sampleId', '=', Sample13Fixture.id)
        .where('itemNumber', '=', 1)
        .where('copyNumber', '=', 1)
        .executeTakeFirst();

    afterEach(async () => {
      await kysely
        .deleteFrom('analysis')
        .where('sampleId', '=', Sample13Fixture.id)
        .execute();
      await kysely.deleteFrom('documents').execute();
    });

    test('should create an analysis record when no analysis exists', async () => {
      await request(app)
        .put(testRoute(Sample13Fixture.id))
        .send({
          updateKey: 'analysis',
          isAdmissible: false,
          receiptDate: '2026-01-15'
        })
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);

      await expect(getAnalysis()).resolves.toBeDefined();
    });

    test('should update the analysis record when transitioning from Sent to admissible', async () => {
      await analysisRepository.insert(
        genPartialAnalysis({
          sampleId: Sample13Fixture.id,
          itemNumber: 1,
          copyNumber: 1,
          createdBy: Sampler1Fixture.id,
          status: 'Sent'
        })
      );

      await request(app)
        .put(testRoute(Sample13Fixture.id))
        .send({
          updateKey: 'analysis',
          isAdmissible: true,
          receiptDate: '2026-01-15'
        })
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);

      const updated = await getAnalysis();
      expect(updated?.status).toBe('Analysis');
    });

    test('should not create an analysis when updateKey is billing', async () => {
      await request(app)
        .put(testRoute(Sample13Fixture.id))
        .send({ updateKey: 'billing' })
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);

      await expect(getAnalysis()).resolves.toBeUndefined();
    });

    test('should not create an analysis when updateKey is shipping', async () => {
      await request(app)
        .put(testRoute(Sample13Fixture.id))
        .send({ updateKey: 'shipping' })
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);

      await expect(getAnalysis()).resolves.toBeUndefined();
    });
  });
});
