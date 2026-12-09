import { expect, test } from 'vitest';
import { toKysely2 } from './kysely.utils';

test('toKysely2', () => {
  expect(
    toKysely2({
      myAttribute: 'test',
      other_attribute: 2,
      Attribute: [1, 2, 3],
      ORM: 'orm'
    })
  ).toStrictEqual({
    my_attribute: 'test',
    other_attribute: 2,
    attribute: [1, 2, 3],
    o_r_m: 'orm'
  });
});
