import type { Meta, StoryObj } from '@storybook/react-vite';
import { RegionList, Regions } from 'maestro-shared/referential/Region';
import {
  SlaughterhouseCompanyFixture1,
  SlaughterhouseCompanyFixture2
} from 'maestro-shared/test/companyFixtures';
import { genLaboratory } from 'maestro-shared/test/laboratoryFixtures';
import {
  FoieDeBovinLocalPrescriptionFixture,
  FoieDeBovinPrescriptionFixture,
  genLocalPrescriptions,
  genPrescription,
  VolailleLocalPrescriptionFixture,
  VolaillePrescriptionFixture
} from 'maestro-shared/test/prescriptionFixtures';
import {
  ALANProgrammingPlanInProgressFixture,
  ALANRuminantsSubPlanId,
  ALANVolaillesSubPlanId,
  DAOAInProgressProgrammingPlanFixture
} from 'maestro-shared/test/programmingPlanFixtures';
import {
  DepartmentalCoordinator,
  genAuthUser
} from 'maestro-shared/test/userFixtures';
import { getMockApi } from 'src/services/mockApiClient';
import { expect, fn, userEvent, within } from 'storybook/test';
import { ProgrammingPrescriptionList } from './ProgrammingPrescriptionList';

const meta = {
  title:
    'Views/ProgrammingView/ProgrammingPrescriptionList/LaboratoriesAttributions',
  component: ProgrammingPrescriptionList
} satisfies Meta<typeof ProgrammingPrescriptionList>;

export default meta;
type Story = StoryObj<typeof meta>;

const programmingPlanMultiSubstancesKind = {
  ...DAOAInProgressProgrammingPlanFixture,
  regionalStatus: RegionList.map((region) => ({
    region,
    status: 'SubmittedToDepartments' as const
  })),
  departmentalStatus: RegionList.flatMap((region) =>
    Regions[region].departments.map((department) => ({
      region,
      department,
      status: 'SubmittedToDepartments' as const
    }))
  )
};

const programmingPlanMonoSubstancesKind = {
  ...ALANProgrammingPlanInProgressFixture,
  regionalStatus: RegionList.map((region) => ({
    region,
    status: 'SubmittedToDepartments' as const
  })),
  departmentalStatus: RegionList.flatMap((region) =>
    Regions[region].departments.map((department) => ({
      region,
      department,
      status: 'SubmittedToDepartments' as const
    }))
  )
};

const prescriptionsMultiSubstances = [
  FoieDeBovinPrescriptionFixture,
  VolaillePrescriptionFixture
];

const alanRuminantsPrescriptionId = '8154e757-7393-4d98-bb43-ed3977d4f342';
const alanVolaillesPrescriptionId = 'bc04c57a-c65e-43f6-96e3-acea3e25178c';
const prescriptionsMonoSubstances = [
  genPrescription({
    id: alanRuminantsPrescriptionId,
    programmingSubPlanId: ALANRuminantsSubPlanId,
    sampleCount: 80
  }),
  genPrescription({
    id: alanVolaillesPrescriptionId,
    programmingSubPlanId: ALANVolaillesSubPlanId,
    sampleCount: 80
  })
];

const regionalPrescriptionsMultiSubstances = [
  ...FoieDeBovinLocalPrescriptionFixture,
  ...VolailleLocalPrescriptionFixture
];
const regionalPrescriptionsMonoSubstances = [
  ...genLocalPrescriptions(
    alanRuminantsPrescriptionId,
    [3, 2, 5, 8, 10, 1, 2, 10, 3, 3, 2, 9, 4, 4, 2, 1, 5, 6],
    { withDepartment: true }
  ),
  ...genLocalPrescriptions(
    alanVolaillesPrescriptionId,
    [3, 2, 5, 8, 10, 1, 2, 10, 3, 3, 2, 9, 4, 4, 2, 1, 5, 6],
    { withDepartment: true }
  )
];
const companies = [
  SlaughterhouseCompanyFixture1,
  SlaughterhouseCompanyFixture2
];

const laboratories = [genLaboratory(), genLaboratory(), genLaboratory()];

export const DepartmentalCoordinatorMultiSelectionView: Story = {
  parameters: {
    preloadedState: {
      auth: {
        authUser: genAuthUser(DepartmentalCoordinator)
      }
    },
    apiClient: getMockApi({
      useFindProgrammingPlansQuery: {
        data: [programmingPlanMultiSubstancesKind]
      },
      useFindPrescriptionsQuery: {
        data: prescriptionsMultiSubstances
      },
      useFindLocalPrescriptionsQuery: {
        data: regionalPrescriptionsMultiSubstances
          .filter((_) => _.department === DepartmentalCoordinator.department)
          .map((_, index) => ({ ..._, sampleCount: index + 5 }))
      },
      useFindCompaniesQuery: { data: companies },
      useFindLaboratoriesQuery: { data: laboratories }
    })
  },
  args: {
    programmingPlans: [programmingPlanMultiSubstancesKind],
    yearProgrammingPlans: [programmingPlanMultiSubstancesKind],
    companies: DepartmentalCoordinator.companies,
    region: DepartmentalCoordinator.region,
    department: DepartmentalCoordinator.department,
    onChangeDismissalCandidatesChange: fn(),
    onPendingChange: fn()
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      canvas.getAllByTestId('laboratorySelect-input').length
    ).toBeGreaterThan(0);

    await expect(canvas.getByTestId('prescription-table')).toBeInTheDocument();

    const table = canvas.getByTestId('prescription-table');
    const checkbox = table.querySelector('table input[type="checkbox"]');
    await userEvent.click(checkbox!);

    const buttonAttribuer = canvas.getByTestId('attribuer-laboratoires');
    await expect(buttonAttribuer).toBeInTheDocument();
    await expect(buttonAttribuer).not.toBeDisabled();
  }
};
export const DepartmentalCoordinatorMonoAnalyteSelectionView: Story = {
  parameters: {
    preloadedState: {
      auth: {
        authUser: genAuthUser(DepartmentalCoordinator)
      }
    },
    apiClient: getMockApi({
      useFindProgrammingPlansQuery: {
        data: [programmingPlanMonoSubstancesKind]
      },
      useFindPrescriptionsQuery: {
        data: prescriptionsMonoSubstances
      },
      useFindLocalPrescriptionsQuery: {
        data: regionalPrescriptionsMonoSubstances
          .filter((_) => _.department === DepartmentalCoordinator.department)
          .map((_, index) => ({ ..._, sampleCount: index + 5 }))
      },
      useFindCompaniesQuery: { data: companies },
      useFindLaboratoriesQuery: { data: laboratories }
    })
  },
  args: {
    programmingPlans: [programmingPlanMonoSubstancesKind],
    yearProgrammingPlans: [programmingPlanMonoSubstancesKind],
    companies: DepartmentalCoordinator.companies,
    region: DepartmentalCoordinator.region,
    department: DepartmentalCoordinator.department,
    onChangeDismissalCandidatesChange: fn(),
    onPendingChange: fn()
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      canvas.getAllByTestId('laboratorySelect-input').length
    ).toBeGreaterThan(0);

    await expect(canvas.getByTestId('prescription-table')).toBeInTheDocument();

    const table = canvas.getByTestId('prescription-table');
    const checkbox = table.querySelector('table input[type="checkbox"]');
    await userEvent.click(checkbox!);

    const buttonAttribuer = canvas.getByTestId('attribuer-laboratoires');
    await expect(buttonAttribuer).toBeInTheDocument();
    await expect(buttonAttribuer).not.toBeDisabled();
  }
};
