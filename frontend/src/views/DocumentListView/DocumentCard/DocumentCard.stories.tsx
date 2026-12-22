import { genDocument } from 'maestro-shared/test/documentFixtures';
import {
  genAuthUser,
  NationalCoordinator
} from 'maestro-shared/test/userFixtures';
import preview from '../../../../.storybook/preview';
import { getMockApi } from '../../../services/mockApiClient';
import DocumentCard from './DocumentCard';

const meta = preview.meta({
  title: 'Components/DocumentCard',
  component: DocumentCard
});

export const WithoutNote = meta.story({
  parameters: {
    preloadedState: {
      auth: { authUser: genAuthUser(NationalCoordinator) }
    },
    apiClient: getMockApi({})
  },
  args: {
    document: genDocument({
      notes: undefined
    }),
    onViewNotes: () => {},
    onRemove: () => {}
  }
});

export const WithNote = meta.story({
  parameters: {
    preloadedState: {
      auth: { authUser: genAuthUser(NationalCoordinator) }
    },
    apiClient: getMockApi({})
  },
  args: {
    document: genDocument({
      notes: 'Ceci est une note pour le document.'
    }),
    onViewNotes: () => {},
    onRemove: () => {}
  }
});
