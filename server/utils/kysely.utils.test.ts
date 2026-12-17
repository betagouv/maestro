import { expect, test } from 'vitest';
import { fromKysely2ToLegacyKysely, toKysely2 } from './kysely.utils';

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

test('fromKysely2ToLegacyKysely', () => {
  expect(
    fromKysely2ToLegacyKysely({
      myAttribute: 'test',
      other_attribute: 2,
      Attribute: [1, 2, 3],
      ORM: 'orm'
    })
  ).toStrictEqual({
    myAttribute: 'test',
    otherAttribute: 2,
    Attribute: [1, 2, 3],
    ORM: 'orm'
  });
});
// FIXME pour revue avec Vincent, ce cas ne se produit jamais pour nous avec les champs en BDD, mais je préfère être sûr
// FIX possible : on throw une erreur si ça commence par une Majuscule côté toKysely2. Moche mais au moins on sera prévenu
test.fails('destructive case', () => {
  const tested = {
    Attribute: [1, 2, 3]
  };
  expect(fromKysely2ToLegacyKysely(toKysely2(tested))).toStrictEqual(tested);
});
