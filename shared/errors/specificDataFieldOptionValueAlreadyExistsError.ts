import { constants } from 'node:http2';
import { HttpError } from './httpError';

export default class SpecificDataFieldOptionValueAlreadyExistsError
  extends HttpError
  implements HttpError
{
  constructor(value: string) {
    super({
      name: 'SpecificDataFieldOptionValueAlreadyExistsError',
      message: `La valeur ${value} existe déjà pour ce champ.`,
      status: constants.HTTP_STATUS_CONFLICT
    });
  }
}
