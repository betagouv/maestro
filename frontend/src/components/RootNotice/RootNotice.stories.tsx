import preview from '../../../.storybook/preview';
import { RootNoticeComponent } from './RootNotice';

const meta = preview.meta({
  title: 'Components/RootNotice',
  component: RootNoticeComponent
});

export const Default = meta.story({
  args: {
    notice: {
      type: 'root',
      title: 'Maintenance prévue',
      description: 'Le service sera indisponible samedi matin.'
    }
  }
});

export const Markdown = meta.story({
  args: {
    notice: {
      type: 'root',
      title: 'Maintenance prévue',
      description: `Le service sera indisponible **samedi matin**, voir les [modalités](https://example.net).

Sont concernés :
- la saisie des prélèvements
- la programmation

Du HTML brut reste du texte : <script>alert(1)</script>`
    }
  }
});
