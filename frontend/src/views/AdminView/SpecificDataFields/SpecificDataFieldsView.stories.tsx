import { genAuthUser } from 'maestro-shared/test/userFixtures';
import { expect, within } from 'storybook/test';
import preview from '../../../../.storybook/preview';
import { getMockApi } from '../../../services/mockApiClient';
import { SpecificDataFieldsView } from './SpecificDataFieldsView';
import { storyFields } from './storyFixtures';

const meta = preview.meta({
  title: 'Views/SpecificDataFields/SpecificDataFieldsView',
  component: SpecificDataFieldsView,
  parameters: {
    preloadedState: {
      auth: { authUser: genAuthUser({ userRole: 'AdministratorMaestro' }) }
    },
    apiClient: getMockApi({
      useFindAllFieldConfigsQuery: { data: storyFields }
    })
  }
});

export const Default = meta.story();

export const Empty = meta.story({
  parameters: {
    apiClient: getMockApi({
      useFindAllFieldConfigsQuery: { data: [] }
    })
  }
});

export const ReadOnlyForNationalCoordinator = meta.story({
  parameters: {
    preloadedState: {
      auth: { authUser: genAuthUser({ userRole: 'NationalCoordinator' }) }
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      canvas.queryByText('Importer un référentiel Sacha (DS01 ou RP01)')
    ).not.toBeInTheDocument();
    await expect(
      canvas.queryByTitle('Ajouter un descripteur')
    ).not.toBeInTheDocument();
    await expect(canvas.queryAllByTitle('Supprimer')).toHaveLength(0);
  }
});
