import { z } from 'zod';
import { SSD2IdLabel } from '../../referential/Residue/SSD2Referential';
import { checkSchema, refineSchema } from '../../utils/zod';
import { DocumentBase } from '../Document/Document';
import {
  ProgrammingPlanFieldSetting,
  ProgrammingSubPlanFieldSetting
} from '../SpecificData/FieldConfigInput';
import { samplesCoverageIssues } from './completedSubPlanSettings';
import { ProgrammingPlanNationalCoordinator } from './ProgrammingPlanNationalCoordinator';
import {
  isMissingSetting,
  managedKey,
  overlappingSubstances,
  ProgrammingPlanRequiredSettingKey,
  ProgrammingPlanSettings
} from './ProgrammingPlanSettings';
import {
  SachaContextSigle,
  SubPlanNumberIssueMessages
} from './ProgrammingSubPlan';

const hasUniqueFields = (fields: { fieldId: string }[]): boolean =>
  new Set(fields.map(({ fieldId }) => fieldId)).size === fields.length;

const uniqueFieldsMessage =
  'Un descripteur ne peut apparaître qu’une fois dans le formulaire';

const SettingsFormBase = ProgrammingPlanSettings.extend({
  settingsCompleted: z.boolean()
});

const missingSettingMessages: Record<
  ProgrammingPlanRequiredSettingKey,
  string
> = {
  stages: 'Veuillez renseigner au moins un stade de prélèvement.',
  substanceKinds: 'Veuillez renseigner au moins un analyte.',
  echantillons: 'Veuillez configurer au moins un échantillon.',
  matrices: 'Veuillez renseigner au moins une catégorie de matrice.',
  context: 'Veuillez renseigner le contexte.',
  delegated: 'Veuillez renseigner la délégation.'
};

const inheritedMissingSettingMessage =
  'Ce paramètre est hérité du plan, qui ne l’a pas encore renseigné.';

const checkCompleteness =
  (level: 'plan' | 'subPlan') =>
  (ctx: z.core.ParsePayload<z.infer<typeof SettingsFormBase>>) => {
    if (!ctx.value.settingsCompleted) {
      return;
    }
    for (const settingKey of ProgrammingPlanRequiredSettingKey.options) {
      const managed = ctx.value[managedKey(settingKey)];
      if (
        (managed || level === 'subPlan') &&
        isMissingSetting(ctx.value[settingKey])
      ) {
        ctx.issues.push({
          input: ctx.value,
          code: 'custom',
          message: managed
            ? missingSettingMessages[settingKey]
            : inheritedMissingSettingMessage,
          path: [settingKey]
        });
      }
    }
  };

const checkSamplesCoverSubstanceKinds =
  (level: 'plan' | 'subPlan') =>
  (ctx: z.core.ParsePayload<z.infer<typeof SettingsFormBase>>) => {
    const {
      settingsCompleted,
      echantillonsManaged,
      echantillons,
      substanceKinds
    } = ctx.value;
    if (
      !settingsCompleted ||
      (!echantillonsManaged && level === 'plan') ||
      !echantillons
    ) {
      return;
    }
    for (const { path, message } of samplesCoverageIssues(
      echantillons,
      substanceKinds ?? []
    )) {
      ctx.issues.push({ input: ctx.value, code: 'custom', message, path });
    }
  };
const checkSubstancesOverlap =
  (level: 'plan' | 'subPlan') =>
  (ctx: z.core.ParsePayload<z.infer<typeof SettingsFormBase>>) => {
    const { settingsCompleted, monoSubstancesManaged, multiSubstancesManaged } =
      ctx.value;
    if (
      !settingsCompleted ||
      (level === 'plan' && !(monoSubstancesManaged && multiSubstancesManaged))
    ) {
      return;
    }
    for (const substance of overlappingSubstances(ctx.value)) {
      ctx.issues.push({
        input: ctx.value,
        code: 'custom',
        message: `${SSD2IdLabel[substance]} est à la fois en mono-résidu et en multi-résidus.`,
        path: ['multiSubstances']
      });
    }
  };

