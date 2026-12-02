import type { Knex } from 'knex';

export const up = async (knex: Knex) => {
  await knex.raw(
    `DELETE FROM sacha_context_commemoratifs WHERE context_sigle NOT LIKE 'PR17%'`
  );
  await knex.raw(`DELETE FROM sacha_contexts WHERE sigle NOT LIKE 'PR17%'`);
};
export const down = async (_knex: Knex) => {};
