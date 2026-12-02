import type { Knex } from 'knex';

export const up = async (knex: Knex) => {
  const newMatrices: Record<string, string[]> = {
    'Aliments composés': [
      'AC ruminants',
      'AC veaux, agneaux ou chevreaux',
      'AC porcins',
      'AC volailles',
      'AC lapins, chevaux ou autres',
      'AC poissons',
      'Aliments minéraux',
      'Aliments médicamenteux',
      'AC volailles supplémentés',
      'AC lapins supplémentés',
      'Additifs ou prémélanges supplémentés',
      'AC volailles blancs',
      'AC lapins blancs',
      'Additifs ou prémélanges blancs'
    ],
    Petfood: [
      'Petfood carnivores domestiques',
      'Petfood hors carnivores domestiques',
      'Mélanges de graines entières pour oiseaux'
    ],
    'Matières premières végétales': [
      'Matières premières végétales',
      'Maïs ou dérivés',
      'Céréales ou dérivés hors maïs',
      '(Oléo)protéagineux ou dérivés hors huiles végétales',
      'Lin ou dérivés',
      'Huiles végétales ou dérivés',
      'Autres produits végétaux ou de fermentation',
      'Drêches',
      'Algues ou halophytes',
      'Ensilages',
      'Fourrages',
      'Fourrages déshydratés'
    ],
    'Matières premières animales': [
      'Farine de poisson',
      'Huile de poisson',
      'PAT',
      'Produits sanguins',
      'Graisses fondues',
      'Ovoproduits ou produits laitiers',
      'Gélatine'
    ],
    'Additifs et autres matières premières': [
      'Additifs ou prémélanges',
      'MP minérales',
      'Anciennes denrées alimentaires'
    ]
  };

  for (const category of Object.keys(newMatrices)) {
    const category_id = category.toUpperCase();
    await knex.raw(
      `INSERT INTO matrix_kinds (code, "label", deprecated) VALUES (?, ?, false) `,
      [category_id, category]
    );
    for (const matrice of newMatrices[category]) {
      const matrice_id = matrice.toUpperCase();
      await knex.raw(
        `INSERT INTO matrices (code, "label", deprecated, sacha_sigle) VALUES (?, ?, false, null) `,
        [matrice_id, matrice]
      );
      await knex.raw(
        `INSERT INTO matrix_kind_matrices (matrix_kind_code, matrix_code) VALUES (?, ?) `,
        [category_id, matrice_id]
      );
    }
  }
};
export const down = async (_knex: Knex) => {};
