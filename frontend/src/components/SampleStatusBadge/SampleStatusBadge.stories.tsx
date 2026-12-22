import { Sample11Fixture } from 'maestro-shared/test/sampleFixtures';
import preview from '../../../.storybook/preview';
import { SampleStatusBadge } from './SampleStatusBadge';

const meta = preview.meta({
  title: 'Components/SampleStatusBadge',
  component: SampleStatusBadge
});

export const Draft = meta.story({
  args: {
    sample: { ...Sample11Fixture, step: 'Draft', status: 'Draft' }
  }
});

export const CompletedConform = meta.story({
  args: {
    sample: {
      ...Sample11Fixture,
      step: 'Sent',
      status: 'Completed',
      compliance: 'Compliant'
    }
  }
});

export const CompletedNonConform = meta.story({
  args: {
    sample: {
      ...Sample11Fixture,
      step: 'Sent',
      status: 'Completed',
      compliance: 'NonCompliant'
    }
  }
});
