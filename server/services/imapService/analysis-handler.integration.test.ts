import {
  genSampleItem,
  Sample13Fixture
} from 'maestro-shared/test/sampleFixtures';
import { Sampler2Fixture } from 'maestro-shared/test/userFixtures';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { kysely } from '../../repositories/kysely';
import sampleItemRepository from '../../repositories/sampleItemRepository';
import { s3Service } from '../s3Service';
import {
  type AnalysisWithResidueWithSSD2Id,
  analysisHandler
} from './analysis-handler';
import { ExtractError, ExtractLabError } from './extractError';

let spyDeleteDocument = vi.spyOn(s3Service, 'deleteDocument');
let spyUploadDocument = vi.spyOn(s3Service, 'uploadDocument');
let documentId = crypto.randomUUID();

beforeEach(() => {
  vi.resetAllMocks();
  spyDeleteDocument = vi
    .spyOn(s3Service, 'deleteDocument')
    .mockResolvedValue(undefined);
  documentId = crypto.randomUUID();
  spyUploadDocument = vi
    .spyOn(s3Service, 'uploadDocument')
    .mockResolvedValue({ documentId, valid: true });
});

afterEach(async () => {
  await kysely.deleteFrom('analysis').execute();
});

test("Le fichier est updloadé sur le S3, n'est pas supprimé du S3 et est en bdd", async () => {
  const analysisToSave = {
    notes: '',
    pdfFile: new File([], 'fileName'),
    sampleReference: Sample13Fixture.reference,
    copyNumber: 1,
    itemNumber: 1,
    residues: [
      {
        ssd2Id: 'RF-0002-001-PPP',
        result_kind: 'NQ',
        analysisMethod: 'Multi',
        unknownLabel: null,
        analysisDate: null
      }
    ]
  } as const satisfies AnalysisWithResidueWithSSD2Id;
  const { analysisId, compliance } = await analysisHandler(
    analysisToSave,
    new Date(9999999)
  );

  expect(compliance).toEqual(null);
  expect(spyUploadDocument).toHaveBeenCalledOnce();
  expect(spyDeleteDocument).toHaveBeenCalledTimes(0);

  const document = await kysely
    .selectFrom('documents')
    .selectAll()
    .where('id', '=', documentId)
    .executeTakeFirst();
  expect(document?.kind).toBe('AnalysisReportDocument');

  const analysisReportDocument = await kysely
    .selectFrom('analysisReportDocuments')
    .where('analysisId', '=', analysisId)
    .selectAll()
    .executeTakeFirst();
  expect(analysisReportDocument?.documentId).toBe(documentId);

  const analysisResidue = await kysely
    .selectFrom('analysisResidues')
    .where('analysisId', '=', analysisId)
    .selectAll()
    .execute();
  expect(analysisResidue).toHaveLength(1);
  expect(analysisResidue[0].reference).toBe(analysisToSave.residues[0].ssd2Id);
});

test("Retourne une erreur si l'upload a échoué", async () => {
  const error = 'BOOM';
  spyUploadDocument = vi
    .spyOn(s3Service, 'uploadDocument')
    .mockResolvedValue({ error, valid: false });
  await expect(async () =>
    analysisHandler(
      {
        notes: '',
        pdfFile: new File([], 'fileName'),
        sampleReference: Sample13Fixture.reference,
        copyNumber: 1,
        itemNumber: 1,
        residues: []
      },
      new Date(9999999)
    )
  ).rejects.toThrowError(
    `Impossible d'uploader le PDF sur le S3: HTTP ${error}`
  );

  expect(spyUploadDocument).toHaveBeenCalledOnce();
  expect(spyDeleteDocument).toHaveBeenCalledTimes(0);
});

test("Permet d'ajouter une analyse à un échantillon avec déjà une analyse", async () => {
  const analysis = {
    notes: '',
    pdfFile: new File([], 'fileName'),
    sampleReference: Sample13Fixture.reference,
    copyNumber: 1,
    itemNumber: 1,
    residues: []
  };

  await analysisHandler(analysis, new Date(9999999));
  expect(spyUploadDocument).toHaveBeenCalledTimes(1);

  spyUploadDocument.mockReset();
  expect(spyUploadDocument).toHaveBeenCalledTimes(0);
  expect(spyDeleteDocument).toHaveBeenCalledTimes(0);
});

test("Si une erreur intervient après l'upload sur le S3, on supprime le document du S3", async () => {
  spyUploadDocument = vi
    .spyOn(s3Service, 'uploadDocument')
    .mockResolvedValue({ documentId: '', valid: true });
  await expect(async () =>
    analysisHandler(
      {
        notes: '',
        pdfFile: new File([], 'fileName'),
        sampleReference: Sample13Fixture.reference,
        copyNumber: 1,
        itemNumber: 1,
        residues: [
          {
            ssd2Id: 'RF-0002-001-PPP',
            result_kind: 'NQ',
            analysisMethod: 'Multi',
            unknownLabel: null,
            analysisDate: null
          }
        ]
      },
      new Date(9999999)
    )
  ).rejects.toThrowErrorMatchingInlineSnapshot(
    `[error: invalid input syntax for type uuid: ""]`
  );

  expect(spyUploadDocument).toHaveBeenCalledOnce();
  expect(spyDeleteDocument).toHaveBeenCalledOnce();
});

