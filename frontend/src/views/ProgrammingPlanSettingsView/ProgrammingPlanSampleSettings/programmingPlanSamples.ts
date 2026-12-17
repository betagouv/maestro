import { last } from 'lodash-es';
import {
  defaultProgrammingPlanSample,
  ProgrammingPlanSampleMaxCount,
  type ProgrammingPlanSampleSetting
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting';
import type { ProgrammingPlanSettings } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSettings';
import type { SubstanceKind } from 'maestro-shared/schema/Substance/SubstanceKind';

export const addProgrammingPlanSample = (
  echantillons: ProgrammingPlanSampleSetting[]
): ProgrammingPlanSampleSetting[] =>
  echantillons.length >= ProgrammingPlanSampleMaxCount
    ? echantillons
    : [
        ...echantillons,
        {
          substanceKinds: [],
          copies: (last(echantillons) ?? defaultProgrammingPlanSample).copies
        }
      ];

export const unassignedSubstanceKinds = (
  echantillons: ProgrammingPlanSampleSetting[],
  substanceKinds: SubstanceKind[]
): SubstanceKind[] =>
  substanceKinds.filter(
    (substanceKind) =>
      !echantillons.some((sample) =>
        sample.substanceKinds.includes(substanceKind)
      )
  );

export const toggleSampleSubstanceKind = (
  echantillons: ProgrammingPlanSampleSetting[],
  sampleIndex: number,
  substanceKind: SubstanceKind
): ProgrammingPlanSampleSetting[] => {
  const selected =
    !echantillons[sampleIndex].substanceKinds.includes(substanceKind);
  return echantillons.map((sample, index) => ({
    ...sample,
    substanceKinds: [
      ...sample.substanceKinds.filter((current) => current !== substanceKind),
      ...(selected && index === sampleIndex ? [substanceKind] : [])
    ]
  }));
};

export const withSingleSubstanceKindSample = <
  T extends ProgrammingPlanSettings
>(
  settings: T
): T => {
  const [substanceKind, ...otherSubstanceKinds] = settings.substanceKinds ?? [];
  const [firstSample, ...otherSamples] = settings.echantillons?.length
    ? settings.echantillons
    : [defaultProgrammingPlanSample];
  if (
    !settings.echantillonsManaged ||
    !substanceKind ||
    otherSubstanceKinds.length > 0 ||
    [firstSample, ...otherSamples].some((sample) =>
      sample.substanceKinds.includes(substanceKind)
    )
  ) {
    return settings;
  }
  return {
    ...settings,
    echantillons: [
      {
        ...firstSample,
        substanceKinds: [...firstSample.substanceKinds, substanceKind]
      },
      ...otherSamples
    ]
  };
};
