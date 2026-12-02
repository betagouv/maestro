import { z } from 'zod';
import { programmingPlanIdValidator } from './ProgrammingPlanId';
import { ProgrammingSubPlanId } from './ProgrammingSubPlan';

export const FindProgrammingSubPlanOptions = z.object({
  ids: z.array(ProgrammingSubPlanId).nullish(),
  programmingPlanId: programmingPlanIdValidator.nullish(),
  year: z.coerce.number().int().nullish()
});

export type FindProgrammingSubPlanOptions = z.infer<
  typeof FindProgrammingSubPlanOptions
>;