test("Impossible d'enregistrer l'analyse si on trouve un résidu complexe sans analyte", async () => {
  await expect(async () =>
    analysisHandler(
      {
        notes: '',
        pdfFile: new File([], 'fileName'),
        sampleReference: Sample13Fixture.reference,
        copyNumber: 1,
        itemNumber: 1,
        residues: [
          {
            ssd2Id: 'RF-0008-001-PPP',
            result_kind: 'Q',
            result: 2,
            lmr: 3,
            analysisMethod: 'Multi',
            unknownLabel: null,
            analysisDate: null
          }
        ]
      },
      new Date(9999999)
    )
  ).rejects.toThrowErrorMatchingInlineSnapshot(
    `[Error: Le résidu complexe RF-0008-001-PPP 2,4-DB (sum of 2,4-DB, its salts, its esters and its conjugates, expressed as 2,4-DB) est présent, mais n'a aucune analyte]`
  );

  expect(spyUploadDocument).toHaveBeenCalledTimes(0);
  expect(spyDeleteDocument).toHaveBeenCalledTimes(0);
});

test('Un résidu complexe NQ sans analyte est requalifié en Non détecté', async () => {
  const { analysisId, ...result } = await analysisHandler(
    {
      notes: '',
      pdfFile: new File([], 'fileName'),
      sampleReference: Sample13Fixture.reference,
      copyNumber: 1,
      itemNumber: 1,
      residues: [
        {
          ssd2Id: 'RF-0008-001-PPP',
          result_kind: 'NQ',
          analysisMethod: 'Multi',
          unknownLabel: null,
          analysisDate: null
        }
      ]
    },
    new Date(9999999)
  );

  expect(result).toMatchObject({
    sampleId: '11111111-3333-3333-3333-333333333333',
    samplerEmail: 'john.doe@example.net',
    samplerId: '11111111-1111-1111-1111-111111111111',
    compliance: true
  });

  const analysisResidue = await kysely
    .selectFrom('analysisResidues')
    .where('analysisId', '=', analysisId)
    .selectAll()
    .execute();
  expect(analysisResidue).toHaveLength(1);
  expect(analysisResidue[0].reference).toBe('RF-0008-001-PPP');
  expect(analysisResidue[0].resultKind).toBe('ND');

  expect(spyUploadDocument).toHaveBeenCalledTimes(1);
  expect(spyDeleteDocument).toHaveBeenCalledTimes(0);
});

test('Peut enregistrer une analyse avec un résidu complexe et ses analytes associées', async () => {
  const analysisToSave = {
    notes: '',
    pdfFile: new File([], 'fileName'),
    sampleReference: Sample13Fixture.reference,
    copyNumber: 1,
    itemNumber: 1,
    residues: [
      {
        ssd2Id: 'RF-00002588-PAR',
        result_kind: 'NQ',
        analysisMethod: 'Multi',
        unknownLabel: null,
        analysisDate: null
      },
      {
        ssd2Id: 'RF-0008-001-PPP',
        result_kind: 'NQ',
        analysisMethod: 'Multi',
        unknownLabel: null,
        analysisDate: null
      },
      {
        ssd2Id: 'RF-00004646-PAR',
        result_kind: 'NQ',
        analysisMethod: 'Multi',
        unknownLabel: null,
        analysisDate: null
      }
    ]
  } as const satisfies AnalysisWithResidueWithSSD2Id;

  const { analysisId, compliance } = await analysisHandler(
    analysisToSave,
    new Date(9999999)
  );

  const analysisResidue = await kysely
    .selectFrom('analysisResidues')
    .where('analysisId', '=', analysisId)
    .selectAll()
    .execute();
  expect(analysisResidue).toHaveLength(1);
  expect(analysisResidue[0].reference).toBe(analysisToSave.residues[1].ssd2Id);
  // Un résidu complexe NQ avec des analytes NQ n'est pas requalifié en ND
  expect(compliance).toEqual(null);
  expect(analysisResidue[0].resultKind).toBe('NQ');

  const analysisResidueAnalytes = await kysely
    .selectFrom('residueAnalytes')
    .selectAll()
    .where('analysisId', '=', analysisId)
    .orderBy('analyteNumber asc')
    .execute();
  expect(analysisResidueAnalytes).toHaveLength(2);
  expect(analysisResidueAnalytes[0].reference).toBe(
    analysisToSave.residues[0].ssd2Id
  );
  expect(analysisResidueAnalytes[1].reference).toBe(
    analysisToSave.residues[2].ssd2Id
  );
});

