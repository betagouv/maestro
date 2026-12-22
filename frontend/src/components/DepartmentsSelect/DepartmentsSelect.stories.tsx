import {
  NationalObserver,
  Sampler1Fixture
} from 'maestro-shared/test/userFixtures';
import { fn } from 'storybook/test';
import preview from '../../../.storybook/preview';
import { DepartmentsSelect } from './DepartmentsSelect';

const meta = preview.meta({
  title: 'Components/DepartmentsSelect',
  component: DepartmentsSelect,
  args: { onSelect: fn() }
});

export const Default = meta.story({
  args: {
    filters: {}
  },
  parameters: {
    preloadedState: {
      auth: { authUser: { user: Sampler1Fixture } }
    }
  }
});
export const National = meta.story({
  args: {
    filters: {}
  },
  parameters: {
    preloadedState: {
      auth: { authUser: { user: NationalObserver } }
    }
  }
});
