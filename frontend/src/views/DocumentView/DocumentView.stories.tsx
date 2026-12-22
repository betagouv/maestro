import {
  genAuthUser,
  NationalCoordinator
} from 'maestro-shared/test/userFixtures';
import preview from '../../../.storybook/preview';
import { getMockApi } from '../../services/mockApiClient';
import DocumentView from './DocumentView';

const meta = preview.meta({
  title: 'Views/DocumentView',
  component: DocumentView
});

export const NewDocument = meta.story({
  parameters: {
    preloadedState: {
      auth: { authUser: genAuthUser(NationalCoordinator) }
    },
    apiClient: getMockApi({})
  }
  // play: async ({ canvasElement }) => {
  //   const canvas = within(canvasElement);
  // }
});
