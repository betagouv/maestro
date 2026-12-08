import { fakerFR } from '@faker-js/faker';
import { pick } from 'lodash-es';
import { LegalContextList } from '../referential/LegalContext';
import { QuantityUnitList } from '../referential/QuantityUnit';
import { Regions } from '../referential/Region';
import type { Company } from '../schema/Company/Company';
import type { Geolocation } from '../schema/Geolocation/Geolocation';
import {
  type Matrix,
  type MatrixKind,
  matricesOfKind
} from '../schema/Matrix/MatrixReferential';
import { ProgrammingPlanContextList } from '../schema/ProgrammingPlan/Context';
import { programmingPlanIdValidator } from '../schema/ProgrammingPlan/ProgrammingPlanId';
import {
  type CreatedSampleData,
  numeroDAPValidator,
  type PartialSample,
  SampleChecked,
  SampleContextData
} from '../schema/Sample/Sample';
import type { SampleItem } from '../schema/Sample/SampleItem';
import type { SampleMatrix } from '../schema/Sample/SampleMatrix';
import { DummyLaboratoryIds } from '../schema/User/User';
import { formatWithTz, type MaestroDate, toMaestroDate } from '../utils/date';
import {
  CompanyFixture,
  genCompany,
  SlaughterhouseCompanyFixture1,
  SlaughterhouseCompanyFixture2
} from './companyFixtures';
import { LaboratoryFixture } from './laboratoryFixtures';
import { MatrixReferentialFixture } from './matrixFixtures';
import { PrescriptionFixture } from './prescriptionFixtures';
import {
  DAOAInProgressBovinSubPlanId,
  DAOAInProgressProgrammingPlanFixture,
  PPVValidatedProgrammingPlanFixture,
  PPVValidatedSubPlanId
} from './programmingPlanFixtures';
import { oneOf } from './testFixtures';
import {
  Region1Fixture,
  Region2Fixture,
  Sampler1Fixture,
  Sampler2Fixture,
  SamplerDaoaFixture
} from './userFixtures';

