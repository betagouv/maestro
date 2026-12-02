import type { MatrixKind } from 'maestro-shared/schema/Matrix/MatrixReferential';
import { MatrixReferentialFixture } from 'maestro-shared/test/matrixFixtures';
import { describe, expect, test } from 'vitest';
import { getMatrixSectionItems, getSubstancesSections } from './pdfService';

describe('getSubstancesSections', () => {
  const sample = {
    matrix: 'Muscle',
    monoSubstances: ['RF-00004266-PAR' as const],
    multiSubstances: []
  };

  test('affiche un seul analyte en pleine largeur', () => {
    expect(getSubstancesSections(['Copper'], sample)).toEqual({
      substancesSections: [
        { label: 'Cuivre', substances: [], withEmptyLines: false }
      ],
      substancesColClass: 'fr-col-12'
    });
  });

  test('affiche un bloc par analyte en demi-largeur dès qu’il y en a plusieurs', () => {
    expect(
      getSubstancesSections(['Mono', 'Multi', 'ANALYTE50'], sample)
    ).toEqual({
      substancesSections: [
        {
          label: 'Mono-résidu',
          substances: ['delta 3-carene'],
          withEmptyLines: false
        },
        {
          label: 'Multi-résidus dont :',
          substances: [],
          withEmptyLines: false
        },
        {
          label:
            "Dépistage : constituants d'origine animale (coa) par microscopie / confirmation : constituants d'origine animale (coa) par pcr (adn ruminant)",
          substances: [],
          withEmptyLines: false
        }
      ],
      substancesColClass: 'fr-col-6'
    });
  });

  test('affiche Any comme Mono et Multi', () => {
    expect(
      getSubstancesSections(['Mono', 'Multi'], sample).substancesSections.map(
        ({ label }) => label
      )
    ).toEqual(['Mono-résidu', 'Multi-résidus dont :']);
  });

  test('laisse des lignes vides pour Mono et Multi sans matrice', () => {
    expect(
      getSubstancesSections(['Mono', 'Multi', 'Copper'], {
        ...sample,
        matrix: ''
      }).substancesSections
    ).toEqual([
      { label: 'Mono-résidu', substances: [], withEmptyLines: true },
      { label: 'Multi-résidus', substances: [], withEmptyLines: true },
      { label: 'Cuivre', substances: [], withEmptyLines: false }
    ]);
  });
});

describe('getMatrixSectionItems', () => {
  test('rend une ligne par matrice, avec les libellés', () => {
    expect(
      getMatrixSectionItems(MatrixReferentialFixture, [
        { matrixKind: 'A00GY' as MatrixKind, matrix: 'A00GZ' },
        { matrixKind: 'Other', matrix: 'Navet' }
      ])
    ).toEqual([
      { matrixKind: 'Aulx et échalotes', matrix: 'Aulx' },
      { matrixKind: 'Autre', matrix: 'Navet' }
    ]);
  });

  test('rend une ligne vide sans matrice, pour le formulaire vierge', () => {
    expect(getMatrixSectionItems(MatrixReferentialFixture, null)).toEqual([
      { matrixKind: '', matrix: '' }
    ]);
  });
});
