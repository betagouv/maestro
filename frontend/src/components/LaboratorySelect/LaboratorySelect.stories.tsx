import type { Meta, StoryObj } from '@storybook/react-vite';
import { LaboratoryListFixture } from 'maestro-shared/test/laboratoryFixtures';
import {
  expect,
  fireEvent,
  fn,
  screen,
  userEvent,
  within
} from 'storybook/test';
import { PureLaboratorySelect } from './LaboratorySelect';

const meta = {
  title: 'Components/LaboratorySelect',
  component: PureLaboratorySelect,
  parameters: {},
  args: {
    laboratories: LaboratoryListFixture,
    onSelect: fn()
  }
} satisfies Meta<typeof PureLaboratorySelect>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByTestId('laboratorySelect-input');

    await userEvent.click(input);
    await userEvent.type(input, 'GIRPA');
    await fireEvent.keyDown(input, { key: 'ArrowDown' });
    await fireEvent.keyDown(input, { key: 'Enter' });

    await expect(args.onSelect).toHaveBeenCalled();
  }
};

export const Preselected: Story = {
  args: {
    laboratoryId: LaboratoryListFixture[0].id
  }
};

export const Required: Story = {
  args: {
    required: true
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByText('*')).toBeInTheDocument();
    await expect(canvas.getByTestId('laboratorySelect-input')).toBeRequired();
  }
};

export const Readonly: Story = {
  args: {
    laboratoryId: LaboratoryListFixture[0].id,
    readonly: true
  }
};

export const WithExcludedLaboratories: Story = {
  args: {
    // Capinov (index 2) est exclu des choix
    laboratoryIds: [LaboratoryListFixture[2].id]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByTestId('laboratorySelect-input');

    await userEvent.click(input);
    await userEvent.type(input, LaboratoryListFixture[2].name);

    await expect(screen.queryByText('Aucun laboratoire')).toBeInTheDocument();
  }
};
