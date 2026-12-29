import type { Kysely } from 'kysely';
import type { PartialResidue } from 'maestro-shared/schema/Analysis/Residue/Residue';
import z from 'zod';
import type { DB } from './kysely.types2';

export interface AnalysisErrorsResidues {
  old: Omit<PartialResidue, 'analysisId'>[];
  new: Omit<PartialResidue, 'analysisId'>[];
}

export type NewKyselyMaestro = Kysely<DB>;

const sachaResidueIdValidator = z.string().brand<'SachaResidueId'>();
export type SachaResidueId = z.infer<typeof sachaResidueIdValidator>;
