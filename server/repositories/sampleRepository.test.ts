import type { Department } from 'maestro-shared/referential/Department';
import type { ResultKind } from 'maestro-shared/schema/Analysis/Residue/ResultKind';
import type {
  Matrix,
  MatrixKind
} from 'maestro-shared/schema/Matrix/MatrixReferential';
import { programmingPlanIdValidator } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanId';
import {
  PartialSample,
  type SampleChecked
} from 'maestro-shared/schema/Sample/Sample';
import type { SevesId } from 'maestro-shared/schema/Sample/Seves';
import { genPartialAnalysis } from 'maestro-shared/test/analysisFixtures';
import { SlaughterhouseCompanyFixture1 } from 'maestro-shared/test/companyFixtures';
import { genDocument } from 'maestro-shared/test/documentFixtures';
import { LaboratoryFixture } from 'maestro-shared/test/laboratoryFixtures';
import {
  DAOAInProgressBovinSubPlanId,
  DAOAInProgressProgrammingPlanFixture
} from 'maestro-shared/test/programmingPlanFixtures';
import {
  genCreatedPartialSample,
  genSampleItem,
  Sample2Fixture,
  Sample11Fixture,
  Sample12Fixture,
  Sample13Fixture,
  SampleDAOA1Fixture,
  SampleDAOA2Fixture
} from 'maestro-shared/test/sampleFixtures';
import {
  Sampler1Fixture,
  SamplerDaoaFixture
} from 'maestro-shared/test/userFixtures';
import { toArray } from 'maestro-shared/utils/utils';
import { describe, expect, test } from 'vitest';
import { analysisRepository } from './analysisRepository';
import { documentRepository } from './documentRepository';
import { kysely } from './kysely';
import { SampleItems } from './sampleItemRepository';
import { sampleRepository } from './sampleRepository';

describe('count samples', async () => {
  test('count without options', async () => {
    const count = await sampleRepository.count({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId)
    });
    expect(count).toEqual(4);
  });

  test('count with department option', async () => {
    let count = await sampleRepository.count({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId),
      departments: ['72']
    });
    expect(count).toEqual(0);

    count = await sampleRepository.count({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId),
      departments: [Sample11Fixture.department as Department]
    });
    expect(count).toEqual(1);
  });

  test('count with region option', async () => {
    let count = await sampleRepository.count({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId),
      regions: ['01']
    });
    expect(count).toEqual(0);

    count = await sampleRepository.count({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId),
      regions: [Sample11Fixture.region]
    });
    expect(count).toEqual(3);
  });
});

