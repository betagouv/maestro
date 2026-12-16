import { z } from 'zod';
import { SampleItemRecipientKind } from '../Sample/SampleItemRecipientKind';
import {
  type SubstanceKind,
  substanceKindValidator
} from '../Substance/SubstanceKind';

export const planEchantillonIdValidator = z.uuidv4().brand('planEchantillonId');
export type PlanEchantillonId = z.infer<typeof planEchantillonIdValidator>;

export const subPlanEchantillonIdValidator = z
  .uuidv4()
  .brand('subPlanEchantillonId');
export type SubPlanEchantillonId = z.infer<
  typeof subPlanEchantillonIdValidator
>;

export const ProgrammingPlanSampleCopySetting = z.object({
  required: z.boolean(),
  recipientKinds: z
    .array(SampleItemRecipientKind)
    .min(1, 'Veuillez sélectionner au moins un destinataire.')
});
export type ProgrammingPlanSampleCopySetting = z.infer<
  typeof ProgrammingPlanSampleCopySetting
>;

export const programmingPlanEchantillonSettingValidator = z.object({
  substanceKinds: z.array(substanceKindValidator),
  copies: z.tuple([
    z.object({
      required: z.literal(true),
      recipientKinds: z.tuple([z.literal('Laboratory')])
    }),
    ProgrammingPlanSampleCopySetting,
    ProgrammingPlanSampleCopySetting
  ])
});
export type ProgrammingPlanSampleSetting = z.infer<
  typeof programmingPlanEchantillonSettingValidator
>;

export const groupSubstanceKindsBySample = (
  samples: Pick<ProgrammingPlanSampleSetting, 'substanceKinds'>[] | null,
  groupableSubstanceKinds: SubstanceKind[]
): SubstanceKind[][] => {
  const assigned = new Set<SubstanceKind>();
  const groups: SubstanceKind[][] = [];
  for (const substanceKinds of [
    ...(samples ?? []).map((sample) => sample.substanceKinds),
    ...groupableSubstanceKinds.map((substanceKind) => [substanceKind])
  ]) {
    const group = substanceKinds.filter(
      (substanceKind) =>
        groupableSubstanceKinds.includes(substanceKind) &&
        !assigned.has(substanceKind)
    );
    for (const substanceKind of group) {
      assigned.add(substanceKind);
    }
    if (group.length > 0) {
      groups.push(group);
    }
  }

  return groups;
};

export const ProgrammingPlanSampleMaxCount = 10;

export const defaultProgrammingPlanSample: ProgrammingPlanSampleSetting = {
  substanceKinds: [],
  copies: [
    { required: true, recipientKinds: ['Laboratory'] },
    { required: false, recipientKinds: ['Sampler', 'Operator'] },
    { required: false, recipientKinds: ['Sampler', 'Operator'] }
  ]
};
