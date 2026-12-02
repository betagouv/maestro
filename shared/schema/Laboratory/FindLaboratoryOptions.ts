import { z } from 'zod';
import { programmingPlanIdValidator } from '../ProgrammingPlan/ProgrammingPlanId';
import { ProgrammingSubPlanId } from '../ProgrammingPlan/ProgrammingSubPlan';
import { substanceKindValidator } from '../Substance/SubstanceKind';

export const FindLaboratoryOptions = z.object({
  programmingPlanIds: z.array(programmingPlanIdValidator).nullish(),
  substanceKinds: z.array(substanceKindValidator).nullish(),
  programmingSubPlanId: ProgrammingSubPlanId.nullish(),
  programmingSubPlanIds: z.array(ProgrammingSubPlanId).nullish(),
  subPlanNumberPrefix: z.string().nullish()
});

export type FindLaboratoryOptions = z.infer<typeof FindLaboratoryOptions>;