// TODO 2026-12-17 DOMAIN à décommenter quand tous les plans de la bdd de prod auront un coord et supprimer le .fail sur le test
// const checkNationalCoordinators = (
//   ctx: z.core.ParsePayload<{
//     settingsCompleted: boolean;
//     nationalCoordinators: ProgrammingPlanNationalCoordinator[] | null;
//   }>
// ) => {
//   if (
//     ctx.value.settingsCompleted &&
//     ctx.value.nationalCoordinators?.length === 0
//   ) {
//     ctx.issues.push({
//       input: ctx.value,
//       code: 'custom',
//       message: 'Veuillez renseigner au moins un coordinateur national.',
//       path: ['nationalCoordinators']
//     });
//   }
// };

export const ProgrammingPlanTechnicalInstruction = DocumentBase.pick({
  id: true,
  filename: true
});
export type ProgrammingPlanTechnicalInstruction = z.infer<
  typeof ProgrammingPlanTechnicalInstruction
>;

const SubPlanSettingsFormShape = SettingsFormBase.extend({
  fields: refineSchema(
    z.array(ProgrammingSubPlanFieldSetting),
    hasUniqueFields,
    uniqueFieldsMessage
  )
});

export const ProgrammingPlanSettingsForm = checkSchema(
  SettingsFormBase.extend({
    title: z
      .string()
      .trim()
      .min(1, 'Veuillez renseigner le nom du plan.')
      .optional(),
    nationalCoordinators: z.array(ProgrammingPlanNationalCoordinator),
    technicalInstruction: ProgrammingPlanTechnicalInstruction.nullable(),
    fields: refineSchema(
      z.array(ProgrammingPlanFieldSetting),
      hasUniqueFields,
      uniqueFieldsMessage
    )
  }),
  checkCompleteness('plan'),
  checkSamplesCoverSubstanceKinds('plan'),
  checkSubstancesOverlap('plan')
  // checkNationalCoordinators
);
export type ProgrammingPlanSettingsForm = z.infer<
  typeof ProgrammingPlanSettingsForm
>;

export const ProgrammingSubPlanSettingsForm = checkSchema(
  SubPlanSettingsFormShape.extend({
    subPlanNumber: z
      .string()
      .trim()
      .min(1, SubPlanNumberIssueMessages.Empty)
      .optional(),
    sachaContextSigle: SachaContextSigle.nullable().optional()
  }),
  checkCompleteness('subPlan'),
  checkSamplesCoverSubstanceKinds('subPlan'),
  checkSubstancesOverlap('subPlan')
);
export type ProgrammingSubPlanSettingsForm = z.infer<
  typeof ProgrammingSubPlanSettingsForm
>;

const ProgrammingLevelSettingsFormShape = SubPlanSettingsFormShape.extend({
  nationalCoordinators: z.array(ProgrammingPlanNationalCoordinator).nullable(),
  technicalInstruction: ProgrammingPlanTechnicalInstruction.nullable(),
  subPlanNumber: z.string().nullable(),
  sachaContextSigle: SachaContextSigle.nullable()
});

export const ProgrammingLevelSettingsForm = checkSchema(
  ProgrammingLevelSettingsFormShape,
  checkCompleteness('plan'),
  checkSamplesCoverSubstanceKinds('plan'),
  checkSubstancesOverlap('plan')
  //checkNationalCoordinators
);
export type ProgrammingLevelSettingsForm = z.infer<
  typeof ProgrammingLevelSettingsForm
>;

export const ProgrammingSubPlanLevelSettingsForm = checkSchema(
  ProgrammingLevelSettingsFormShape,
  checkCompleteness('subPlan'),
  checkSamplesCoverSubstanceKinds('subPlan'),
  checkSubstancesOverlap('subPlan')
);
