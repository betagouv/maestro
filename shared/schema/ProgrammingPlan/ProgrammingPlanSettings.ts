import { intersection, isNil, pick, uniq } from 'lodash-es';
import { z } from 'zod';
import { SSD2Id } from '../../referential/Residue/SSD2Id';
import { SubPlanStages } from '../../referential/Stage';
import { refineSchema } from '../../utils/zod';
import {
  type SubstanceKind,
  substanceKindValidator
} from '../Substance/SubstanceKind';
import { ProgrammingPlanContext } from './Context';
import {
  ProgrammingPlanSampleMaxCount,
  programmingPlanEchantillonSettingValidator
} from './ProgrammingPlanSampleSetting';
import { SampleProcedure } from './SampleProcedure';
import { SubPlanMatrices } from './SubPlanMatrices';

export const ProgrammingPlanSettingKey = z.enum([
  'stages',
  'substanceKinds',
  'matrices',
  'context',
  'programmingInstruction',
  'notes',
  'monoSubstances',
  'multiSubstances',
  'sampleProcedure',
  'echantillons',
  'delegated'
]);
export type ProgrammingPlanSettingKey = z.infer<
  typeof ProgrammingPlanSettingKey
>;

export const ProgrammingPlanRequiredSettingKey =
  ProgrammingPlanSettingKey.exclude([
    'programmingInstruction',
    'notes',
    'monoSubstances',
    'multiSubstances',
    'sampleProcedure'
  ]);
export type ProgrammingPlanRequiredSettingKey = z.infer<
  typeof ProgrammingPlanRequiredSettingKey
>;

const Substances = refineSchema(
  z.array(SSD2Id),
  (substances) => uniq(substances).length === substances.length,
  'Une substance ne peut apparaître qu’une fois.'
);

export const ProgrammingPlanSettings = z.object({
  stages: SubPlanStages.nullable(),
  stagesManaged: z.boolean(),
  substanceKinds: z.array(substanceKindValidator).nullable(),
  substanceKindsManaged: z.boolean(),
  echantillons: z
    .array(programmingPlanEchantillonSettingValidator)
    .max(ProgrammingPlanSampleMaxCount)
    .nullable(),
  echantillonsManaged: z.boolean(),
  matrices: SubPlanMatrices.nullable(),
  matricesManaged: z.boolean(),
  context: ProgrammingPlanContext.nullable(),
  contextManaged: z.boolean(),
  programmingInstruction: z.string().nullable(),
  programmingInstructionManaged: z.boolean(),
  notes: z.string().nullable(),
  notesManaged: z.boolean(),
  monoSubstances: Substances.nullable(),
  monoSubstancesManaged: z.boolean(),
  multiSubstances: Substances.nullable(),
  multiSubstancesManaged: z.boolean(),
  sampleProcedure: SampleProcedure.nullable(),
  sampleProcedureManaged: z.boolean(),
  delegated: z.boolean().nullable(),
  delegatedManaged: z.boolean()
} satisfies Record<ProgrammingPlanSettingKey, z.ZodType> &
  Record<`${ProgrammingPlanSettingKey}Managed`, z.ZodType> & {
    echantillonsManaged: z.ZodBoolean;
    echantillons: z.ZodType;
  });

export type ProgrammingPlanSettings = z.infer<typeof ProgrammingPlanSettings>;

export const managedKey = <K extends ProgrammingPlanSettingKey>(
  settingKey: K
) => `${settingKey}Managed` as const;

export const pickProgrammingPlanSettings = (
  settings: ProgrammingPlanSettings
): ProgrammingPlanSettings =>
  pick(settings, ProgrammingPlanSettings.keyof().options);

export const emptyProgrammingPlanSettings = (
  managed: boolean
): ProgrammingPlanSettings =>
  ProgrammingPlanSettings.parse(
    Object.fromEntries(
      ProgrammingPlanSettingKey.options.flatMap((settingKey) => [
        [settingKey, null],
        [managedKey(settingKey), managed]
      ])
    )
  );

// Toutes les propriétés surchargeables doivent êtres managées soit par le plan soit par le
// sous-plan.
export const inheritsUnmanagedSetting = (
  subPlanSettings: ProgrammingPlanSettings,
  planSettings: ProgrammingPlanSettings
): boolean =>
  ProgrammingPlanSettingKey.options.some(
    (settingKey) =>
      !subPlanSettings[managedKey(settingKey)] &&
      !planSettings[managedKey(settingKey)]
  );

export const isMissingSetting = (
  value: unknown[] | SubPlanMatrices | ProgrammingPlanContext | boolean | null
): boolean => isNil(value) || (Array.isArray(value) && value.length === 0);

export const SubstanceKindsDependentSettingKey =
  ProgrammingPlanSettingKey.extract([
    'echantillons',
    'monoSubstances',
    'multiSubstances'
  ]);

export const managesAboveSubstanceKinds = {
  plan: (planSettings: ProgrammingPlanSettings): boolean =>
    !planSettings.substanceKindsManaged &&
    SubstanceKindsDependentSettingKey.options.some(
      (settingKey) => planSettings[managedKey(settingKey)]
    ),
  subPlan: (subPlanSettings: ProgrammingPlanSettings): boolean =>
    subPlanSettings.substanceKindsManaged &&
    SubstanceKindsDependentSettingKey.options.some(
      (settingKey) => !subPlanSettings[managedKey(settingKey)]
    )
};

export const withSettingsBelowSubstanceKinds = <
  T extends ProgrammingPlanSettings
>(
  settings: T,
  planSettings: ProgrammingPlanSettings | undefined
): T => {
  if (!planSettings) {
    return managesAboveSubstanceKinds.plan(settings)
      ? {
          ...settings,
          ...Object.fromEntries(
            SubstanceKindsDependentSettingKey.options.map((settingKey) => [
              managedKey(settingKey),
              false
            ])
          )
        }
      : settings;
  }
  return managesAboveSubstanceKinds.subPlan(settings)
    ? {
        ...settings,
        ...Object.fromEntries(
          SubstanceKindsDependentSettingKey.options
            .filter((settingKey) => !settings[managedKey(settingKey)])
            .flatMap((settingKey) => [
              [settingKey, planSettings[settingKey]],
              [managedKey(settingKey), true]
            ])
        )
      }
    : settings;
};

export const SubstancesSettings = [
  { settingKey: 'monoSubstances', substanceKind: 'Mono' },
  { settingKey: 'multiSubstances', substanceKind: 'Multi' }
] as const satisfies readonly {
  settingKey: ProgrammingPlanSettingKey;
  substanceKind: SubstanceKind;
}[];

export const orphanSubstancesSettingKeys = (
  settings: ProgrammingPlanSettings
) =>
  SubstancesSettings.filter(
    ({ settingKey, substanceKind }) =>
      settings[managedKey(settingKey)] &&
      !isMissingSetting(settings[settingKey]) &&
      !(settings.substanceKinds ?? []).includes(substanceKind)
  ).map(({ settingKey }) => settingKey);

export const withoutOrphanSubstances = <T extends ProgrammingPlanSettings>(
  settings: T
): T => ({
  ...settings,
  ...Object.fromEntries(
    orphanSubstancesSettingKeys(settings).map((settingKey) => [
      settingKey,
      null
    ])
  )
});

export const overlappingSubstances = ({
  monoSubstances,
  multiSubstances
}: Pick<ProgrammingPlanSettings, 'monoSubstances' | 'multiSubstances'>) =>
  intersection(monoSubstances ?? [], multiSubstances ?? []);
