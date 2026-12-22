import { expect, fn, within } from 'storybook/test';
import preview from '../../../../.storybook/preview';
import { FieldsTable } from './FieldsTable';
import { storyFields } from './storyFixtures';

const meta = preview.meta({
  title: 'Views/SpecificDataFields/FieldsTable',
  component: FieldsTable,
  args: {
    fields: storyFields,
    readOnly: false,
    onDelete: fn(),
    onAdd: fn(),
    onEdit: fn()
  }
});

export const Default = meta.story();

export const Empty = meta.story({
  args: {
    fields: []
  }
});

export const ReadOnly = meta.story({
  args: {
    readOnly: true
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      canvas.queryByTitle('Ajouter un descripteur')
    ).not.toBeInTheDocument();
    await expect(canvas.queryAllByTitle('Supprimer')).toHaveLength(0);
    await expect(canvas.getAllByTitle('Consulter')).toHaveLength(
      storyFields.length
    );
  }
});