describe('findMany samples', async () => {
  test('find without options', async () => {
    const samples = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId)
    });
    expect(samples).toHaveLength(4);
  });

  test('find with department option', async () => {
    let samples = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId),
      departments: ['72']
    });
    expect(samples).toEqual([]);

    samples = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId),
      departments: [Sample11Fixture.department as Department]
    });
    expect(samples).toHaveLength(1);
  });

  test('find with matrixKinds option', async () => {
    let samples = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId),
      matrixKinds: ['A00PX'] as MatrixKind[]
    });
    expect(samples).toEqual([]);

    samples = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId),
      matrixKinds: ['A00PX', 'A00GY'] as MatrixKind[]
    });
    expect(samples.map(({ id }) => id)).toContain(Sample11Fixture.id);
  });

  test('find with matrices option', async () => {
    let samples = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId),
      matrices: ['A00HF'] as Matrix[]
    });
    expect(samples.map(({ id }) => id)).not.toContain(Sample11Fixture.id);

    samples = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId),
      matrices: ['A00HF', 'A00GZ'] as Matrix[]
    });
    expect(samples.map(({ id }) => id)).toContain(Sample11Fixture.id);
  });

  test('find with compliance option', async () => {
    const sample = (await sampleRepository.findUnique(
      Sample11Fixture.id
    )) as SampleChecked;
    await sampleRepository.update({
      ...sample,
      compliance: 'Compliant' as const
    });

    let samples = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId),
      compliance: 'Compliant'
    });
    expect(samples).toHaveLength(1);
    expect(samples[0].id).toBe(Sample11Fixture.id);

    await sampleRepository.update({
      ...sample,
      compliance: 'NonCompliant' as const
    });

    samples = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId),
      compliance: 'NonCompliant',
      statuses: ['Draft']
    });
    expect(samples).toHaveLength(1);
    expect(samples[0].id).toBe(Sample11Fixture.id);

    samples = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId)
    });
    expect(samples).not.toHaveLength(1);

    await sampleRepository.update({
      ...sample
    });
  });

  test('find with laboratoryIds option', async () => {
    let samples = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId),
      laboratoryIds: ['00000000-0000-0000-0000-000000000000']
    });
    expect(samples).toEqual([]);

    samples = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId),
      laboratoryIds: [LaboratoryFixture.id]
    });
    expect(samples).toHaveLength(1);
    expect(samples[0].id).toBe(Sample11Fixture.id);
  });

  test('find with withAtLeastOneResidue option', async () => {
    const document = genDocument({
      createdBy: Sampler1Fixture.id,
      kind: 'AnalysisReportDocument'
    });

    await documentRepository.insert(document);

    const analysisWithoutResidues = genPartialAnalysis({
      sampleId: Sample11Fixture.id,
      createdBy: Sampler1Fixture.id,
      status: 'Completed',
      compliance: true
    });
    await analysisRepository.insert(analysisWithoutResidues);
    await analysisRepository.update({
      ...analysisWithoutResidues,
      residues: [
        {
          resultKind: 'ND' as ResultKind,
          analysisMethod: 'Mono',
          reference: 'RF-00000010-CHE',
          analysisId: analysisWithoutResidues.id,
          residueNumber: 0
        }
      ]
    });

    const analysisWithResidues = genPartialAnalysis({
      sampleId: Sample2Fixture.id,
      createdBy: Sampler1Fixture.id,
      status: 'Completed',
      compliance: true
    });
    await analysisRepository.insert(analysisWithResidues);
    await analysisRepository.update({
      ...analysisWithResidues,
      residues: [
        {
          resultKind: 'NQ',
          analysisMethod: 'Mono',
          reference: 'RF-00000010-CHE',
          analysisId: analysisWithResidues.id,
          residueNumber: 0
        }
      ]
    });

    let samples = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId)
    });
    expect(samples).not.toHaveLength(1);

    samples = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId),
      withAtLeastOneResidue: true
    });
    expect(samples).toHaveLength(1);
    expect(samples[0].id).toBe(analysisWithResidues.sampleId);
  });
});

