import { describe, expect, test } from 'vitest';
import {
  genSubPlanMatrices,
  NationalCoordinatorEmail,
  NationalCoordinatorId,
  NationalCoordinatorName
} from '../../test/programmingPlanFixtures';
import type { MatrixKind } from '../Matrix/MatrixReferential';
import type { SubstanceKind } from '../Substance/SubstanceKind';
import { defaultProgrammingPlanSample } from './ProgrammingPlanSampleSetting';
import {
  emptyProgrammingPlanSettings,
  managedKey,
  ProgrammingPlanRequiredSettingKey,
  ProgrammingPlanSettingKey,
  ProgrammingPlanSettings
} from './ProgrammingPlanSettings';
import {
  ProgrammingLevelSettingsForm,
  ProgrammingPlanSettingsForm,
  ProgrammingSubPlanLevelSettingsForm,
  ProgrammingSubPlanSettingsForm
} from './ProgrammingPlanSettingsForm';

const matrices = genSubPlanMatrices('A00GY' as MatrixKind);

const completedSettings: {
  [K in ProgrammingPlanRequiredSettingKey]: {
    value: NonNullable<ProgrammingPlanSettings[K]>;
    message: string;
    context?: Partial<ProgrammingPlanSettings>;
  };
} = {
  stages: {
    value: [{ stage: 'TRANSFORMATION', subStages: [] }],
    message: 'Veuillez renseigner au moins un stade de prélèvement.'
  },
  substanceKinds: {
    value: ['Mono'],
    message: 'Veuillez renseigner au moins un analyte.'
  },
  echantillons: {
    value: [{ ...defaultProgrammingPlanSample, substanceKinds: ['Mono'] }],
    message: 'Veuillez configurer au moins un échantillon.',
    context: { substanceKinds: ['Mono'] }
  },
  matrices: {
    value: matrices,
    message: 'Veuillez renseigner au moins une catégorie de matrice.'
  },
  context: {
    value: 'Control',
    message: 'Veuillez renseigner le contexte.'
  },
  delegated: {
    value: false,
    message: 'Veuillez renseigner la délégation.'
  }
};

const inheritedSettings: ProgrammingPlanSettings = {
  ...emptyProgrammingPlanSettings(false),
  stages: completedSettings.stages.value,
  substanceKinds: completedSettings.substanceKinds.value,
  echantillons: completedSettings.echantillons.value,
  matrices: completedSettings.matrices.value,
  context: completedSettings.context.value,
  delegated: completedSettings.delegated.value
};

const nationalCoordinator = {
  id: NationalCoordinatorId,
  name: NationalCoordinatorName,
  email: NationalCoordinatorEmail
};

