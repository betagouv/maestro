import {
  CompanyFixture,
  genCompany
} from 'maestro-shared/test/companyFixtures';
import {
  expect,
  fireEvent,
  fn,
  mocked,
  userEvent,
  within
} from 'storybook/test';
import type { Mock } from 'vitest';
import preview from '../../../.storybook/preview';
import { getMockApi } from '../../services/mockApiClient';
import CompanySearch from './CompanySearch';

const meta = preview.meta({
  title: 'Components/CompanySearch',
  component: CompanySearch,
  parameters: {
    apiClient: getMockApi({
      useLazySearchCompaniesQuery: [
        [
          {
            siren: '12341234123421341234',
            nom_complet: 'Test 1',
            siege: {
              activite_principale: '62.02A',
              adresse: '12 RTE DE BEAUREGARD 21500 MONTVAL',
              code_postal: '21500',
              commune: '',
              departement: '',
              numero_voie: '12',
              type_voie: 'RUE',
              libelle_voie: 'DE BEAUREGARD',
              libelle_commune: 'MONTVAL',
              region: '',
              siret: '1234123412342134'
            },
            activite_principale: '01.15Z'
          }
        ],
        {}
      ]
    })
  }
});

export const Default = meta.story({
  args: {
    onSelect: fn()
  },

  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const select = canvas.getByTestId('companySearch-input');
    await userEvent.click(select);
    await userEvent.type(select, 'test1');

    await fireEvent.keyDown(select, { key: 'ArrowDown' });
    await fireEvent.keyDown(select, { key: 'Enter' });

    await expect(
      canvas.queryByText('Test 1 • 1234123412342134')
    ).toBeInTheDocument();
  }
});

export const InError = meta.story({
  args: {
    onSelect: fn()
  },
  parameters: {
    apiClient: getMockApi({
      useLazySearchCompaniesQuery: [[], { isError: true }]
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.queryByText(
        `L'API Recherche d'entreprises semble inaccessible. Veuillez réessayer ultérieurement.`
      )
    ).toBeInTheDocument();
  }
});
export const Multi = meta.story({
  args: {
    onSelect: fn(),
    multi: true,
    companies: [CompanyFixture, genCompany(), genCompany(), genCompany()]
  }
});

export const MultiCannotSelectSameCompanyTwice = meta.story({
  args: {
    onSelect: fn(),
    multi: true,
    initialValue: [{ ...CompanyFixture }],
    companies: [CompanyFixture, genCompany(), genCompany()]
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const select = canvas.getByTestId('companySearch-input');

    await userEvent.click(select);
    await userEvent.type(select, CompanyFixture.name);
    await fireEvent.keyDown(select, { key: 'ArrowDown' });
    await fireEvent.keyDown(select, { key: 'Enter' });

    const onSelectMock = args.onSelect as Mock;
    for (const call of mocked(onSelectMock).mock.calls) {
      const [selected] = call;
      await expect(selected.length).toBeLessThanOrEqual(1);
    }
  }
});
