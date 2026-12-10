type CamelToSnakeCase<S extends string> = S extends `${infer T}${infer U}`
  ? `${T extends Capitalize<T> ? '_' : ''}${Lowercase<T>}${CamelToSnakeCase<U>}`
  : S;

export const toKysely2String = <T extends string>(
  value: T
): CamelToSnakeCase<T> =>
  (value[0].toLowerCase() +
    value
      .slice(1)
      .replace(
        /[A-Z]/g,
        (match) => `_${match.toLowerCase()}`
      )) as CamelToSnakeCase<T>;

type CamelToSnakeObject<M extends Record<string, any>> = {
  [K in keyof M as CamelToSnakeCase<K & string>]: M[K];
};
export const toKysely2 = <T extends Record<string, any>>(
  any: T
): CamelToSnakeObject<T> => {
  return Object.entries(any).reduce(
    (acc, [key, value]) => {
      acc[toKysely2String(key)] = value;
      return acc;
    },
    {} as Record<string, any>
  ) as unknown as CamelToSnakeObject<T>;
};
