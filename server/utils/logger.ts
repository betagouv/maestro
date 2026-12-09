import { assertUnreachable } from 'maestro-shared/utils/typescript';
import type { LogLevel } from './config';

const numberToDoubleCharString = (param: number): string =>
  param.toString(10).padStart(2, '0');
const newDateFormated = (date = new Date()): string => {
  const year = date.getFullYear();
  const month = numberToDoubleCharString(date.getMonth() + 1);
  const day = numberToDoubleCharString(date.getDate());
  const hour = numberToDoubleCharString(date.getUTCHours());
  const minute = numberToDoubleCharString(date.getMinutes());
  const seconds = numberToDoubleCharString(date.getSeconds());

  return `${year}-${month}-${day} ${hour}:${minute}:${seconds}`;
};

export const consoleOverride = (logLevel: LogLevel, color = true): void => {
  console.info = () => {};
  console.warn = () => {};
  console.error = () => {};
  console.debug = () => {};

  switch (logLevel) {
    // biome-ignore lint/suspicious/noFallthroughSwitchClause: comportement attendu
    case 'DEBUG':
      console.debug = (...args) =>
        // biome-ignore lint/suspicious/noConsole: comportement attendu
        console.log(
          newDateFormated(),
          color ? '[\x1b[36mdebug\x1b[0m]' : '[debug]',
          ...args
        );
    // biome-ignore lint/suspicious/noFallthroughSwitchClause: comportement attendu
    case 'INFO':
      console.info = (...args) =>
        // biome-ignore lint/suspicious/noConsole: comportement attendu
        console.log(
          newDateFormated(),
          color ? '[\x1b[32minfo\x1b[0m]' : '[info]',
          ...args
        );
    // biome-ignore lint/suspicious/noFallthroughSwitchClause: comportement attendu
    case 'WARNING':
      console.warn = (...args) =>
        // biome-ignore lint/suspicious/noConsole: comportement attendu
        console.log(
          newDateFormated(),
          color ? '[\x1b[33mwarn\x1b[0m]' : '[warn]',
          ...args
        );
    case 'ERROR':
      console.error = (...args) =>
        // biome-ignore lint/suspicious/noConsole: comportement attendu
        console.log(
          newDateFormated(),
          color ? '[\x1b[31merror\x1b[0m]' : '[error]',
          ...args
        );
      break;
    default:
      assertUnreachable(logLevel);
  }
};
