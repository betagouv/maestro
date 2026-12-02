import { z } from 'zod';
import { MatrixKind } from '../Matrix/MatrixReferential';
import { ProgrammingSubPlanId } from '../ProgrammingPlan/ProgrammingSubPlan';
import { substanceKindValidator } from '../Substance/SubstanceKind';
export const FindLaboratoryAgreementsOptions = z.object({
  year: z.coerce.number().int().nullish(),
  programmingSubPlanIds: z.array(ProgrammingSubPlanId).nullish(),
  substanceKinds: z.array(substanceKindValidator).nullish(),
  laboratoryIds: z.array(z.guid()).nullish(),
  matrixKinds: z.array(MatrixKind).nullish(),
  withoutLab: z.boolean().nullish()
});
export type FindLaboratoryAgreementsOptions = z.infer<
  typeof FindLaboratoryAgreementsOptions
>;