describe('ProgrammingPlanSettingsForm', () => {
  describe.each([
    [
      'plan',
      ProgrammingPlanSettingsForm,
      {
        nationalCoordinators: [nationalCoordinator],
        technicalInstruction: null
      },
      'plan'
    ],
    ['sub-plan', ProgrammingSubPlanSettingsForm, {}, 'subPlan'],
    [
      'plan form',
      ProgrammingLevelSettingsForm,
      {
        nationalCoordinators: null,
        technicalInstruction: null,
        subPlanNumber: null,
        sachaContextSigle: null
      },
      'plan'
    ],
    [
      'sub-plan form',
      ProgrammingSubPlanLevelSettingsForm,
      {
        nationalCoordinators: null,
        technicalInstruction: null,
        subPlanNumber: null,
        sachaContextSigle: null
      },
      'subPlan'
    ]
  ] as const)('%s level', (_, schema, levelSettings, level) => {
    const form = (
      settings: Record<string, unknown> & { settingsCompleted: boolean }
    ) =>
      schema.safeParse({
        ...inheritedSettings,
        ...settings,
        ...levelSettings,
        fields: []
      });

    test.each(
      ProgrammingPlanSettingKey.exclude(
        ProgrammingPlanRequiredSettingKey.options
      ).options
    )('should accept a completed level managing an empty %s', (settingKey) => {
      expect(
        form({
          [settingKey]: null,
          [managedKey(settingKey)]: true,
          settingsCompleted: true
        }).success
      ).toBe(true);
    });

    describe.each(ProgrammingPlanRequiredSettingKey.options)(
      '%s',
      (settingKey) => {
        const { value, message, context } = completedSettings[settingKey];
        const emptyValues = [null, []].filter(
          (emptyValue) =>
            ProgrammingPlanSettings.shape[settingKey].safeParse(emptyValue)
              .success
        );

        test.each(emptyValues)(
          'should accept a draft managing it with %j',
          (emptyValue) => {
            expect(
              form({
                [settingKey]: emptyValue,
                [managedKey(settingKey)]: true,
                settingsCompleted: false
              }).success
            ).toBe(true);
          }
        );

        test.each(emptyValues)(
          'should refuse to complete a level managing it with %j',
          (emptyValue) => {
            const result = form({
              [settingKey]: emptyValue,
              [managedKey(settingKey)]: true,
              settingsCompleted: true
            });

            expect(result.success).toBe(false);
            expect(result.error?.issues).toContainEqual(
              expect.objectContaining({ path: [settingKey], message })
            );
          }
        );

        test('should accept a completed level managing it', () => {
          expect(
            form({
              ...context,
              [settingKey]: value,
              [managedKey(settingKey)]: true,
              settingsCompleted: true
            }).success
          ).toBe(true);
        });

        test.runIf(level === 'plan')(
          'should accept a completed plan that does not manage it',
          () => {
            expect(
              form({
                [settingKey]: null,
                [managedKey(settingKey)]: false,
                settingsCompleted: true
              }).success
            ).toBe(true);
          }
        );

        test.runIf(level === 'subPlan')(
          'should refuse to complete a sub-plan inheriting it empty',
          () => {
            const result = form({
              [settingKey]: null,
              [managedKey(settingKey)]: false,
              settingsCompleted: true
            });

            expect(result.success).toBe(false);
            expect(result.error?.issues).toContainEqual(
              expect.objectContaining({
                path: [settingKey],
                message:
                  'Ce paramètre est hérité du plan, qui ne l’a pas encore renseigné.'
              })
            );
          }
        );

        test.runIf(level === 'subPlan')(
          'should accept a completed sub-plan inheriting it filled',
          () => {
            expect(
              form({
                ...context,
                [settingKey]: value,
                [managedKey(settingKey)]: false,
                settingsCompleted: true
              }).success
            ).toBe(true);
          }
        );
      }
    );
  });

  describe('samples covering the analytes', () => {
    const sample = (...substanceKinds: SubstanceKind[]) => ({
      ...defaultProgrammingPlanSample,
      substanceKinds
    });

    const form = (
      settings: Partial<ProgrammingPlanSettings> & {
        settingsCompleted: boolean;
      }
    ) =>
      ProgrammingSubPlanSettingsForm.safeParse({
        ...inheritedSettings,
        substanceKinds: ['Mono', 'Multi', 'Copper'],
        substanceKindsManaged: true,
        echantillonsManaged: true,
        ...settings,
        fields: []
      });

    test('should accept a completed level whose samples hold every analyte exactly once', () => {
      expect(
        form({
          echantillons: [sample('Multi', 'Copper'), sample('Mono')],
          settingsCompleted: true
        }).success
      ).toBe(true);
    });

    test('should accept a draft whose samples do not cover the analytes', () => {
      expect(
        form({ echantillons: [sample()], settingsCompleted: false }).success
      ).toBe(true);
    });

    test('should refuse to complete a sub-plan inheriting samples that do not cover its analytes', () => {
      expect(
        form({
          echantillons: [sample()],
          echantillonsManaged: false,
          settingsCompleted: true
        }).success
      ).toBe(false);
    });

    test('should refuse to complete a sample without analyte', () => {
      const result = form({
        echantillons: [sample('Mono'), sample(), sample('Multi', 'Copper')],
        settingsCompleted: true
      });

      expect(result.error?.issues).toStrictEqual([
        expect.objectContaining({
          path: ['echantillons', 1, 'substanceKinds'],
          message: 'Veuillez choisir au moins un analyte pour l’échantillon 2.'
        })
      ]);
    });

    test('should refuse to complete a sample with an analyte outside the level', () => {
      const result = form({
        echantillons: [sample('Mono'), sample('Multi', 'Copper', 'ANALYTE102')],
        settingsCompleted: true
      });

      expect(result.error?.issues).toStrictEqual([
        expect.objectContaining({
          path: ['echantillons', 1, 'substanceKinds'],
          message:
            'L’analyte « Nitrites » de l’échantillon 2 ne fait pas partie des analytes.'
        })
      ]);
    });

    test('should refuse to complete a level with an analyte assigned to no sample', () => {
      const result = form({
        echantillons: [sample('Mono'), sample('Copper')],
        settingsCompleted: true
      });

      expect(result.error?.issues).toStrictEqual([
        expect.objectContaining({
          path: ['echantillons'],
          message:
            'L’analyte « Multi-résidus » n’est affecté à aucun échantillon.'
        })
      ]);
    });

    test('should refuse to complete a level with an analyte assigned to several samples', () => {
      const result = form({
        echantillons: [sample('Mono', 'Multi'), sample('Multi', 'Copper')],
        settingsCompleted: true
      });

      expect(result.error?.issues).toStrictEqual([
        expect.objectContaining({
          path: ['echantillons'],
          message:
            'L’analyte « Multi-résidus » est affecté à plusieurs échantillons.'
        })
      ]);
    });
  });

  describe('substances', () => {
    const glyphosate = 'RF-1020-001-PPP';
    const subPlanForm = (
      settings: Partial<ProgrammingPlanSettings> & {
        settingsCompleted: boolean;
      }
    ) =>
      ProgrammingSubPlanSettingsForm.safeParse({
        ...inheritedSettings,
        ...settings,
        fields: []
      });
    const planForm = (settings: Partial<ProgrammingPlanSettings>) =>
      ProgrammingLevelSettingsForm.safeParse({
        ...emptyProgrammingPlanSettings(false),
        ...settings,
        settingsCompleted: true,
        nationalCoordinators: null,
        technicalInstruction: null,
        subPlanNumber: null,
        sachaContextSigle: null,
        fields: []
      });

    test('should refuse the same substance twice in a block, even in a draft', () => {
      expect(
        subPlanForm({
          monoSubstances: [glyphosate, glyphosate],
          settingsCompleted: false
        }).error?.issues
      ).toStrictEqual([
        expect.objectContaining({
          path: ['monoSubstances'],
          message: 'Une substance ne peut apparaître qu’une fois.'
        })
      ]);
    });

    test('should accept a draft with the same substance in mono and multi residues', () => {
      expect(
        subPlanForm({
          monoSubstances: [glyphosate],
          multiSubstances: [glyphosate],
          settingsCompleted: false
        }).success
      ).toBe(true);
    });

    test('should refuse to complete a sub-plan with the same substance in mono and multi residues', () => {
      expect(
        subPlanForm({
          monoSubstances: [glyphosate],
          multiSubstances: [glyphosate],
          settingsCompleted: true
        }).error?.issues
      ).toStrictEqual([
        expect.objectContaining({
          path: ['multiSubstances'],
          message:
            'Glyphosate est à la fois en mono-résidu et en multi-résidus.'
        })
      ]);
    });

    test('should refuse to complete a plan managing both lists with the same substance', () => {
      expect(
        planForm({
          monoSubstances: [glyphosate],
          monoSubstancesManaged: true,
          multiSubstances: [glyphosate],
          multiSubstancesManaged: true
        }).success
      ).toBe(false);
    });

    test('should leave to its sub-plans the overlap of a plan managing a single list', () => {
      expect(
        planForm({
          monoSubstances: [glyphosate],
          monoSubstancesManaged: true,
          multiSubstances: [glyphosate]
        }).success
      ).toBe(true);
    });
  });

  describe('national coordinators', () => {
    const planForm = (
      nationalCoordinators: (typeof nationalCoordinator)[],
      settingsCompleted: boolean
    ) =>
      ProgrammingPlanSettingsForm.safeParse({
        ...emptyProgrammingPlanSettings(false),
        settingsCompleted,
        nationalCoordinators,
        technicalInstruction: null,
        fields: []
      });

    test('should accept a plan draft without any coordinator', () => {
      expect(planForm([], false).success).toBe(true);
    });

    test.fails('should refuse to complete a plan without any coordinator', () => {
      const result = planForm([], true);

      expect(result.success).toBe(false);
      expect(result.error?.issues).toContainEqual(
        expect.objectContaining({
          path: ['nationalCoordinators'],
          message: 'Veuillez renseigner au moins un coordinateur national.'
        })
      );
    });

    test('should accept a completed plan with a coordinator', () => {
      expect(planForm([nationalCoordinator], true).success).toBe(true);
    });

    test('should ignore the coordinators of a sub-plan', () => {
      const result = ProgrammingSubPlanSettingsForm.safeParse({
        ...inheritedSettings,
        settingsCompleted: true,
        nationalCoordinators: [],
        fields: []
      });

      expect(result.success).toBe(true);
      expect(result.data).not.toHaveProperty('nationalCoordinators');
    });

    test('should accept a completed sub-plan level, which manages no coordinator', () => {
      expect(
        ProgrammingSubPlanLevelSettingsForm.safeParse({
          ...inheritedSettings,
          settingsCompleted: true,
          nationalCoordinators: null,
          technicalInstruction: null,
          subPlanNumber: null,
          sachaContextSigle: null,
          fields: []
        }).success
      ).toBe(true);
    });
  });
});
