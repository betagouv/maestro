import { z } from 'zod';
import { programmingPlanIdValidator } from '../ProgrammingPlan/ProgrammingPlanId';
import { ProgrammingSubPlanId } from '../ProgrammingPlan/ProgrammingSubPlan';
import { SubstanceKind } from '../Substance/SubstanceKind';

export const FindLaboratoryOptions = z.object({
  programmingPlanIds: z.array(programmingPlanIdValidator).nullish(),
  substanceKinds: z.array(SubstanceKind).nullish(),
  programmingSubPlanId: ProgrammingSubPlanId.nullish(),
  programmingSubPlanIds: z.array(ProgrammingSubPlanId).nullish(),
  subPlanNumberPrefix: z.string().nullish()
});

export type FindLaboratoryOptions = z.infer<typeof FindLaboratoryOptions>;
