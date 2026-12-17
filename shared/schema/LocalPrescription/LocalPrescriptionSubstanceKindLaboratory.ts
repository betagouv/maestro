import { z } from 'zod';
import { substanceKindValidator } from '../Substance/SubstanceKind';
import { LocalPrescriptionKey } from './LocalPrescriptionKey';

//TODO 2026-12-17 pour moi (vincent) ce truc n'est autre qu'une ligne de LaboratoryAgreement
//TODO 2026-12-17 et faudrait virer la prescription qui sert à rien, le sampleCount peut-être directement stocké dans la table programming_sub_plann
export const SubstanceKindLaboratory = z.object({
  substanceKind: substanceKindValidator,
  laboratoryId: z.guid().nullish()
});

export const LocalPrescriptionSubstanceKindLaboratory = z.object({
  ...LocalPrescriptionKey.omit({
    companySiret: true
  }).shape,
  ...SubstanceKindLaboratory.shape
});

export type SubstanceKindLaboratory = z.infer<typeof SubstanceKindLaboratory>;
export type LocalPrescriptionSubstanceKindLaboratory = z.infer<
  typeof LocalPrescriptionSubstanceKindLaboratory
>;
