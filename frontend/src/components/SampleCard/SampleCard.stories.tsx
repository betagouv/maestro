import { Sample11Fixture } from 'maestro-shared/test/sampleFixtures';
import preview from '../../../.storybook/preview';
import SampleCard from './SampleCard';

const meta = preview.meta({
  title: 'Components/SampleCard',
  component: SampleCard
});

export const Default = meta.story({
  args: {
    sample: Sample11Fixture
  }
});
