import { describe, expect, test } from 'vitest';
import { genSubPlanMatrices } from '../../test/programmingPlanFixtures';
import type { MatrixKind } from '../Matrix/MatrixReferential';
import {
  completedSubPlanSettingIssues,
  effectiveSubPlanSettings,
  planSaveConflicts,
  subPlanSettingsAfterPlanSave
} from './completedSubPlanSettings';
import {
  defaultProgrammingPlanSample,
  type ProgrammingPlanSampleSetting
} from './ProgrammingPlanSampleSetting';
import {
  emptyProgrammingPlanSettings,
  managedKey,
  type ProgrammingPlanSettings,
  SubstanceKindsDependentSettingKey
} from './ProgrammingPlanSettings';

const sample = (
  ...substanceKinds: ProgrammingPlanSampleSetting['substanceKinds']
): ProgrammingPlanSampleSetting => ({
  ...defaultProgrammingPlanSample,
  substanceKinds
});

const planSettings: ProgrammingPlanSettings = {
  stages: [{ stage: 'TRANSFORMATION', subStages: [] }],
  stagesManaged: true,
  substanceKinds: ['Mono', 'Multi'],
  substanceKindsManaged: true,
  echantillons: [sample('Mono', 'Multi')],
  echantillonsManaged: true,
  matrices: genSubPlanMatrices('A00GY' as MatrixKind),
  matricesManaged: true,
  context: 'Surveillance',
  contextManaged: true,
  programmingInstruction: null,
  programmingInstructionManaged: true,
  notes: null,
  notesManaged: true,
  monoSubstances: ['RF-1020-001-PPP'],
  monoSubstancesManaged: true,
  multiSubstances: null,
  multiSubstancesManaged: true,
  sampleProcedure: null,
  sampleProcedureManaged: true,
  delegated: false,
  delegatedManaged: true
};

const inheritingSubPlan = {
  ...planSettings,
  stagesManaged: false,
  substanceKindsManaged: false,
  echantillonsManaged: false,
  matricesManaged: false,
  contextManaged: false,
  programmingInstructionManaged: false,
  notesManaged: false,
  monoSubstancesManaged: false,
  multiSubstancesManaged: false,
  sampleProcedureManaged: false,
  delegatedManaged: false,
  subPlanNumber: 'M01',
  settingsCompleted: true
};

const ownSubPlan = {
  stages: [{ stage: 'PRODUCTION_PRIMAIRE_VEGETALE' as const, subStages: [] }],
  stagesManaged: true,
  substanceKinds: ['Copper' as const],
  substanceKindsManaged: true,
  echantillons: [sample('Copper')],
  echantillonsManaged: true,
  matrices: genSubPlanMatrices('A01QX' as MatrixKind),
  matricesManaged: true,
  context: 'Control' as const,
  contextManaged: true,
  programmingInstruction: null,
  programmingInstructionManaged: true,
  notes: null,
  notesManaged: true,
  monoSubstances: null,
  monoSubstancesManaged: true,
  multiSubstances: null,
  multiSubstancesManaged: true,
  sampleProcedure: null,
  sampleProcedureManaged: true,
  delegated: true,
  delegatedManaged: true,
  subPlanNumber: 'M02',
  settingsCompleted: true
};

describe('effectiveSubPlanSettings', () => {
  test('prend la valeur du plan pour un paramètre hérité', () => {
    expect(
      effectiveSubPlanSettings(
        { ...ownSubPlan, stagesManaged: false },
        planSettings
      )
    ).toMatchObject({
      stages: [{ stage: 'TRANSFORMATION', subStages: [] }],
      substanceKinds: ['Copper'],
      echantillons: [sample('Copper')]
    });
  });
});

describe('subPlanSettingsAfterPlanSave', () => {
  const unmanagedPlan = emptyProgrammingPlanSettings(false);

  test('fait hériter les sous-plans d’un paramètre que le plan reprend', () => {
    expect(
      subPlanSettingsAfterPlanSave(ownSubPlan, unmanagedPlan, {
        ...unmanagedPlan,
        stagesManaged: true
      })
    ).toMatchObject({ stagesManaged: false });
  });

  test.each(SubstanceKindsDependentSettingKey.options)(
    'laisse le paramètre %s à un sous-plan qui gère ses analytes',
    (settingKey) => {
      expect(
        subPlanSettingsAfterPlanSave(ownSubPlan, unmanagedPlan, {
          ...unmanagedPlan,
          [managedKey(settingKey)]: true
        })
      ).toMatchObject({ [managedKey(settingKey)]: true });
    }
  );

  test('recopie la valeur du plan dans les sous-plans qui en héritaient quand le plan la rend', () => {
    expect(
      subPlanSettingsAfterPlanSave(inheritingSubPlan, planSettings, {
        ...planSettings,
        stages: [{ stage: 'ALIMENTATION_ANIMALE', subStages: [] }],
        stagesManaged: false
      })
    ).toMatchObject({
      stages: [{ stage: 'ALIMENTATION_ANIMALE', subStages: [] }],
      stagesManaged: true
    });
  });

  test('ne change rien quand le plan garde la même gestion', () => {
    expect(
      subPlanSettingsAfterPlanSave(inheritingSubPlan, planSettings, {
        ...planSettings,
        stages: []
      })
    ).toStrictEqual(inheritingSubPlan);
  });
});

