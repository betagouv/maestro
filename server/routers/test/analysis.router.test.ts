import { constants } from 'node:http2';
import { omit } from 'lodash-es';
import { AnalyteList } from 'maestro-shared/referential/Residue/Analyte';
import { SSD2Ids } from 'maestro-shared/referential/Residue/SSD2Id';
import type { PartialAnalyte } from 'maestro-shared/schema/Analysis/Analyte';
import type { SampleItemKey } from 'maestro-shared/schema/Sample/SampleItem';
import type { UserRefined } from 'maestro-shared/schema/User/User';
import {
  genAnalysisToCreate,
  genPartialAnalysis,
  genPartialAnalyte,
  genPartialResidue
} from 'maestro-shared/test/analysisFixtures';
import { genDocument } from 'maestro-shared/test/documentFixtures';
import {
  genSampleItem,
  Sample2Fixture,
  Sample11Fixture,
  Sample13Fixture
} from 'maestro-shared/test/sampleFixtures';
import { oneOf } from 'maestro-shared/test/testFixtures';
import {
  AdminFixture,
  LaboratoryOfficeUserFixture,
  LaboratoryUserFixture,
  NationalCoordinator,
  NationalObserver,
  RegionalDromCoordinator,
  RegionalObserver,
  Sampler1Fixture,
  Sampler2Fixture
} from 'maestro-shared/test/userFixtures';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  Analysis,
  AnalysisResidues,
  analysisRepository,
  ResidueAnalytes
} from '../../repositories/analysisRepository';
import { Documents } from '../../repositories/documentRepository';
import { kysely, newKysely2 } from '../../repositories/kysely';
import { createServer } from '../../server';
import { tokenProvider } from '../../test/testUtils';

const getSampleStatus = (sampleId: string) =>
  kysely
    .selectFrom('sampleStatus')
    .select('status')
    .where('sampleId', '=', sampleId)
    .executeTakeFirst()
    .then((r) => r?.status);

