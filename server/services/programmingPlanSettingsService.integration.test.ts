import type { SubPlanStages } from 'maestro-shared/referential/Stage';
import {
  defaultProgrammingPlanSample,
  type ProgrammingPlanSampleSetting
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting';
import {
  emptyProgrammingPlanSettings,
  ProgrammingPlanSettings,
  pickProgrammingPlanSettings
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSettings';
import type { ProgrammingSubPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import type {
  ProgrammingPlanFieldSetting,
  ProgrammingSubPlanFieldSetting
} from 'maestro-shared/schema/SpecificData/FieldConfigInput';
import type {
  SpecificDataFieldId,
  SpecificDataFieldOptionId
} from 'maestro-shared/schema/SpecificData/ProgrammingSubPlanFieldConfig';
import {
  DAOABovinInProgressSubPlanFixture,
  DAOAInProgressProgrammingPlanFixture,
  DAOAVolailleInProgressSubPlanFixture
} from 'maestro-shared/test/programmingPlanFixtures';
import {
  DAOABovinFieldConfigs,
  DAOAVolailleFieldConfigs
} from 'maestro-shared/test/specificDataFixtures';
import { SamplerDaoaFixture } from 'maestro-shared/test/userFixtures';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { kysely, newKysely2 } from '../repositories/kysely';
import { programmingSubPlanRepository } from '../repositories/programmingSubPlanRepository';
import { specificDataFieldConfigRepository } from '../repositories/specificDataFieldConfigRepository';
import { userRepository } from '../repositories/userRepository';
import { programmingPlanSettingsService } from './programmingPlanSettingsService';

const findOwnSettings = async (
  id: ProgrammingSubPlanId
): Promise<ProgrammingPlanSettings | undefined> => {
  const ownSettings = await kysely
    .selectFrom('programmingSubPlansRaw')
    .select(
      ProgrammingPlanSettings.keyof().options.filter(
        (o) => !['echantillons'].includes(o)
      )
    )
    .where('id', '=', id)
    .executeTakeFirst();

  const echantillonsBdd = await newKysely2
    .selectFrom('sub_plans_echantillons')
    .selectAll()
    .where('fk_sub_plans_echantillons_id_sub_plans_id', '=', id)
    .execute();

  const echantillons: ProgrammingPlanSampleSetting[] = echantillonsBdd.reduce(
    (acc, e) => {
      acc.push({
        substanceKinds: e.sub_plans_echantillons_substance_kinds,
        copies: [
          {
            required: true,
            recipientKinds: ['Laboratory']
          },
          {
            required: e.sub_plans_echantillons_copy2_required,
            recipientKinds: e.sub_plans_echantillons_copy2_recipient_kinds
          },
          {
            required: e.sub_plans_echantillons_copy3_required,
            recipientKinds: e.sub_plans_echantillons_copy3_recipient_kinds
          }
        ]
      });
      return acc;
    },
    [] as ProgrammingPlanSampleSetting[]
  );
  return ownSettings
    ? ProgrammingPlanSettings.parse({
        ...ownSettings,
        echantillons
      })
    : undefined;
};

describe('ProgrammingPlan settings inheritance', () => {
  const programmingPlanId = DAOAInProgressProgrammingPlanFixture.id;
  const subPlanFixtures = [
    DAOAVolailleInProgressSubPlanFixture,
    DAOABovinInProgressSubPlanFixture
  ];

  const savePlanSettings = (settings: Partial<ProgrammingPlanSettings>) =>
    programmingPlanSettingsService.savePlanSettings(programmingPlanId, {
      ...emptyProgrammingPlanSettings(false),
      ...settings,
      settingsCompleted: false,
      nationalCoordinators:
        DAOAInProgressProgrammingPlanFixture.nationalCoordinators,
      technicalInstruction: null,
      fields: []
    });

  afterEach(async () => {
    await savePlanSettings({});
    await newKysely2.transaction().execute(async (trx) => {
      for (const subPlan of subPlanFixtures) {
        await programmingSubPlanRepository.updateSettings(
          subPlan.id,
          {
            ...pickProgrammingPlanSettings(subPlan),
            settingsCompleted: false
          },
          trx
        );
      }
    });
  });

  const managePlanStages = (stages: SubPlanStages | null) =>
    savePlanSettings({ stages, stagesManaged: true });

  describe('when the plan starts managing a setting', () => {
    test('should hand its value down to every sub-plan without touching their own value', async () => {
      await managePlanStages([{ stage: 'TRANSFORMATION', subStages: [] }]);

      for (const subPlan of subPlanFixtures) {
        await expect(
          programmingSubPlanRepository.findUnique(subPlan.id)
        ).resolves.toMatchObject({
          stages: [{ stage: 'TRANSFORMATION', subStages: [] }],
          stagesManaged: false
        });
        await expect(findOwnSettings(subPlan.id)).resolves.toStrictEqual({
          ...pickProgrammingPlanSettings(subPlan),
          stagesManaged: false
        });
      }
    });

    test('should hand an empty value down as is', async () => {
      await managePlanStages(null);

      for (const subPlan of subPlanFixtures) {
        await expect(
          programmingSubPlanRepository.findUnique(subPlan.id)
        ).resolves.toMatchObject({ stages: null, stagesManaged: false });
      }
    });
  });

  describe('when the plan keeps managing a setting', () => {
    test('should update the inherited sub-plans and leave the detached ones alone', async () => {
      await managePlanStages([{ stage: 'TRANSFORMATION', subStages: [] }]);
      await newKysely2.transaction().execute(async (trx) => {
        await programmingSubPlanRepository.updateSettings(
          DAOAVolailleInProgressSubPlanFixture.id,
          {
            stages: [{ stage: 'ELEVAGE', subStages: [] }],
            stagesManaged: true
          },
          trx
        );
      });
      await managePlanStages([{ stage: 'ABATTAGE', subStages: [] }]);

      await expect(
        programmingSubPlanRepository.findUnique(
          DAOAVolailleInProgressSubPlanFixture.id
        )
      ).resolves.toMatchObject({
        stages: [{ stage: 'ELEVAGE', subStages: [] }],
        stagesManaged: true
      });
      await expect(
        programmingSubPlanRepository.findUnique(
          DAOABovinInProgressSubPlanFixture.id
        )
      ).resolves.toMatchObject({
        stages: [{ stage: 'ABATTAGE', subStages: [] }],
        stagesManaged: false
      });
    });
  });

  describe('when the plan stops managing a setting', () => {
    test('should freeze the inherited value on every sub-plan', async () => {
      await managePlanStages([{ stage: 'TRANSFORMATION', subStages: [] }]);

      await savePlanSettings({
        stages: [{ stage: 'TRANSFORMATION', subStages: [] }],
        stagesManaged: false
      });

      for (const subPlan of subPlanFixtures) {
        await expect(findOwnSettings(subPlan.id)).resolves.toStrictEqual({
          ...pickProgrammingPlanSettings(subPlan),
          stages: [{ stage: 'TRANSFORMATION', subStages: [] }],
          stagesManaged: true
        });
      }
    });
  });

  describe('when the plan manages the substance kinds', () => {
    const savePlanSubstanceKinds = (substanceKindsManaged: boolean) =>
      savePlanSettings({ substanceKinds: ['Mono'], substanceKindsManaged });

    test('should hand its value down to every sub-plan', async () => {
      await savePlanSubstanceKinds(true);

      for (const subPlan of subPlanFixtures) {
        await expect(
          programmingSubPlanRepository.findUnique(subPlan.id)
        ).resolves.toMatchObject({
          substanceKinds: ['Mono'],
          substanceKindsManaged: false
        });
        await expect(findOwnSettings(subPlan.id)).resolves.toMatchObject({
          substanceKinds: subPlan.substanceKinds
        });
      }
    });

    test('should freeze the inherited value once the plan stops managing it', async () => {
      await savePlanSubstanceKinds(true);
      await savePlanSubstanceKinds(false);

      for (const subPlan of subPlanFixtures) {
        await expect(findOwnSettings(subPlan.id)).resolves.toMatchObject({
          substanceKinds: ['Mono'],
          substanceKindsManaged: true
        });
      }
    });
  });

  describe('when the plan removes an analyte', () => {
    const glyphosate = 'RF-1020-001-PPP';

    test('should empty its substances on the sub-plans inheriting the analytes only', async () => {
      await savePlanSettings({
        substanceKinds: ['Mono', 'Multi'],
        substanceKindsManaged: true
      });
      await newKysely2.transaction().execute(async (trx) => {
        await programmingSubPlanRepository.updateSettings(
          DAOABovinInProgressSubPlanFixture.id,
          { monoSubstances: [glyphosate], monoSubstancesManaged: true },
          trx
        );
        await programmingSubPlanRepository.updateSettings(
          DAOAVolailleInProgressSubPlanFixture.id,
          {
            substanceKinds: ['Mono'],
            substanceKindsManaged: true,
            monoSubstances: [glyphosate],
            monoSubstancesManaged: true
          },
          trx
        );
      });
      await savePlanSettings({
        substanceKinds: ['Multi'],
        substanceKindsManaged: true
      });

      await expect(
        findOwnSettings(DAOABovinInProgressSubPlanFixture.id)
      ).resolves.toMatchObject({ monoSubstances: null });
      await expect(
        findOwnSettings(DAOAVolailleInProgressSubPlanFixture.id)
      ).resolves.toMatchObject({ monoSubstances: [glyphosate] });
    });
  });

  describe('when the plan manages the echantillons', () => {
    const echantillons: ProgrammingPlanSampleSetting[] = [
      { ...defaultProgrammingPlanSample, substanceKinds: ['Mono'] },
      {
        substanceKinds: ['Multi', 'Copper'],
        copies: [
          { required: true, recipientKinds: ['Laboratory'] },
          { required: true, recipientKinds: ['Laboratory', 'Operator'] },
          { required: false, recipientKinds: ['Sampler'] }
        ]
      }
    ];

    const savePlanSamples = (managed: boolean) =>
      savePlanSettings({
        substanceKinds: ['Mono', 'Multi', 'Copper'],
        substanceKindsManaged: true,
        echantillons,
        echantillonsManaged: managed
      });

    test('should hand its configuration down to every sub-plan', async () => {
      await savePlanSamples(true);

      for (const subPlan of subPlanFixtures) {
        await expect(
          programmingSubPlanRepository.findUnique(subPlan.id)
        ).resolves.toMatchObject({ echantillons, echantillonsManaged: false });
      }
    });

    test('should leave its own echantillons to a sub-plan managing its own substance kinds', async () => {
      await savePlanSamples(false);
      await newKysely2.transaction().execute(async (trx) => {
        await programmingSubPlanRepository.updateSettings(
          DAOAVolailleInProgressSubPlanFixture.id,
          {
            substanceKinds: ['Copper'],
            substanceKindsManaged: true,
            echantillons: [defaultProgrammingPlanSample],
            echantillonsManaged: true
          },
          trx
        );
      });

      await savePlanSamples(true);

      await expect(
        programmingSubPlanRepository.findUnique(
          DAOAVolailleInProgressSubPlanFixture.id
        )
      ).resolves.toMatchObject({
        echantillons: [defaultProgrammingPlanSample],
        echantillonsManaged: true
      });
      await expect(
        programmingSubPlanRepository.findUnique(
          DAOABovinInProgressSubPlanFixture.id
        )
      ).resolves.toMatchObject({ echantillons, echantillonsManaged: false });
    });

    test('should freeze the inherited configuration once the plan stops managing it', async () => {
      await savePlanSamples(true);
      await savePlanSamples(false);

      for (const subPlan of subPlanFixtures) {
        await expect(findOwnSettings(subPlan.id)).resolves.toMatchObject({
          echantillons,
          echantillonsManaged: true
        });
      }
    });
  });

  describe('when a sub-plan detaches or reattaches', () => {
    test('should resolve on its own value, leaving its siblings inherited', async () => {
      await managePlanStages([{ stage: 'TRANSFORMATION', subStages: [] }]);

      await newKysely2.transaction().execute(async (trx) => {
        await programmingSubPlanRepository.updateSettings(
          DAOAVolailleInProgressSubPlanFixture.id,
          {
            stages: [{ stage: 'ELEVAGE', subStages: [] }],
            stagesManaged: true
          },
          trx
        );
      });
      await expect(
        programmingSubPlanRepository.findUnique(
          DAOAVolailleInProgressSubPlanFixture.id
        )
      ).resolves.toMatchObject({
        stages: [{ stage: 'ELEVAGE', subStages: [] }],
        stagesManaged: true
      });
      await expect(
        programmingSubPlanRepository.findUnique(
          DAOABovinInProgressSubPlanFixture.id
        )
      ).resolves.toMatchObject({
        stages: [{ stage: 'TRANSFORMATION', subStages: [] }],
        stagesManaged: false
      });
    });

    test('should resolve on the plan value again once reattached', async () => {
      await managePlanStages([{ stage: 'TRANSFORMATION', subStages: [] }]);
      await newKysely2.transaction().execute(async (trx) => {
        await programmingSubPlanRepository.updateSettings(
          DAOAVolailleInProgressSubPlanFixture.id,
          {
            stages: [{ stage: 'ELEVAGE', subStages: [] }],
            stagesManaged: true
          },
          trx
        );

        await programmingSubPlanRepository.updateSettings(
          DAOAVolailleInProgressSubPlanFixture.id,
          {
            stages: [{ stage: 'ELEVAGE', subStages: [] }],
            stagesManaged: false
          },
          trx
        );
      });

      await expect(
        programmingSubPlanRepository.findUnique(
          DAOAVolailleInProgressSubPlanFixture.id
        )
      ).resolves.toMatchObject({
        stages: [{ stage: 'TRANSFORMATION', subStages: [] }],
        stagesManaged: false
      });
    });
  });

  test('should keep targeting the same users through the resolution view', async () => {
    const targetedSubPlanIds = async () =>
      (
        await userRepository.findUnique(SamplerDaoaFixture.id)
      )?.programmingSubPlans.map((subPlan) => subPlan.id) ?? [];

    const subPlanIds = subPlanFixtures.map((subPlan) => subPlan.id);

    for (const subPlan of subPlanFixtures) {
      await newKysely2.transaction().execute((trx) =>
        programmingSubPlanRepository.updateSettings(
          subPlan.id,
          {
            stages: null,
            stagesManaged: true
          },
          trx
        )
      );
    }

    await expect(targetedSubPlanIds()).resolves.toEqual(
      expect.not.arrayContaining(subPlanIds)
    );

    await managePlanStages([{ stage: 'ABATTAGE', subStages: [] }]);

    await expect(targetedSubPlanIds()).resolves.toEqual(
      expect.arrayContaining(subPlanIds)
    );
  });
});

describe('ProgrammingPlan sampler form inheritance', () => {
  const programmingPlanId = DAOAInProgressProgrammingPlanFixture.id;
  const volailleSubPlanId = DAOAVolailleInProgressSubPlanFixture.id;
  const bovinSubPlanId = DAOABovinInProgressSubPlanFixture.id;
  const subPlanIds = [volailleSubPlanId, bovinSubPlanId];

  const managedFieldKeys = ['testManagedFieldA', 'testManagedFieldB'];
  let fieldIdByKey: Record<string, SpecificDataFieldId>;
  let optionIds: SpecificDataFieldOptionId[];
  let planSettings: ProgrammingPlanSettings;

  beforeAll(async () => {
    const fields = await kysely
      .insertInto('specificDataFields')
      .values(
        managedFieldKeys.map((key) => ({
          key,
          inputType: 'select',
          label: `Descripteur ${key}`
        }))
      )
      .returning(['id', 'key'])
      .execute();

    fieldIdByKey = Object.fromEntries(fields.map((_) => [_.key, _.id]));

    const options = await kysely
      .insertInto('specificDataFieldOptions')
      .values(
        ['OPT1', 'OPT2'].map((value, index) => ({
          fieldKey: managedFieldKeys[0],
          value,
          label: value,
          order: index + 1,
          sachaCommemoratifValueSigle: null
        }))
      )
      .returning('id')
      .execute();

    optionIds = options.map((_) => _.id);

    planSettings = ProgrammingPlanSettings.parse(
      await kysely
        .selectFrom('programmingPlans')
        .select(ProgrammingPlanSettings.keyof().options)
        .where('id', '=', programmingPlanId)
        .executeTakeFirstOrThrow()
    );
  });

  afterEach(async () => {
    const fieldIds = Object.values(fieldIdByKey);
    await kysely
      .deleteFrom('programmingSubPlanFieldsRaw')
      .where('fieldId', 'in', fieldIds)
      .execute();
    await kysely
      .deleteFrom('programmingPlanFields')
      .where('fieldId', 'in', fieldIds)
      .execute();
  });

  afterAll(async () => {
    await kysely
      .deleteFrom('specificDataFields')
      .where('key', 'in', managedFieldKeys)
      .execute();
  });

  const planField = (
    key: string,
    field: Partial<ProgrammingPlanFieldSetting> = {}
  ): ProgrammingPlanFieldSetting => ({
    fieldId: fieldIdByKey[key],
    required: true,
    optionIds: [],
    ...field
  });

  const savePlanForm = (fields: ProgrammingPlanFieldSetting[]) =>
    programmingPlanSettingsService.savePlanSettings(programmingPlanId, {
      ...planSettings,
      settingsCompleted: false,
      nationalCoordinators:
        DAOAInProgressProgrammingPlanFixture.nationalCoordinators,
      technicalInstruction: null,
      fields
    });

  const subPlanForm = (programmingSubPlanId: ProgrammingSubPlanId) =>
    specificDataFieldConfigRepository.findSubPlanFieldSettings(
      programmingSubPlanId
    );

  const saveSubPlanForm = async (
    programmingSubPlanId: ProgrammingSubPlanId,
    fields: ProgrammingSubPlanFieldSetting[]
  ) => {
    const settings = await findOwnSettings(programmingSubPlanId);
    const subPlan =
      await programmingSubPlanRepository.findUnique(programmingSubPlanId);
    await programmingPlanSettingsService.saveSubPlanSettings(
      programmingPlanId,
      programmingSubPlanId,
      {
        ...settings!,
        matrices: subPlan!.matrices,
        context: subPlan!.context,
        settingsCompleted: false,
        fields
      }
    );
  };

  const editSubPlanField = async (
    programmingSubPlanId: ProgrammingSubPlanId,
    key: string,
    change: Partial<ProgrammingSubPlanFieldSetting>
  ) => {
    const fields = await subPlanForm(programmingSubPlanId);
    await saveSubPlanForm(
      programmingSubPlanId,
      fields.map((field) =>
        field.fieldId === fieldIdByKey[key] ? { ...field, ...change } : field
      )
    );
  };

  const appendOwnSubPlanField = async (
    programmingSubPlanId: ProgrammingSubPlanId,
    key: string,
    required = false
  ) => {
    const fields = await subPlanForm(programmingSubPlanId);
    await saveSubPlanForm(programmingSubPlanId, [
      ...fields,
      {
        fieldId: fieldIdByKey[key],
        required,
        optionIds: [],
        inheritance: 'Own',
        managedAtPlanLevel: false
      }
    ]);
  };

  const subPlanFormField = async (
    programmingSubPlanId: ProgrammingSubPlanId,
    key: string
  ) =>
    (
      await specificDataFieldConfigRepository.findByPlanSubPlan(
        programmingSubPlanId
      )
    ).find((config) => config.field.key === key);

  const subPlanFormKeys = async (programmingSubPlanId: ProgrammingSubPlanId) =>
    (
      await specificDataFieldConfigRepository.findByPlanSubPlan(
        programmingSubPlanId
      )
    ).map((config) => config.field.key);

  const rawOrders = async (programmingSubPlanId: ProgrammingSubPlanId) =>
    kysely
      .selectFrom('programmingSubPlanFieldsRaw')
      .select(['fieldId', 'order'])
      .where('programmingSubPlanId', '=', programmingSubPlanId)
      .where('fieldId', 'in', Object.values(fieldIdByKey))
      .orderBy('fieldId')
      .execute();

  describe('when the plan starts managing a descriptor', () => {
    test('should hand it down to every sub-plan, at the head of the form', async () => {
      await savePlanForm([planField(managedFieldKeys[0], { optionIds })]);

      for (const programmingSubPlanId of subPlanIds) {
        const config = await subPlanFormField(
          programmingSubPlanId,
          managedFieldKeys[0]
        );

        expect(config).toMatchObject({
          order: 1,
          required: true,
          inheritance: 'Inherited'
        });
        expect(config?.field.options.map((_) => _.value)).toEqual([
          'OPT1',
          'OPT2'
        ]);
      }
    });

    test('should make a descriptor the sub-plan already carried join the plan block', async () => {
      await appendOwnSubPlanField(volailleSubPlanId, managedFieldKeys[0]);

      expect(
        await subPlanFormField(volailleSubPlanId, managedFieldKeys[0])
      ).toMatchObject({
        order: DAOAVolailleFieldConfigs.length + 1,
        inheritance: 'Own'
      });

      await savePlanForm([planField(managedFieldKeys[0])]);

      expect(
        await subPlanFormField(volailleSubPlanId, managedFieldKeys[0])
      ).toMatchObject({
        order: 1,
        inheritance: 'Inherited',
        required: true
      });
    });
  });

  describe('when a sub-plan detaches a descriptor', () => {
    test('should copy the plan value and keep the plan position, leaving its siblings inherited', async () => {
      await savePlanForm([planField(managedFieldKeys[0], { optionIds })]);

      await editSubPlanField(volailleSubPlanId, managedFieldKeys[0], {
        inheritance: 'Own'
      });

      const detached = await subPlanFormField(
        volailleSubPlanId,
        managedFieldKeys[0]
      );
      expect(detached).toMatchObject({
        order: 1,
        required: true,
        inheritance: 'Own'
      });
      expect(detached?.field.options.map((_) => _.value)).toEqual([
        'OPT1',
        'OPT2'
      ]);
      expect(
        await subPlanFormField(bovinSubPlanId, managedFieldKeys[0])
      ).toMatchObject({ inheritance: 'Inherited' });
    });
  });

  describe('when a sub-plan excludes a descriptor', () => {
    test('should drop it from its form only, and keep showing it in the settings form', async () => {
      await savePlanForm([planField(managedFieldKeys[0])]);

      await editSubPlanField(volailleSubPlanId, managedFieldKeys[0], {
        inheritance: 'Excluded'
      });

      expect(
        await subPlanFormField(volailleSubPlanId, managedFieldKeys[0])
      ).toBeUndefined();
      expect(
        await subPlanFormField(bovinSubPlanId, managedFieldKeys[0])
      ).toBeDefined();

      expect(await subPlanForm(volailleSubPlanId)).toContainEqual(
        expect.objectContaining({
          fieldId: fieldIdByKey[managedFieldKeys[0]],
          inheritance: 'Excluded',
          managedAtPlanLevel: true
        })
      );
    });
  });

  describe('when the plan reorders its block', () => {
    test('should reorder every sub-plan form without touching their rows', async () => {
      await savePlanForm([
        planField(managedFieldKeys[0]),
        planField(managedFieldKeys[1])
      ]);

      expect((await subPlanFormKeys(volailleSubPlanId)).slice(0, 2)).toEqual(
        managedFieldKeys
      );
      const ordersBefore = await rawOrders(volailleSubPlanId);

      await savePlanForm([
        planField(managedFieldKeys[1]),
        planField(managedFieldKeys[0])
      ]);

      expect((await subPlanFormKeys(bovinSubPlanId)).slice(0, 2)).toEqual([
        managedFieldKeys[1],
        managedFieldKeys[0]
      ]);
      await expect(rawOrders(volailleSubPlanId)).resolves.toEqual(ordersBefore);
    });
  });

  describe('when the plan stops managing a descriptor', () => {
    test('should freeze the inherited ones, drop the excluded ones and restore the fallback positions', async () => {
      await savePlanForm([planField(managedFieldKeys[0], { optionIds })]);
      await editSubPlanField(volailleSubPlanId, managedFieldKeys[0], {
        inheritance: 'Excluded'
      });

      await savePlanForm([]);

      expect(
        await subPlanFormField(volailleSubPlanId, managedFieldKeys[0])
      ).toBeUndefined();

      const frozen = await subPlanFormField(
        bovinSubPlanId,
        managedFieldKeys[0]
      );
      expect(frozen).toMatchObject({
        required: true,
        inheritance: 'Own',
        order: DAOABovinFieldConfigs.length + 1
      });
      expect(frozen?.field.options.map((_) => _.value)).toEqual([
        'OPT1',
        'OPT2'
      ]);
    });
  });

  test('should normalise an inheritance the plan does not back', async () => {
    await appendOwnSubPlanField(volailleSubPlanId, managedFieldKeys[0]);

    await editSubPlanField(volailleSubPlanId, managedFieldKeys[0], {
      inheritance: 'Inherited'
    });

    expect(
      await subPlanFormField(volailleSubPlanId, managedFieldKeys[0])
    ).toMatchObject({ inheritance: 'Own' });
  });

  test('should give back a descriptor the sub-plan form left out', async () => {
    await savePlanForm([planField(managedFieldKeys[0])]);

    await saveSubPlanForm(
      volailleSubPlanId,
      (await subPlanForm(volailleSubPlanId)).filter(
        ({ fieldId }) => fieldId !== fieldIdByKey[managedFieldKeys[0]]
      )
    );

    expect(
      await subPlanFormField(volailleSubPlanId, managedFieldKeys[0])
    ).toMatchObject({ inheritance: 'Inherited' });
  });

  test('should leave the sub-plan untouched when its form is written back unchanged', async () => {
    await savePlanForm([
      planField(managedFieldKeys[0], { optionIds }),
      planField(managedFieldKeys[1])
    ]);
    await editSubPlanField(volailleSubPlanId, managedFieldKeys[1], {
      inheritance: 'Excluded'
    });

    const before = await subPlanForm(volailleSubPlanId);
    await saveSubPlanForm(volailleSubPlanId, before);

    await expect(subPlanForm(volailleSubPlanId)).resolves.toEqual(before);
  });
});