test('Un résidu complexe Non Quantifiable est enregistré en Non détecté si toutes ses analytes sont non détectées', async () => {
  const analysisToSave = {
    notes: '',
    pdfFile: new File([], 'fileName'),
    sampleReference: Sample13Fixture.reference,
    copyNumber: 1,
    itemNumber: 1,
    residues: [
      {
        ssd2Id: 'RF-00002588-PAR',
        result_kind: 'ND',
        analysisMethod: 'Multi',
        unknownLabel: null,
        analysisDate: null
      },
      {
        ssd2Id: 'RF-0008-001-PPP',
        result_kind: 'NQ',
        analysisMethod: 'Multi',
        unknownLabel: null,
        analysisDate: null
      },
      {
        ssd2Id: 'RF-00004646-PAR',
        result_kind: 'ND',
        analysisMethod: 'Multi',
        unknownLabel: null,
        analysisDate: null
      }
    ]
  } as const satisfies AnalysisWithResidueWithSSD2Id;

  const { analysisId } = await analysisHandler(
    analysisToSave,
    new Date(9999999)
  );

  const analysisResidue = await kysely
    .selectFrom('analysisResidues')
    .where('analysisId', '=', analysisId)
    .selectAll()
    .execute();
  expect(analysisResidue).toHaveLength(1);
  expect(analysisResidue[0].reference).toBe(analysisToSave.residues[1].ssd2Id);
  expect(analysisResidue[0].resultKind).toBe('ND');
});

test(`emet une erreur labo si la référence du prélèvement est inconnue`, async () => {
  const analysisToSave = {
    notes: '',
    pdfFile: new File([], 'fileName'),
    sampleReference: 'XXX-99-99999',
    copyNumber: 1,
    itemNumber: 1,
    residues: []
  } as const satisfies AnalysisWithResidueWithSSD2Id;

  await expect(
    analysisHandler(analysisToSave, new Date(9999999))
  ).rejects.toBeInstanceOf(ExtractLabError);
});

const analysisWithoutResidue = {
  notes: '',
  pdfFile: new File([], 'fileName'),
  sampleReference: Sample13Fixture.reference,
  copyNumber: 1,
  itemNumber: 1,
  residues: []
} as const satisfies AnalysisWithResidueWithSSD2Id;

test("Ne retourne pas de second préleveur quand le prélèvement n'en a pas", async () => {
  const { additionalSampler } = await analysisHandler(
    analysisWithoutResidue,
    new Date(9999999)
  );

  expect(additionalSampler).toBeNull();
});

test('Retourne le second préleveur du prélèvement quand il y en a un', async () => {
  await kysely
    .updateTable('samples')
    .set({ additionalSampledBy: Sampler2Fixture.id })
    .where('id', '=', Sample13Fixture.id)
    .execute();

  const { additionalSampler } = await analysisHandler(
    analysisWithoutResidue,
    new Date(9999999)
  );

  expect(additionalSampler).toEqual({
    id: Sampler2Fixture.id,
    email: Sampler2Fixture.email
  });

  await kysely
    .updateTable('samples')
    .set({ additionalSampledBy: null })
    .where('id', '=', Sample13Fixture.id)
    .execute();
});

test(`emet une erreur si l'exemplaire n'existe pas`, async () => {
  const analysisToSave = {
    notes: '',
    pdfFile: new File([], 'fileName'),
    sampleReference: Sample13Fixture.reference,
    copyNumber: 2,
    itemNumber: 1,
    residues: []
  } as const satisfies AnalysisWithResidueWithSSD2Id;

  await expect(
    analysisHandler(analysisToSave, new Date(9999999))
  ).rejects.toThrowError(
    new ExtractError(
      `L'exemplaire A-2 n'existe pas pour le prélèvement ${Sample13Fixture.reference}`
    )
  );
  expect(spyUploadDocument).not.toHaveBeenCalled();
});

test("N'écrase pas l'analyse d'un autre exemplaire du même prélèvement", async () => {
  await sampleItemRepository.updateMany(Sample13Fixture.id, [
    genSampleItem({ sampleId: Sample13Fixture.id, copyNumber: 1 }),
    genSampleItem({ sampleId: Sample13Fixture.id, copyNumber: 2 })
  ]);

  const firstCopy = await analysisHandler(
    analysisWithoutResidue,
    new Date(9999999)
  );
  spyUploadDocument.mockResolvedValue({
    documentId: crypto.randomUUID(),
    valid: true
  });
  const secondCopy = await analysisHandler(
    { ...analysisWithoutResidue, copyNumber: 2 },
    new Date(9999999)
  );

  const analyses = await kysely
    .selectFrom('analysis')
    .select(['id', 'copyNumber'])
    .where('sampleId', '=', Sample13Fixture.id)
    .orderBy('copyNumber')
    .execute();

  expect(analyses).toEqual([
    { id: firstCopy.analysisId, copyNumber: 1 },
    { id: secondCopy.analysisId, copyNumber: 2 }
  ]);

  await sampleItemRepository.updateMany(Sample13Fixture.id, [
    genSampleItem({ sampleId: Sample13Fixture.id, copyNumber: 1 })
  ]);
});
