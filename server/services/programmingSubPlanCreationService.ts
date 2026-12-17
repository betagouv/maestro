import { max } from 'lodash-es';
import {
  managedKey,
  ProgrammingPlanSettingKey,
  ProgrammingPlanSettings
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSettings';
import {
  isPPVSubPlanNumber,
  type ProgrammingSubPlanId
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import { newKysely2 } from '../repositories/kysely';
import prescriptionRepository from '../repositories/prescriptionRepository';
import type { ProgrammingPlanDBChecked } from '../repositories/programmingPlanRepository';
import { programmingSubPlanRepository } from '../repositories/programmingSubPlanRepository';
import { nextSubPlanNumber } from './programmingPlanDuplicationService';

export const newSubPlanSettings = (
  planSettings: ProgrammingPlanSettings
): ProgrammingPlanSettings =>
  ProgrammingPlanSettings.parse(
    Object.fromEntries(
      ProgrammingPlanSettingKey.options.flatMap((settingKey) => [
        [settingKey, null],
        [managedKey(settingKey), !planSettings[managedKey(settingKey)]]
      ])
    )
  );

export const newSubPlanNumber = (
  planSubPlanNumbers: string[],
  yearSubPlanNumbers: string[]
): string => {
  const ppvSubPlanNumbers = planSubPlanNumbers.filter(isPPVSubPlanNumber);

  return nextSubPlanNumber(
    max(
      ppvSubPlanNumbers.length > 0 ? ppvSubPlanNumbers : planSubPlanNumbers
    ) ?? '',
    yearSubPlanNumbers
  );
};

const createSubPlan = async (
  programmingPlan: ProgrammingPlanDBChecked
): Promise<ProgrammingSubPlanId> =>
  newKysely2.transaction().execute(async (trx) => {
    const subPlanNumber = newSubPlanNumber(
      programmingPlan.subPlans.map(({ subPlanNumber }) => subPlanNumber),
      await programmingSubPlanRepository.findYearSubPlanNumbers(
        programmingPlan.year,
        trx
      )
    );

    const id = await programmingSubPlanRepository.insert(
      {
        ...newSubPlanSettings(programmingPlan),
        programmingPlanId: programmingPlan.id,
        subPlanNumber
      },
      trx
    );

    await prescriptionRepository.insertEmpty({ id, subPlanNumber }, trx);

    return id;
  });

export const programmingSubPlanCreationService = {
  createSubPlan
};