describe('Analysis router', () => {
  const { app } = createServer();

  const document1 = genDocument({
    createdBy: Sampler1Fixture.id,
    kind: 'AnalysisReportDocument'
  });
  const document2 = genDocument({
    createdBy: Sampler1Fixture.id,
    kind: 'AnalysisReportDocument'
  });
  const analysisWithoutResidue = genPartialAnalysis({
    sampleId: Sample11Fixture.id,
    createdBy: Sampler1Fixture.id
  });
  const analysisWithResidues = genPartialAnalysis({
    sampleId: Sample13Fixture.id,
    itemNumber: 1,
    copyNumber: 1,
    status: 'Analysis',
    createdBy: Sampler1Fixture.id,
    emailReceivedAt: null
  });
  const residues = [
    genPartialResidue({
      analysisId: analysisWithResidues.id,
      reference: 'RF-00012007-PAR',
      residueNumber: 1
    }),
    genPartialResidue({
      analysisId: analysisWithResidues.id,
      reference: 'RF-00000030-PAR',
      residueNumber: 2
    })
  ];
  const complexResidueAnalytes = [
    genPartialAnalyte({
      analysisId: analysisWithResidues.id,
      residueNumber: 2,
      analyteNumber: 1,
      resultKind: 'Q',
      reference: oneOf(AnalyteList)
    })
  ];

  beforeEach(async () => {
    await Documents().insert([document1, document2]);
    await Analysis().insert([analysisWithoutResidue, analysisWithResidues]);
    await AnalysisResidues().insert(residues);
    await ResidueAnalytes().insert(complexResidueAnalytes);
  });

  afterEach(async () => {
    await Analysis()
      .delete()
      .where('sampleId', 'in', [
        Sample11Fixture.id,
        Sample2Fixture.id,
        Sample13Fixture.id
      ]);
    await Documents().delete().where('id', 'in', [document1.id, document2.id]);
  });

  describe('GET /analysis', () => {
    const testRoute = (sampleItemKey?: SampleItemKey) =>
      `/api/analysis?${
        sampleItemKey
          ? new URLSearchParams({
              sampleId: sampleItemKey.sampleId,
              itemNumber: String(sampleItemKey.itemNumber),
              copyNumber: String(sampleItemKey.copyNumber)
            }).toString()
          : ''
      }`;

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .get(
          testRoute({
            sampleId: analysisWithoutResidue.sampleId,
            itemNumber: 1,
            copyNumber: 1
          })
        )
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should get a valid sample id', async () => {
      await request(app)
        .get(testRoute())
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_BAD_REQUEST);

      await request(app)
        .get(
          testRoute({
            sampleId: '123',
            itemNumber: 1,
            copyNumber: 1
          })
        )
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_BAD_REQUEST);
    });

    test('should fail if the analysis does not exist', async () => {
      await request(app)
        .get(
          testRoute({
            sampleId: crypto.randomUUID(),
            itemNumber: 1,
            copyNumber: 1
          })
        )
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_NOT_FOUND);
    });

    test('should get a analysis without residue', async () => {
      const res = await request(app)
        .get(
          testRoute({
            sampleId: analysisWithoutResidue.sampleId,
            itemNumber: 1,
            copyNumber: 1
          })
        )
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body).toMatchObject({
        ...analysisWithoutResidue,
        createdAt: analysisWithoutResidue.createdAt.toISOString()
      });
    });

    test('should get an analysis with residues', async () => {
      const res = await request(app)
        .get(
          testRoute({
            sampleId: analysisWithResidues.sampleId,
            itemNumber: 1,
            copyNumber: 1
          })
        )
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body).toEqual({
        ...analysisWithResidues,
        createdAt: analysisWithResidues.createdAt.toISOString(),
        residues: [
          residues[0],
          {
            ...residues[1],
            analytes: complexResidueAnalytes
          }
        ]
      });
    });
  });

  describe('POST /analysis', () => {
    const testRoute = '/api/analysis';

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .post(testRoute)
        .send(genAnalysisToCreate())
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
      await badRequestTest(
        genAnalysisToCreate({
          sampleId: '123'
        })
      );
      await badRequestTest(
        genAnalysisToCreate({
          sampleId: undefined
        })
      );
    });

    test('should fail if the user does not have the permission to create analysis', async () => {
      const forbiddenRequestTest = async (user: UserRefined) =>
        request(app)
          .post(testRoute)
          .send(genAnalysisToCreate())
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_FORBIDDEN);

      await forbiddenRequestTest(RegionalObserver);
      await forbiddenRequestTest(NationalObserver);
      await forbiddenRequestTest(NationalCoordinator);
      await forbiddenRequestTest(AdminFixture);
      await forbiddenRequestTest(LaboratoryUserFixture);
      await forbiddenRequestTest(LaboratoryOfficeUserFixture);
    });

    test('should create an analysis and update the associated sample status', async () => {
      const sampleItem = genSampleItem({
        sampleId: Sample13Fixture.id,
        itemNumber: 1,
        copyNumber: 2
      });
      await kysely.insertInto('sampleItems').values(sampleItem).execute();
      const analysis = genAnalysisToCreate({
        sampleId: Sample13Fixture.id,
        itemNumber: 1,
        copyNumber: 2
      });

      const res = await request(app)
        .post(testRoute)
        .send(analysis)
        .use(tokenProvider(Sampler1Fixture));
      expect(res.statusCode, JSON.stringify(res.body)).toBe(
        constants.HTTP_STATUS_CREATED
      );

      expect(res.body).toMatchObject({
        ...analysis,
        id: expect.any(String),
        createdAt: expect.any(String),
        createdBy: Sampler1Fixture.id
      });

      await expect(
        Analysis().where({ id: res.body.id }).first()
      ).resolves.toMatchObject({
        ...analysis,
        id: res.body.id,
        createdAt: expect.any(Date),
        createdBy: Sampler1Fixture.id,
        status: 'Analysis'
      });

      await expect(getSampleStatus(analysis.sampleId)).resolves.toBe(
        'Analysis'
      );
    });
  });

  describe('PUT /analysis/:id', () => {
    const testRoute = (analysisId: string) => `/api/analysis/${analysisId}`;

    test('should fail if the user is not authenticated', async () => {
      await request(app)
        .put(testRoute(analysisWithoutResidue.id))
        .send(genPartialAnalysis())
        .expect(constants.HTTP_STATUS_UNAUTHORIZED);
    });

    test('should get a valid analysis id', async () => {
      const badRequestTest = async (analysisId: string) =>
        request(app)
          .put(testRoute(analysisId))
          .send(genPartialAnalysis())
          .use(tokenProvider(Sampler1Fixture))
          .expect(constants.HTTP_STATUS_BAD_REQUEST);

      await badRequestTest('123');
    });

    test('should fail if the analysis does not exist', async () => {
      await request(app)
        .put(testRoute(crypto.randomUUID()))
        .send(genPartialAnalysis())
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_NOT_FOUND);
    });

    test('should fail if the user does not have the permission to update analysis', async () => {
      const forbiddenRequestTest = async (user: UserRefined) =>
        request(app)
          .put(testRoute(analysisWithoutResidue.id))
          .send(genPartialAnalysis())
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_FORBIDDEN);

      await forbiddenRequestTest(RegionalObserver);
      await forbiddenRequestTest(NationalObserver);
      await forbiddenRequestTest(NationalCoordinator);
      await forbiddenRequestTest(AdminFixture);
      await forbiddenRequestTest(LaboratoryUserFixture);
      await forbiddenRequestTest(LaboratoryOfficeUserFixture);
    });

    test('should fail if the analysis does not belong to the user region', async () => {
      const forbiddenRequestTest = async (user: UserRefined) =>
        request(app)
          .put(testRoute(analysisWithResidues.id))
          .send(genPartialAnalysis(analysisWithResidues))
          .use(tokenProvider(user))
          .expect(constants.HTTP_STATUS_FORBIDDEN);

      await forbiddenRequestTest(Sampler2Fixture);
      await forbiddenRequestTest(RegionalDromCoordinator);
      await forbiddenRequestTest(LaboratoryUserFixture);
      await forbiddenRequestTest(LaboratoryOfficeUserFixture);
    });

    test('should get a valid body', async () => {
      const validBody = genPartialAnalysis({
        id: analysisWithoutResidue.id,
        sampleId: Sample11Fixture.id
      });
      const badRequestTest = async (payload?: Record<string, unknown>) =>
        request(app)
          .put(testRoute(analysisWithoutResidue.id))
          .send({
            ...validBody,
            ...payload
          })
          .use(tokenProvider(Sampler1Fixture))
          .expect(constants.HTTP_STATUS_BAD_REQUEST);

      await badRequestTest({
        residues: 'invalid'
      });
      await badRequestTest({
        residues: [
          {
            ...genPartialResidue({
              analysisMethod: 'invalid' as any
            })
          }
        ]
      });
    });

    test('should update a analysis with adding residues', async () => {
      const analysisUpdate = {
        ...genPartialAnalysis(analysisWithoutResidue),
        residues: [
          genPartialResidue({
            analysisId: analysisWithoutResidue.id,
            reference: oneOf(SSD2Ids),
            residueNumber: 1
          }),
          genPartialResidue({
            analysisId: analysisWithoutResidue.id,
            reference: oneOf(SSD2Ids),
            residueNumber: 2,
            analytes: [
              genPartialAnalyte({
                analysisId: analysisWithoutResidue.id,
                residueNumber: 2,
                analyteNumber: 1,
                reference: oneOf(AnalyteList)
              })
            ]
          })
        ]
      };

      const res = await request(app)
        .put(testRoute(analysisWithoutResidue.id))
        .send(analysisUpdate)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body).toMatchObject(
        expect.objectContaining({
          ...analysisUpdate,
          createdAt: analysisUpdate.createdAt.toISOString()
        })
      );

      await expect(
        Analysis().where({ id: analysisWithoutResidue.id }).first()
      ).resolves.toMatchObject(omit(analysisUpdate, ['residues']));

      await expect(
        AnalysisResidues().where({
          analysisId: analysisWithoutResidue.id
        })
      ).resolves.toMatchObject(
        analysisUpdate.residues.map((_) => omit(_, ['analytes']))
      );

      await expect(
        ResidueAnalytes().where({
          analysisId: analysisWithoutResidue.id,
          residueNumber: 2
        })
      ).resolves.toMatchObject(
        analysisUpdate.residues[1].analytes as PartialAnalyte[]
      );
    });

    test('should update a analysis with removing residues', async () => {
      const analysisUpdate = {
        ...genPartialAnalysis(analysisWithResidues),
        residues: []
      };

      const res = await request(app)
        .put(testRoute(analysisWithResidues.id))
        .send(analysisUpdate)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);

      expect(res.body).toMatchObject(
        expect.objectContaining({
          ...analysisUpdate,
          createdAt: analysisUpdate.createdAt.toISOString()
        })
      );

      await expect(
        Analysis().where({ id: analysisWithResidues.id }).first()
      ).resolves.toMatchObject(omit(analysisUpdate, ['residues']));

      await expect(
        AnalysisResidues().where({
          analysisId: analysisWithResidues.id
        })
      ).resolves.toMatchObject([]);
    });

    test('should update the sample when the analysis is completed and compliant', async () => {
      const analysisUpdate = {
        ...genPartialAnalysis(analysisWithResidues),
        status: 'Completed',
        compliance: true
      };

      await request(app)
        .put(testRoute(analysisWithResidues.id))
        .send(analysisUpdate)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);

      await expect(
        getSampleStatus(analysisWithResidues.sampleId)
      ).resolves.toBe('Completed');

      await kysely
        .updateTable('analysis')
        .where('id', '=', analysisWithResidues.id)
        .set('status', analysisWithResidues.status)
        .execute();
    });

    test('should update the sample when the analysis is completed and not compliant', async () => {
      const analysisUpdate = {
        ...genPartialAnalysis(analysisWithResidues),
        status: 'Completed',
        compliance: false
      };

      await request(app)
        .put(testRoute(analysisWithResidues.id))
        .send(analysisUpdate)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);

      await expect(
        getSampleStatus(analysisWithResidues.sampleId)
      ).resolves.toBe('Completed');

      await kysely
        .updateTable('analysis')
        .where('id', '=', analysisWithResidues.id)
        .set('status', analysisWithResidues.status)
        .execute();
    });

    test('should update the sample when the reviewed analysis is completed and add diff in db', async () => {
      await kysely
        .updateTable('analysis')
        .where('id', '=', analysisWithResidues.id)
        .set('status', 'Analysis')
        .execute();
      const analysis = await analysisRepository.findUnique(
        analysisWithResidues.id
      );
      const analysisUpdate = {
        ...genPartialAnalysis(analysisWithResidues),
        status: 'Completed',
        compliance: true,
        residues: analysis?.residues
      };
      await request(app)
        .put(testRoute(analysisWithResidues.id))
        .send(analysisUpdate)
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);
      let analysisErrors = await kysely
        .selectFrom('analysisErrors')
        .selectAll()
        .execute();
      expect(analysisErrors).toHaveLength(0);

      await kysely
        .updateTable('analysis')
        .where('id', '=', analysisWithResidues.id)
        .set('status', 'InReview')
        .execute();
      await request(app)
        .put(testRoute(analysisWithResidues.id))
        .send({ ...analysisUpdate, residues: [] })
        .use(tokenProvider(Sampler1Fixture))
        .expect(constants.HTTP_STATUS_OK);
      analysisErrors = await kysely
        .selectFrom('analysisErrors')
        .selectAll()
        .execute();
      expect(analysisErrors).toHaveLength(1);
      expect(analysisErrors[0].residues.new).toHaveLength(0);
      expect(analysisErrors[0].residues.old).toEqual(
        analysis?.residues?.map(
          ({
            analysisMethod,
            residueNumber,
            result,
            analytes,
            resultKind,
            reference
          }) => ({
            analysisMethod,
            residueNumber,
            result,
            analytes,
            resultKind,
            reference
          })
        )
      );
    });
  });
});
