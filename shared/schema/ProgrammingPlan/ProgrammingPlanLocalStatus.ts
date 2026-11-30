import { z } from 'zod';
import { departementValidator } from '../../referential/Department';
import { Region } from '../../referential/Region';
import { ProgrammingPlanStatus } from './ProgrammingPlanStatus';

export const ProgrammingPlanLocalStatus = z.object({
  status: ProgrammingPlanStatus,
  region: Region.nullish(),
  department: departementValidator.nullish(),
  sentAt: z.coerce.date().nullish(),
  lastSentAt: z.coerce.date().nullish(),
  lastModifiedAt: z.coerce.date().nullish(),
  //FIXME 26-11-30 ces 2 attributs ne sont pas en bdd et servent peut-être à rien
  hasPendingChange: z.boolean().nullish(),
  needsResend: z.boolean().nullish()
});

export const ProgrammingPlanNationalStatus = ProgrammingPlanLocalStatus.omit({
  region: true,
  department: true
});

export const ProgrammingPlanRegionalStatus = z.object({
  ...ProgrammingPlanLocalStatus.omit({ department: true }).shape,
  region: Region
});

export const ProgrammingPlanDepartmentalStatus = z.object({
  ...ProgrammingPlanLocalStatus.shape,
  region: Region,
  department: departementValidator
});

export type ProgrammingPlanLocalStatus = z.infer<
  typeof ProgrammingPlanLocalStatus
>;
export type ProgrammingPlanNationalStatus = z.infer<
  typeof ProgrammingPlanNationalStatus
>;
export type ProgrammingPlanRegionalStatus = z.infer<
  typeof ProgrammingPlanRegionalStatus
>;
export type ProgrammingPlanDepartmentalStatus = z.infer<
  typeof ProgrammingPlanDepartmentalStatus
>;
