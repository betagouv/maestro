import z from 'zod';
import { subPlanEchantillonIdValidator } from '../ProgrammingPlan/ProgrammingPlanSampleSetting';
import { ProgrammingSubPlanId } from '../ProgrammingPlan/ProgrammingSubPlan';
import { SubPlanMatrices } from '../ProgrammingPlan/SubPlanMatrices';
import { substanceKindValidator } from '../Substance/SubstanceKind';

export const apiSubPlanEchantillonLaboratoriesValidator = z.object({
  sub_plans_id: ProgrammingSubPlanId,
  sub_plans_number: z.string(),
  sub_plans_echantillons_substance_kinds: z.array(substanceKindValidator),
  sub_plans_matrices: SubPlanMatrices,
  sub_plans_echantillons_id: subPlanEchantillonIdValidator,
  sub_plans_echantillons_checked_by: z.guid().nullable(),
  laboratories: z.array(
    z.object({
      laboratory_id: z.guid(),
      laboratory_types: z.array(
        z.enum(['CONFIRMATION', 'DETECTION', 'REFERENCE'])
      )
    })
  )
});
export type ApiSubPlanEchantillonLaboratories = z.infer<
  typeof apiSubPlanEchantillonLaboratoriesValidator
>;
