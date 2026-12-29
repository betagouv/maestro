import Alert from '@codegouvfr/react-dsfr/Alert';
import { cx } from '@codegouvfr/react-dsfr/fr/cx';
import type {
  HttpError,
  MaestroApiError
} from 'maestro-shared/errors/httpError';
import { z } from 'zod';

type Props =
  | {
      call: {
        isError: boolean;
        error?: unknown;
      };
      message?: never;
    }
  | { message: string; call?: never };

function isErrorWithMessage(error: unknown): error is { data: HttpError } {
  return z
    .object({
      status: z.number(),
      data: z.object({
        name: z.string(),
        message: z.string()
      })
    })
    .safeParse(error).success;
}

function isMaestroApiError(
  error: unknown
): error is { data: MaestroApiError<string> } {
  return z
    .object({
      status: z.number(),
      data: z.object({
        type: z.literal('maestro-api-error'),
        message: z.string(),
        extra: z.any().optional(),
        detail: z.string().optional()
      })
    })
    .safeParse(error).success;
}

const AppServiceErrorAlert = ({ call, message }: Props) => {
  if (!call?.isError && !message) {
    return null;
  }

  let messageToDisplay: string;
  if (message) {
    messageToDisplay = message;
  } else if (isErrorWithMessage(call?.error)) {
    messageToDisplay = call.error.data.message;
  } else if (isMaestroApiError(call?.error)) {
    // TODO 2026-12-29 ici on peut être plus intelligent et afficher des erreurs un peu plus complexes en fonction des trucs que l'on reçoit dans le MaestroApiError
    messageToDisplay = call.error.data.message;
  } else {
    messageToDisplay = 'Une erreur est survenue, veuillez réessayer.';
  }

  return (
    <Alert
      severity="error"
      className={cx('fr-mb-2w')}
      small={true}
      description={messageToDisplay}
    />
  );
};

export default AppServiceErrorAlert;
