import z from 'zod';

export const programmingPlanIdValidator = z.guid().brand('ProgrammingPlanId');
export type ProgrammingPlanId = z.infer<typeof programmingPlanIdValidator>;
