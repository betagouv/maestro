import type { SevesId } from 'maestro-shared/schema/Sample/Seves';
import { expect, within } from 'storybook/test';
import preview from '../../../../.storybook/preview';
import { SampleSeves } from './SampleSeves';

const meta = preview.meta({
  title: 'Views/SampleView/SampleSeves',
  component: SampleSeves
});

export const FicheCreee = meta.story({
  args: {
    sample: {
      seves: { id: 123456 as SevesId, numero: '123456' },
      sevesNotice: null,
      reference: 'GS-08-24-313-A'
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/Fiche Sèves créée/)).toBeInTheDocument();
    await expect(canvas.getByText('Voir la fiche')).toBeInTheDocument();
  }
});

export const CreationConseillee = meta.story({
  args: {
    sample: {
      seves: null,
      sevesNotice: 'recommended',
      reference: 'GS-08-24-313-A'
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText("Création d'une fiche Sèves conseillée.")
    ).toBeInTheDocument();
  }
});

export const DepassementLmr = meta.story({
  args: {
    sample: {
      seves: null,
      sevesNotice: 'lmrExceeded',
      reference: 'GS-08-24-313-A'
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText('Dépassement de LMR détecté.')
    ).toBeInTheDocument();
  }
});

export const AucunResidu = meta.story({
  args: {
    sample: {
      seves: null,
      sevesNotice: null,
      reference: 'GS-08-24-313-A'
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.queryByText("Création d'une fiche Sèves conseillée")
    ).not.toBeInTheDocument();
  }
});