describe('completedSubPlanSettingIssues', () => {
  test('accepte des paramètres renseignés et cohérents', () => {
    expect(completedSubPlanSettingIssues(planSettings)).toStrictEqual([]);
  });

  test('signale chaque paramètre vide', () => {
    expect(
      completedSubPlanSettingIssues({
        ...planSettings,
        stages: [],
        echantillons: null
      })
    ).toStrictEqual([
      { settingKey: 'stages', reason: 'missing' },
      { settingKey: 'echantillons', reason: 'missing' }
    ]);
  });

  test('impute l’incohérence aux analytes quand le sous-plan gère ses échantillons', () => {
    expect(
      completedSubPlanSettingIssues({
        ...planSettings,
        substanceKinds: ['Mono', 'Multi', 'Copper']
      })
    ).toStrictEqual([{ settingKey: 'substanceKinds', reason: 'incoherent' }]);
  });

  test('impute l’incohérence aux échantillons quand le sous-plan en hérite', () => {
    expect(
      completedSubPlanSettingIssues({
        ...planSettings,
        echantillons: [sample('Mono')],
        echantillonsManaged: false
      })
    ).toStrictEqual([{ settingKey: 'echantillons', reason: 'incoherent' }]);
  });

  test.each([
    [true, 'monoSubstances'],
    [false, 'multiSubstances']
  ])(
    'impute la même substance en mono et en multi-résidus, sous-plan gérant le multi-résidus : %s, à %s',
    (multiSubstancesManaged, settingKey) => {
      expect(
        completedSubPlanSettingIssues({
          ...planSettings,
          multiSubstances: ['RF-1020-001-PPP'],
          multiSubstancesManaged
        })
      ).toStrictEqual([{ settingKey, reason: 'incoherent' }]);
    }
  );
});

describe('planSaveConflicts', () => {
  test('refuse de vider un paramètre dont héritent des sous-plans terminés', () => {
    expect(
      planSaveConflicts(
        [
          inheritingSubPlan,
          { ...inheritingSubPlan, subPlanNumber: 'M03' },
          ownSubPlan
        ],
        planSettings,
        { ...planSettings, stages: [] }
      )
    ).toStrictEqual([
      {
        settingKey: 'stages',
        reason: 'missing',
        subPlanNumbers: ['M01', 'M03']
      }
    ]);
  });

  test('refuse de reprendre un paramètre vide géré par un sous-plan terminé', () => {
    const plan = { ...planSettings, stages: null, stagesManaged: false };

    expect(
      planSaveConflicts([ownSubPlan], plan, { ...plan, stagesManaged: true })
    ).toStrictEqual([
      { settingKey: 'stages', reason: 'missing', subPlanNumbers: ['M02'] }
    ]);
  });

  test('refuse de rendre un paramètre vide à des sous-plans terminés qui en héritaient', () => {
    expect(
      planSaveConflicts([inheritingSubPlan], planSettings, {
        ...planSettings,
        stages: null,
        stagesManaged: false
      })
    ).toStrictEqual([
      { settingKey: 'stages', reason: 'missing', subPlanNumbers: ['M01'] }
    ]);
  });

  test('refuse des analytes qui ne correspondent plus aux échantillons d’un sous-plan terminé', () => {
    const subPlan = {
      ...inheritingSubPlan,
      echantillonsManaged: true,
      echantillons: [sample('Mono'), sample('Multi')]
    };

    expect(
      planSaveConflicts([subPlan], planSettings, {
        ...planSettings,
        substanceKinds: ['Mono', 'Multi', 'Copper'],
        echantillons: [sample('Mono', 'Multi', 'Copper')]
      })
    ).toStrictEqual([
      {
        settingKey: 'substanceKinds',
        reason: 'incoherent',
        subPlanNumbers: ['M01']
      }
    ]);
  });

  test('ignore les sous-plans en brouillon', () => {
    expect(
      planSaveConflicts(
        [{ ...inheritingSubPlan, settingsCompleted: false }],
        planSettings,
        { ...planSettings, stages: [] }
      )
    ).toStrictEqual([]);
  });

  test('ne bloque pas le plan pour un problème qui existait déjà', () => {
    const incoherentSubPlan = {
      ...ownSubPlan,
      echantillons: [sample('Mono')]
    };

    expect(
      planSaveConflicts([incoherentSubPlan], planSettings, {
        ...planSettings,
        stages: [{ stage: 'ALIMENTATION_ANIMALE', subStages: [] }]
      })
    ).toStrictEqual([]);
  });
});
