import { z } from 'zod';
import { DocumentKind } from '../Document/DocumentKind';
import { Laboratory } from '../Laboratory/Laboratory';
<<<<<<< HEAD
import { SachaCommunicationMethod } from '../Laboratory/SachaCommunicationMethod';
import { substanceKindValidator } from '../Substance/SubstanceKind';
=======
import { SubstanceKind } from '../Substance/SubstanceKind';
>>>>>>> ae1759c1 (feat(sacha): simplifie les échanges avec les laboratoires)
import { AnalysisDaiId } from './AnalysisDai';
import { DaiSentMethod } from './DaiSentMethod';

const analysisDaiAttemptBase = {
  id: AnalysisDaiId,
  analysisId: z.guid(),
  createdAt: z.coerce.date(),
  documents: z.array(
    z.object({ id: z.guid(), filename: z.string(), kind: DocumentKind })
  )
};

export const AnalysisDaiAttempt = z.discriminatedUnion('state', [
  z.object({ ...analysisDaiAttemptBase, state: z.literal('PENDING') }),
  z.object({
    ...analysisDaiAttemptBase,
    state: z.literal('ERROR'),
    message: z.string(),
    sentMethod: DaiSentMethod.nullable(),
    edi: z.boolean().nullable(),
    sentAt: z.coerce.date()
  }),
  z.object({
    ...analysisDaiAttemptBase,
    state: z.literal(['QUEUED', 'SENT']),
    sentMethod: DaiSentMethod,
    edi: z.boolean(),
    sentAt: z.coerce.date()
  })
]);

export type AnalysisDaiAttempt = z.infer<typeof AnalysisDaiAttempt>;

export const AnalysisDaiAnalysisGroup = z.object({
  analysisId: z.guid(),
  sample: z.object({ id: z.guid(), reference: z.string() }),
  analysis: z.object({ itemNumber: z.number(), copyNumber: z.number() }),
  sampleItem: z.object({ substanceKinds: z.array(substanceKindValidator) }),
  laboratory: Laboratory.pick({ shortName: true, name: true }).nullable(),
  attempts: z.array(AnalysisDaiAttempt),
  latestAttemptAt: z.coerce.date()
});

export type AnalysisDaiAnalysisGroup = z.infer<typeof AnalysisDaiAnalysisGroup>;

export const PaginatedAnalysisDaiAnalyses = z.object({
  analyses: z.array(AnalysisDaiAnalysisGroup),
  total: z.number().int().nonnegative()
});

export type PaginatedAnalysisDaiAnalyses = z.infer<
  typeof PaginatedAnalysisDaiAnalyses
>;