export const genSampleContextData = (
  data?: Partial<SampleContextData>
): SampleContextData => ({
  id: crypto.randomUUID(),
  sampler: {
    id: crypto.randomUUID(),
    name: fakerFR.person.fullName()
  },
  geolocation: {
    x: 49.788805,
    y: 4.731044
  },
  programmingPlanId: programmingPlanIdValidator.parse(crypto.randomUUID()),
  programmingSubPlanId: PPVValidatedSubPlanId,
  context: oneOf(ProgrammingPlanContextList),
  legalContext: oneOf(LegalContextList),
  resytalId: `23-${fakerFR.string.numeric(6)}`,
  company: genCompany(),
  notesOnCreation: fakerFR.string.alphanumeric(32),
  step: 'Draft',
  status: 'Draft',
  specificData: {},
  ...data
});
export const genCreatedSampleData = (
  data?: Partial<CreatedSampleData>
): CreatedSampleData => ({
  region: '44',
  reference: `GES-${oneOf(Regions['44'].departments)}-24-${fakerFR.number.int(9999)}-${oneOf(LegalContextList)}`,
  createdAt: new Date(),
  lastUpdatedAt: new Date(),
  dapNumber: numeroDAPValidator.parse(
    fakerFR.number.int(1_000_000_000_000).toString().padStart(12, '0')
  ),

  ...data
});
export const genCreatedPartialSample = (
  data?: Partial<PartialSample>
): PartialSample => {
  const contextData = genSampleContextData(
    SampleContextData.partial().parse(data ?? {})
  );
  return {
    ...contextData,
    ...genCreatedSampleData(data),
    company: genCompany(),
    matrices: [
      {
        matrixKind: 'A00GY' as MatrixKind,
        matrix: oneOf(
          matricesOfKind(MatrixReferentialFixture, 'A00GY' as MatrixKind)
        )
      }
    ],
    monoSubstances: [],
    multiSubstances: [],
    programmingSubPlanId: PPVValidatedSubPlanId,
    specificData: {
      stage: 'STADE1',
      matrixPart: oneOf(['PART1', 'PART2']),
      productionKind: oneOf(['PD07A', 'Z0216', 'PD09A']),
      cultureKind: oneOf([
        'Z0211',
        'PD06A',
        'PD08A',
        'Z0215',
        'Z0153',
        'PD05A'
      ]),
      releaseControl: fakerFR.datatype.boolean()
    },
    sampledDate: toMaestroDate(new Date()),
    sampledTime: formatWithTz(new Date(), 'HH:mm'),
    items: [genSampleItem({ sampleId: contextData.id, copyNumber: 1 })],
    ownerAgreement: true,
    ...data
  };
};
export const genCreatedSample = (
  data?: Partial<SampleChecked>
): SampleChecked => {
  const sample = genCreatedPartialSample(data);
  return SampleChecked.parse({
    ...sample,
    geolocation: sample.geolocation as Geolocation,
    company: sample.company as Company,
    matrices: sample.matrices as SampleMatrix[],
    prescriptionId: crypto.randomUUID(),
    items: sample.items as SampleItem[],
    ownerAgreement: fakerFR.datatype.boolean(),
    ...data
  });
};
export const genSampleItem = (data?: Partial<SampleItem>): SampleItem => ({
  sampleId: crypto.randomUUID(),
  itemNumber: 1,
  copyNumber: 1,
  quantity: fakerFR.number.int(999),
  quantityUnit: oneOf(QuantityUnitList),
  compliance200263: fakerFR.datatype.boolean(),
  sealId: fakerFR.string.alphanumeric(32),
  recipientKind: 'Laboratory',
  laboratoryId: oneOf(DummyLaboratoryIds),
  substanceKinds: ['Mono', 'Multi'],
  ...data
});
const Sample11FixtureId = '11111111-1111-1111-1111-111111111111';
export const Sample1Item1Fixture = genSampleItem({
  sampleId: Sample11FixtureId,
  itemNumber: 1,
  copyNumber: 1,
  quantity: 534,
  quantityUnit: 'G185A',
  compliance200263: true,
  sealId: '123456',
  substanceKinds: ['Mono', 'Multi'],
  laboratoryId: LaboratoryFixture.id
});
export const Sample11Fixture = genCreatedPartialSample({
  id: Sample11FixtureId,
  department: '08',
  region: '44',
  geolocation: {
    x: 49.788805,
    y: 4.731044
  },
  programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
  context: 'Control',
  legalContext: 'A',
  resytalId: '23-123456',
  company: CompanyFixture,
  notesOnCreation: 'notes on creation',
  reference: 'GS-08-24-313-A',
  sampler: pick(Sampler1Fixture, ['id', 'name']),
  createdAt: new Date('2023-01-02'),
  lastUpdatedAt: new Date('2024-03-04'),
  step: 'DraftMatrix' as const,
  status: 'Draft' as const,
  matrices: [{ matrixKind: 'A00GY' as MatrixKind, matrix: 'A00GZ' as Matrix }],
  programmingSubPlanId: PPVValidatedSubPlanId,
  specificData: {
    stage: 'STADE1',
    matrixPart: 'PART1',
    productionKind: 'PD07A',
    cultureKind: 'PD06A',
    releaseControl: false
  },
  prescriptionId: PrescriptionFixture.id,
  sampledDate: '2025-05-06' as MaestroDate,
  sampledTime: '00:00',
  items: [Sample1Item1Fixture]
});
export const Sample12Fixture = genCreatedPartialSample({
  sampler: Sampler1Fixture,
  programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
  context: 'Control',
  company: CompanyFixture,
  id: '11111111-2222-2222-2222-222222222222',
  step: 'Draft' as const,
  status: 'Draft' as const,
  department: '88',
  region: Region1Fixture,
  reference: 'GES-08-24-314-A'
});
export const Sample13Fixture = genCreatedPartialSample({
  sampler: Sampler1Fixture,
  programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
  context: 'Control',
  company: CompanyFixture,
  id: '11111111-3333-3333-3333-333333333333',
  step: 'Sent' as const,
  status: 'Sent' as const,
  department: '88',
  region: Region1Fixture,
  reference: 'GES-08-24-315-A'
});
export const Sample2Fixture = genCreatedPartialSample({
  sampler: Sampler2Fixture,
  programmingPlanId: PPVValidatedProgrammingPlanFixture.id,
  context: 'Control',
  company: CompanyFixture,
  id: '22222222-2222-2222-2222-222222222222',
  step: 'DraftMatrix' as const,
  status: 'Draft' as const,
  department: '53',
  region: Region2Fixture,
  reference: 'PDL-08-24-313-A'
});
export const SampleDAOA1Fixture = genCreatedPartialSample({
  sampler: SamplerDaoaFixture,
  programmingPlanId: DAOAInProgressProgrammingPlanFixture.id,
  programmingSubPlanId: DAOAInProgressBovinSubPlanId,
  context: 'Surveillance',
  company: SlaughterhouseCompanyFixture1,
  department: SamplerDaoaFixture.department,
  region: SamplerDaoaFixture.region,
  geolocation: {
    x: 46.642117,
    y: -0.734475
  },
  legalContext: 'A',
  reference: 'DAOA-85-24-001-A',
  specificData: { stage: 'STADE10' }
});
export const SampleDAOA2Fixture = genCreatedPartialSample({
  sampler: SamplerDaoaFixture,
  programmingPlanId: DAOAInProgressProgrammingPlanFixture.id,
  programmingSubPlanId: DAOAInProgressBovinSubPlanId,
  context: 'Surveillance',
  company: SlaughterhouseCompanyFixture2,
  department: SamplerDaoaFixture.department,
  region: SamplerDaoaFixture.region,
  geolocation: {
    x: 46.642117,
    y: -0.734475
  },
  legalContext: 'A',
  reference: 'DAOA-85-24-002-A',
  specificData: { stage: 'STADE10' }
});
