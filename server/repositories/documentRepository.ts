import { isNil, omit, omitBy } from 'lodash-es';
import { DocumentChecked } from 'maestro-shared/schema/Document/Document';
import type { FindDocumentOptions } from 'maestro-shared/schema/Document/FindDocumentOptions';
import { toKysely2 } from '../utils/kysely.utils';
import { knexInstance as db } from './db';
import { kysely } from './kysely';
import type { NewKyselyMaestro } from './kysely.helpers';
import type { KyselyMaestro } from './kysely.type';
import { sampleDocumentsTable } from './sampleRepository';

const documentsTable = 'documents';
export const documentProgrammingPlansTable = 'document_programming_plans';

export const Documents = () => db<DocumentChecked>(documentsTable);

const findUnique = async (id: string): Promise<DocumentChecked | undefined> => {
  console.info('Find document', id);
  return Documents()
    .select(
      `${documentsTable}.*`,
      db.raw(
        `coalesce(array_agg(${documentProgrammingPlansTable}.programming_plan_id) filter (where ${documentProgrammingPlansTable}.programming_plan_id is not null), '{}') as programming_plan_ids`
      )
    )
    .where({ id })
    .leftJoin(
      documentProgrammingPlansTable,
      `${documentsTable}.id`,
      `${documentProgrammingPlansTable}.document_id`
    )
    .groupBy('id')
    .first()
    .then((_) => _ && DocumentChecked.parse(omitBy(_, isNil)));
};

const findMany = async (
  findOptions: FindDocumentOptions
): Promise<DocumentChecked[]> => {
  console.info('Find documents', omitBy(omit(findOptions, 'sampleId'), isNil));
  return Documents()
    .select(
      `${documentsTable}.*`,
      db.raw(
        `coalesce(array_agg(${documentProgrammingPlansTable}.programming_plan_id) filter (where ${documentProgrammingPlansTable}.programming_plan_id is not null), '{}') as programming_plan_ids`
      )
    )
    .leftJoin(
      documentProgrammingPlansTable,
      `${documentsTable}.id`,
      `${documentProgrammingPlansTable}.document_id`
    )
    .groupBy('id')
    .orderBy(`${documentsTable}.created_at`, 'desc')
    .modify((query) => {
      if (findOptions.sampleId) {
        query
          .join(
            sampleDocumentsTable,
            `${documentsTable}.id`,
            `${sampleDocumentsTable}.document_id`
          )
          .where('sample_id', '=', findOptions.sampleId);
      }
      if (findOptions.kinds) {
        query.whereIn('kind', findOptions.kinds);
      }
      if (findOptions.year) {
        const year = findOptions.year;
        query.where(function () {
          this.where(`${documentsTable}.year`, '=', year).orWhereExists(
            db(`${documentProgrammingPlansTable} as dpp`)
              .join(
                'programming_plans as pp',
                'pp.id',
                'dpp.programming_plan_id'
              )
              .whereRaw(`dpp.document_id = ${documentsTable}.id`)
              .where('pp.year', '=', year)
          );
        });
      }
      if (findOptions.programmingPlanIds) {
        if (findOptions.includeNoProgrammingPlan) {
          query.where(function () {
            this.whereIn(
              `${documentProgrammingPlansTable}.programming_plan_id`,
              findOptions.programmingPlanIds!
            ).orWhereNull(
              `${documentProgrammingPlansTable}.programming_plan_id`
            );
          });
        } else {
          query.whereIn(
            `${documentProgrammingPlansTable}.programming_plan_id`,
            findOptions.programmingPlanIds
          );
        }
      } else {
        query.whereNull(`${documentProgrammingPlansTable}.programming_plan_id`);
      }
    })
    .then((documents) =>
      documents.map((_: DocumentChecked) =>
        DocumentChecked.parse(omitBy(_, isNil))
      )
    );
};
const insertNewKysely2 = async (
  document: DocumentChecked,
  trx: NewKyselyMaestro
): Promise<void> => {
  console.info('Insert document', document.id);
  await trx
    .insertInto('documents')
    .values(toKysely2(omit(document, 'programmingPlanIds')))
    .execute();
  if (document.programmingPlanIds?.length) {
    const documentProgrammingPlans = document.programmingPlanIds.map(
      (programmingPlanId) => ({
        document_id: document.id,
        programming_plan_id: programmingPlanId
      })
    );
    await trx
      .insertInto('document_programming_plans')
      .values(documentProgrammingPlans)
      .execute();
  }
};
const insert = async (
  document: DocumentChecked,
  trx: KyselyMaestro = kysely
): Promise<void> => {
  console.info('Insert document', document.id);
  await trx
    .insertInto('documents')
    .values(omit(document, 'programmingPlanIds'))
    .execute();
  if (document.programmingPlanIds?.length) {
    const documentProgrammingPlans = document.programmingPlanIds.map(
      (programmingPlanId) => ({
        documentId: document.id,
        programmingPlanId
      })
    );
    await trx
      .insertInto('documentProgrammingPlans')
      .values(documentProgrammingPlans)
      .execute();
  }
};

const update = async (
  document: DocumentChecked,
  trx: KyselyMaestro = kysely
): Promise<void> => {
  console.info('Update document', document.id);
  await trx
    .updateTable('documents')
    .set(omit(document, 'programmingPlanIds'))
    .where('id', '=', document.id)
    .execute();
  await trx
    .deleteFrom('documentProgrammingPlans')
    .where('documentId', '=', document.id)
    .execute();
  if (document.programmingPlanIds?.length) {
    const documentProgrammingPlans = document.programmingPlanIds.map(
      (programmingPlanId) => ({
        documentId: document.id,
        programmingPlanId
      })
    );
    await trx
      .insertInto('documentProgrammingPlans')
      .values(documentProgrammingPlans)
      .execute();
  }
};

const deleteOne = async (id: string): Promise<void> => {
  console.info('Delete document', id);
  await Documents().where({ id }).delete();
};

export const documentRepository = {
  insert,
  insertNewKysely2,
  update,
  findMany,
  findUnique,
  deleteOne
};
