import preview from '../../../.storybook/preview';
import { DashboardNotice } from './DashboardNotice';

const meta = preview.meta({
  title: 'Views/DashboardView/DashboardNotice',
  component: DashboardNotice
});

export const Default = meta.story({
  args: {
    description: `Merci pour vos retours`,
    className: ''
  }
});

export const Markdown = meta.story({
  args: {
    description: `Un mot en **gras**, un autre en *italique* et un [lien](https://example.net).

Les nouveautés :
- première nouveauté
- seconde nouveauté

Les étapes :
1. première étape
2. seconde étape

Du HTML brut reste du texte : <script>alert(1)</script>`,
    className: ''
  }
});