describe('findComplianceStats', async () => {
  const statsRegion = '84';

  const insertStatsSample = (data: Partial<PartialSample>) =>
    sampleRepository.insert(
      genCreatedPartialSample({
        sampler: SamplerDaoaFixture,
        company: SlaughterhouseCompanyFixture1,
        programmingPlanId: DAOAInProgressProgrammingPlanFixture.id,
        programmingSubPlanId: DAOAInProgressBovinSubPlanId,
        context: 'Surveillance',
        region: statsRegion,
        specificData: {},
        ...data
      })
    );

  test('counts compliant and non compliant samples by matrix', async () => {
    await insertStatsSample({
      reference: 'DAOA-69-24-101-A',
      department: '69',
      matrices: [{ matrixKind: 'A00GY' as MatrixKind, matrix: 'A00GZ' }],
      compliance: 'Compliant'
    });
    await insertStatsSample({
      reference: 'DAOA-69-24-102-A',
      department: '69',
      matrices: [{ matrixKind: 'A00GY' as MatrixKind, matrix: 'A00GZ' }],
      compliance: 'NonCompliantAndHarmful'
    });
    await insertStatsSample({
      reference: 'DAOA-69-24-103-A',
      department: '69',
      matrices: [{ matrixKind: 'A00GY' as MatrixKind, matrix: 'A00GZ' }]
    });

    const stats = await sampleRepository.findComplianceStats({
      programmingPlanId: DAOAInProgressProgrammingPlanFixture.id
    });

    expect(stats).toContainEqual({
      region: statsRegion,
      matrixKind: 'A00GY',
      matrix: 'A00GZ',
      totalCount: 3,
      compliantCount: 1,
      nonCompliantCount: 1
    });
  });

  test('counts a sample with several matrices in each of its matrices', async () => {
    await insertStatsSample({
      reference: 'DAOA-73-24-109-A',
      department: '73',
      matrices: [
        { matrixKind: 'A00QT' as MatrixKind, matrix: 'A00QV' },
        { matrixKind: 'A01GP' as MatrixKind, matrix: 'A01GQ' }
      ],
      compliance: 'Compliant'
    });

    const stats = await sampleRepository.findComplianceStats({
      programmingPlanId: DAOAInProgressProgrammingPlanFixture.id
    });

    expect(stats).toContainEqual({
      region: statsRegion,
      matrixKind: 'A00QT',
      matrix: 'A00QV',
      totalCount: 1,
      compliantCount: 1,
      nonCompliantCount: 0
    });
    expect(stats).toContainEqual({
      region: statsRegion,
      matrixKind: 'A01GP',
      matrix: 'A01GQ',
      totalCount: 1,
      compliantCount: 1,
      nonCompliantCount: 0
    });
  });

  test('ignores matrixKind and matrix filled as free text', async () => {
    await insertStatsSample({
      reference: 'DAOA-69-24-104-A',
      department: '69',
      matrices: [
        { matrixKind: 'Other', matrix: 'Matrice saisie en champ libre' }
      ]
    });

    const stats = await sampleRepository.findComplianceStats({
      programmingPlanId: DAOAInProgressProgrammingPlanFixture.id
    });

    expect(stats).toContainEqual({
      region: statsRegion,
      matrixKind: undefined,
      matrix: undefined,
      totalCount: 1,
      compliantCount: 0,
      nonCompliantCount: 0
    });
  });

  test('ignores an unset matrixKind', async () => {
    await insertStatsSample({
      reference: 'DAOA-69-24-105-A',
      department: '69',
      matrices: [{ matrixKind: null, matrix: 'A00HF' }]
    });

    const stats = await sampleRepository.findComplianceStats({
      programmingPlanId: DAOAInProgressProgrammingPlanFixture.id
    });

    expect(stats).toContainEqual({
      region: statsRegion,
      matrixKind: undefined,
      matrix: 'A00HF',
      totalCount: 1,
      compliantCount: 0,
      nonCompliantCount: 0
    });
  });

  test('groups by department, including samples without matrix', async () => {
    await insertStatsSample({
      reference: 'DAOA-38-24-106-A',
      department: '38',
      matrices: null,
      compliance: 'NonCompliant'
    });

    const stats = await sampleRepository.findComplianceStats({
      programmingPlanId: DAOAInProgressProgrammingPlanFixture.id,
      byDepartment: true
    });

    expect(stats).toContainEqual({
      region: statsRegion,
      department: '38',
      totalCount: 1,
      compliantCount: 0,
      nonCompliantCount: 1
    });
  });

  test('filters by context', async () => {
    await insertStatsSample({
      reference: 'DAOA-01-24-107-A',
      department: '01',
      context: 'Control',
      matrices: null,
      compliance: 'NonCompliant'
    });
    await insertStatsSample({
      reference: 'DAOA-01-24-108-A',
      department: '01',
      context: 'Surveillance',
      matrices: null,
      compliance: 'NonCompliant'
    });

    const stats = await sampleRepository.findComplianceStats({
      programmingPlanId: DAOAInProgressProgrammingPlanFixture.id,
      context: 'Control',
      byDepartment: true
    });

    expect(stats).toContainEqual({
      region: statsRegion,
      department: '01',
      totalCount: 1,
      compliantCount: 0,
      nonCompliantCount: 1
    });
  });
});

