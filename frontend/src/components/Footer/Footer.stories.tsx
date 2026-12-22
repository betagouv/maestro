import { cx } from '@codegouvfr/react-dsfr/fr/cx';
import { expect, fn, within } from 'storybook/test';
import preview from '../../../.storybook/preview';
import { MuiDsfrThemeProvider } from '../../App';
import Header from '../Header/Header';
import Footer from './Footer';

const meta = preview.meta({
  title: 'Components/Footer',
  component: Footer,
  args: { onSelect: fn() },
  decorators: [
    (Story) => (
      <MuiDsfrThemeProvider>
        {/*Footer requires Header to be rendered, but we hide it in the story*/}
        <div className={cx('fr-hidden')}>
          <Header />
        </div>
        <div data-testid="footer-container">
          <Story />
        </div>
      </MuiDsfrThemeProvider>
    )
  ]
});

export const Default = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const footerContainer = canvas.getByTestId('footer-container');

    await expect(
      within(footerContainer).getByTitle('Accueil')
    ).toBeInTheDocument();
  }
});
