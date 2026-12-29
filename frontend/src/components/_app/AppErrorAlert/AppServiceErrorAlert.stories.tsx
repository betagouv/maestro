import type { ComponentProps } from 'react';
import preview from '../../../../.storybook/preview';
import AppServiceErrorAlert from './AppServiceErrorAlert';

const meta = preview.meta({
  title: 'Components/AppServiceErrorAlert',
  component: AppServiceErrorAlert
});
type Args = ComponentProps<typeof AppServiceErrorAlert>;

export const Default = meta.story({
  args: {} as Args
});
export const MaestroApiError = meta.story({
  args: {
    call: {
      isError: true,
      error: {
        status: 400,
        data: {
          type: 'maestro-api-error',
          message: "Message d'erreur venant de l'api"
        }
      }
    }
  } as Args
});
