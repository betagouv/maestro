import type { SampleChecked } from 'maestro-shared/schema/Sample/Sample';
import {
  DAOAInProgressProgrammingPlanFixture,
  PPVValidatedProgrammingPlanFixture
} from 'maestro-shared/test/programmingPlanFixtures';
import {
  genSampleItem,
  Sample11Fixture,
  SampleDAOA1Fixture
} from 'maestro-shared/test/sampleFixtures';
import {
  DepartmentalCoordinator,
  genAuthUser,
  Sampler1Fixture
} from 'maestro-shared/test/userFixtures';
import { expect, fn, within } from 'storybook/test';
import preview from '../../../../.storybook/preview';
import { getMockApi } from '../../../services/mockApiClient';
import SampleOverview from './SampleOverview';
import './SampleOverview.scss';

const apiClient = getMockApi({
  useUpdateSampleMutation: [fn(), { isSuccess: false }],
  useUpdateSampleComplianceMutation: [fn(), {}]
});

const meta = preview.meta({
  title: 'Views/SampleView/SampleOverview',
  component: SampleOverview,
  parameters: {
    apiClient
  }
});

const COMPLIANCE_TITLE = 'Conformité globale du prélèvement';

const expectComplianceFormVisible = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  await expect(canvas.getAllByText(COMPLIANCE_TITLE)).toHaveLength(2);
};

const expectComplianceFormHidden = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  await expect(canvas.queryByText(COMPLIANCE_TITLE)).not.toBeInTheDocument();
};

export const DAOACompleted = meta.story({
  args: {
    sample: {
      ...SampleDAOA1Fixture,
      status: 'Completed' as const,
      region: DepartmentalCoordinator.region,
      items: [
        genSampleItem({
          sampleId: SampleDAOA1Fixture.id,
          itemNumber: 1,
          copyNumber: 1,
          substanceKinds: ['Mono'],
          analysis: {
            status: 'Completed',
            compliance: true,
            notesOnCompliance: null
          }
        }),
        genSampleItem({
          sampleId: SampleDAOA1Fixture.id,
          itemNumber: 2,
          copyNumber: 1,
          substanceKinds: ['Multi'],
          analysis: {
            status: 'Completed',
            compliance: true,
            notesOnCompliance: null
          }
        }),
        genSampleItem({
          sampleId: SampleDAOA1Fixture.id,
          itemNumber: 3,
          copyNumber: 1,
          substanceKinds: ['Copper'],
          analysis: {
            status: 'NotAdmissible',
            compliance: true,
            notesOnCompliance: null
          }
        })
      ]
    } as SampleChecked
  },
  parameters: {
    preloadedState: {
      auth: { authUser: genAuthUser(DepartmentalCoordinator) }
    }
  },
  play: async ({ canvasElement }) => {
    await expectComplianceFormHidden(canvasElement);
  }
});

export const DAOAItemsAchievedStatusInReview = meta.story({
  args: {
    sample: {
      ...SampleDAOA1Fixture,
      status: 'InReview' as const,
      region: DepartmentalCoordinator.region,
      items: [
        genSampleItem({
          sampleId: SampleDAOA1Fixture.id,
          itemNumber: 1,
          copyNumber: 1,
          substanceKinds: ['Mono'],
          analysis: {
            status: 'Completed',
            compliance: true,
            notesOnCompliance: null
          }
        }),
        genSampleItem({
          sampleId: SampleDAOA1Fixture.id,
          itemNumber: 2,
          copyNumber: 1,
          substanceKinds: ['Multi'],
          analysis: {
            status: 'Completed',
            compliance: false,
            notesOnCompliance: null
          }
        }),
        genSampleItem({
          sampleId: SampleDAOA1Fixture.id,
          itemNumber: 3,
          copyNumber: 1,
          substanceKinds: ['Copper'],
          analysis: {
            status: 'NotAdmissible',
            compliance: true,
            notesOnCompliance: null
          }
        })
      ]
    } as SampleChecked
  },
  parameters: {
    preloadedState: {
      auth: { authUser: genAuthUser(DepartmentalCoordinator) }
    },
    apiClient: getMockApi({
      useUpdateSampleMutation: [fn(), { isSuccess: false }],
      useUpdateSampleComplianceMutation: [fn(), {}],
      useGetProgrammingPlanQuery: () => ({
        data: DAOAInProgressProgrammingPlanFixture
      })
    })
  },
  play: async ({ canvasElement }) => {
    await expectComplianceFormVisible(canvasElement);
  }
});

export const DAOAItemsNotAchieved = meta.story({
  args: {
    sample: {
      ...SampleDAOA1Fixture,
      status: 'InReview' as const,
      region: DepartmentalCoordinator.region,
      items: [
        genSampleItem({
          sampleId: SampleDAOA1Fixture.id,
          itemNumber: 1,
          copyNumber: 1,
          substanceKinds: ['Mono'],
          analysis: {
            status: 'InReview',
            compliance: true,
            notesOnCompliance: null
          }
        }),
        genSampleItem({
          sampleId: SampleDAOA1Fixture.id,
          itemNumber: 2,
          copyNumber: 1,
          substanceKinds: ['Multi'],
          analysis: {
            status: 'Completed',
            compliance: true,
            notesOnCompliance: null
          }
        }),
        genSampleItem({
          sampleId: SampleDAOA1Fixture.id,
          itemNumber: 3,
          copyNumber: 1,
          substanceKinds: ['Copper'],
          analysis: {
            status: 'NotAdmissible',
            compliance: true,
            notesOnCompliance: null
          }
        })
      ]
    } as SampleChecked
  },
  parameters: {
    preloadedState: {
      auth: { authUser: genAuthUser(DepartmentalCoordinator) }
    }
  },
  play: async ({ canvasElement }) => {
    await expectComplianceFormHidden(canvasElement);
  }
});

export const PPV = meta.story({
  args: {
    sample: {
      ...Sample11Fixture,
      status: 'InReview' as const,
      region: Sampler1Fixture.region,
      items: [
        genSampleItem({
          sampleId: Sample11Fixture.id,
          copyNumber: 1,
          analysis: {
            status: 'Completed',
            compliance: true,
            notesOnCompliance: null
          }
        })
      ]
    } as SampleChecked
  },
  parameters: {
    preloadedState: {
      auth: { authUser: genAuthUser(Sampler1Fixture) }
    },
    apiClient: getMockApi({
      useUpdateSampleMutation: [fn(), { isSuccess: false }],
      useUpdateSampleComplianceMutation: [fn(), {}],
      useGetProgrammingPlanQuery: () => ({
        data: PPVValidatedProgrammingPlanFixture
      })
    })
  },
  play: async ({ canvasElement }) => {
    await expectComplianceFormHidden(canvasElement);
  }
});
