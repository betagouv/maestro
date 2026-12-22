import { LaboratoryListFixture } from 'maestro-shared/test/laboratoryFixtures';
import {
  expect,
  fireEvent,
  fn,
  screen,
  userEvent,
  within
} from 'storybook/test';
import preview from '../../../.storybook/preview';
import { getMockApi } from '../../services/mockApiClient';
import LaboratorySelect from './LaboratorySelect';

const meta = preview.meta({
  title: 'Components/LaboratorySelect',
  component: LaboratorySelect,
  parameters: {
    apiClient: getMockApi({
      useFindLaboratoriesQuery: { data: LaboratoryListFixture }
    })
  }
});

export const Default = meta.story({
  args: {
    programmingPlanId: undefined,
    onSelect: fn()
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByTestId('laboratorySelect-input');

    await userEvent.click(input);
    await userEvent.type(input, 'GIRPA');
    await fireEvent.keyDown(input, { key: 'ArrowDown' });
    await fireEvent.keyDown(input, { key: 'Enter' });

    await expect(args.onSelect).toHaveBeenCalled();
  }
});

export const Preselected = meta.story({
  args: {
    programmingPlanId: undefined,
    laboratoryId: LaboratoryListFixture[0].id,
    onSelect: fn()
  }
});

export const Required = meta.story({
  args: {
    programmingPlanId: undefined,
    required: true,
    onSelect: fn()
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByText('*')).toBeInTheDocument();
    await expect(canvas.getByTestId('laboratorySelect-input')).toBeRequired();
  }
});

export const Readonly = meta.story({
  args: {
    programmingPlanId: undefined,
    laboratoryId: LaboratoryListFixture[0].id,
    readonly: true,
    onSelect: fn()
  }
});

export const WithExcludedLaboratories = meta.story({
  args: {
    programmingPlanId: undefined,
    // Capinov (index 2) est exclu des choix
    laboratoryIds: [LaboratoryListFixture[2].id],
    onSelect: fn()
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByTestId('laboratorySelect-input');

    await userEvent.click(input);
    await userEvent.type(input, LaboratoryListFixture[2].name);

    await expect(screen.queryByText('Aucun laboratoire')).toBeInTheDocument();
  }
});