describe('getSevesNotice', async () => {
  const insertAnalysisWithResidue = async (
    sampleId: string,
    copyNumber: number,
    compliance: boolean | null,
    resultKind: ResultKind,
    residue?: { result?: number; lmr?: number }
  ) => {
    await kysely
      .insertInto('sampleItems')
      .values(genSampleItem({ copyNumber, sampleId, itemNumber: 1 }))
      .execute();
    const analysis = genPartialAnalysis({
      sampleId,
      copyNumber,
      createdBy: Sampler1Fixture.id,
      status: 'Completed',
      compliance
    });
    await analysisRepository.insert(analysis);
    await analysisRepository.update({
      ...analysis,
      residues: [
        {
          resultKind,
          analysisMethod: 'Mono',
          reference: 'RF-00000010-CHE',
          analysisId: analysis.id,
          residueNumber: 0,
          ...residue
        }
      ]
    });
  };

  test("'recommended' when a single analysis has both a detected residue and an interpretation", async () => {
    await insertAnalysisWithResidue(Sample13Fixture.id, 2, true, 'NQ');

    expect(await sampleRepository.getSevesNotice(Sample13Fixture.id)).toBe(
      'recommended'
    );
  });

  test("'recommended' within LMR, then 'lmrExceeded' once a residue exceeds it", async () => {
    await insertAnalysisWithResidue(Sample12Fixture.id, 3, true, 'Q', {
      result: 1,
      lmr: 2
    });

    expect(await sampleRepository.getSevesNotice(Sample12Fixture.id)).toBe(
      'recommended'
    );

    await insertAnalysisWithResidue(Sample12Fixture.id, 4, true, 'Q', {
      result: 2,
      lmr: 1
    });

    expect(await sampleRepository.getSevesNotice(Sample12Fixture.id)).toBe(
      'lmrExceeded'
    );
  });

  test('null when a fiche Sèves already exists, even with a residue exceeding its LMR', async () => {
    await insertAnalysisWithResidue(Sample13Fixture.id, 5, true, 'Q', {
      result: 2,
      lmr: 1
    });
    await sampleRepository.updateSeves(Sample13Fixture.reference, {
      id: 1 as SevesId,
      numero: '1'
    });

    expect(await sampleRepository.getSevesNotice(Sample13Fixture.id)).toBe(
      null
    );
  });

  test('null when a detected residue has no interpretation', async () => {
    await insertAnalysisWithResidue(SampleDAOA1Fixture.id, 6, null, 'NQ');

    expect(await sampleRepository.getSevesNotice(SampleDAOA1Fixture.id)).toBe(
      null
    );
  });

  test('null when the detected residue and the interpretation are on two different copies', async () => {
    await SampleItems().insert(
      genSampleItem({
        sampleId: SampleDAOA2Fixture.id,
        itemNumber: 1,
        copyNumber: 2
      })
    );

    await insertAnalysisWithResidue(SampleDAOA2Fixture.id, 7, null, 'NQ');
    await insertAnalysisWithResidue(
      SampleDAOA2Fixture.id,
      8,
      true,
      'ND' as ResultKind
    );

    expect(await sampleRepository.getSevesNotice(SampleDAOA2Fixture.id)).toBe(
      null
    );
  });
});

describe('findUnique', async () => {
  test('does not duplicate documentIds when sample has multiple specificData values', async () => {
    const document = genDocument({
      createdBy: Sampler1Fixture.id,
      kind: 'SampleDocument' as const
    });
    await documentRepository.insert(document);

    await sampleRepository.updateDocumentIds(Sample11Fixture.id, [document.id]);

    const sample = await sampleRepository.findUnique(Sample11Fixture.id);

    expect(sample?.documentIds).toEqual([document.id]);

    await sampleRepository.updateDocumentIds(Sample11Fixture.id, []);
  });

  test('reads each specific data kind, a multiselect as values sorted by option order', async () => {
    await kysely
      .insertInto('specificDataFields')
      .values([
        {
          key: 'targetingCriteria',
          inputType: 'multiselect',
          label: 'Critères de ciblage',
          hintText: null,
          sachaCommemoratifSigle: null
        },
        {
          key: 'batchWeight',
          inputType: 'decimal',
          label: 'Taille du lot (kg)',
          hintText: null,
          sachaCommemoratifSigle: null
        }
      ])
      .execute();
    await kysely
      .insertInto('specificDataFieldOptions')
      .values([
        {
          fieldKey: 'targetingCriteria',
          value: 'THIN',
          label: 'Animal maigre',
          order: 1,
          sachaCommemoratifValueSigle: null
        },
        {
          fieldKey: 'targetingCriteria',
          value: 'TREATED',
          label: 'Traitement récent',
          order: 2,
          sachaCommemoratifValueSigle: null
        }
      ])
      .execute();

    const sample = genCreatedPartialSample({
      sampler: SamplerDaoaFixture,
      reference: 'TEST',
      company: SlaughterhouseCompanyFixture1,
      programmingPlanId: DAOAInProgressProgrammingPlanFixture.id,
      programmingSubPlanId: DAOAInProgressBovinSubPlanId,
      specificData: {
        targetingCriteria: ['TREATED', 'THIN'],
        batchWeight: 2.5,
        species: 'ESP7',
        ageInDays: 12,
        releaseControl: true,
        matrixDetails: 'Détail'
      }
    });

    await sampleRepository.insert(sample);

    await expect(sampleRepository.findUnique(sample.id)).resolves.toMatchObject(
      {
        specificData: {
          targetingCriteria: ['THIN', 'TREATED'],
          batchWeight: 2.5,
          species: 'ESP7',
          ageInDays: 12,
          releaseControl: true,
          matrixDetails: 'Détail'
        }
      }
    );

    await sampleRepository.update({
      ...sample,
      specificData: { targetingCriteria: ['TREATED'] }
    });

    await expect(sampleRepository.findUnique(sample.id)).resolves.toMatchObject(
      {
        specificData: { targetingCriteria: ['TREATED'] }
      }
    );

    await sampleRepository.deleteOne(sample.id);
    await kysely
      .deleteFrom('specificDataFields')
      .where('key', 'in', ['targetingCriteria', 'batchWeight'])
      .execute();
  });
});

describe('update', async () => {
  test('every PartialSample field is either a real column or omitted', async () => {
    const sample = (await sampleRepository.findUnique(
      Sample11Fixture.id
    )) as SampleChecked;

    const completeSample = Object.fromEntries(
      Object.keys(PartialSample.shape).map((key) => [
        key,
        (sample as Record<string, unknown>)[key] ?? null
      ])
    ) as unknown as PartialSample;

    await expect(
      sampleRepository.update(completeSample)
    ).resolves.toBeUndefined();
  });
});

describe('deleteDraftOnProgrammingPlan', async () => {
  test('deletes only draft samples for the given programmingPlanId', async () => {
    const before = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId)
    });
    expect(before).toHaveLength(4);

    await sampleRepository.deleteDraftOnProgrammingPlan(
      programmingPlanIdValidator.parse('00000000-0000-0000-0000-000000000000')
    );

    let after = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample2Fixture.programmingPlanId)
    });
    expect(after).toHaveLength(4);

    await sampleRepository.deleteDraftOnProgrammingPlan(
      Sample11Fixture.programmingPlanId
    );

    after = await sampleRepository.findMany({
      programmingPlanIds: toArray(Sample11Fixture.programmingPlanId)
    });
    expect(after).toHaveLength(1);
    expect(after[0].id).toBe(Sample13Fixture.id);
  });
});
