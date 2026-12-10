import type {
  SpecificDataFieldId,
  SpecificDataFieldOptionId
} from 'maestro-shared/schema/SpecificData/ProgrammingSubPlanFieldConfig';
import {
  DAOAInProgressBovinSubPlanId,
  DAOAInProgressProgrammingPlanFixture,
  DAOAInProgressVolailleSubPlanId,
  PPVValidatedSubPlanId
} from 'maestro-shared/test/programmingPlanFixtures';
import {
  AllFieldConfigs,
  DAOABovinFieldConfigs,
  DAOAVolailleFieldConfigs,
  PPVFieldConfigs,
  SachaFieldConfigs,
  StageFieldOptions
} from 'maestro-shared/test/specificDataFixtures';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { executeNewTransaction, kysely, newKysely2 } from './kysely';
import { specificDataFieldConfigRepository } from './specificDataFieldConfigRepository';

const sachaFieldKeys = [...new Set(SachaFieldConfigs.map((c) => c.field.key))];

const ppvOnlyKeys = PPVFieldConfigs.map((c) => c.field.key).filter(
  (key) => !sachaFieldKeys.includes(key)
);

// findSachaFields queries specificDataFieldOptions directly (not filtered by plan kind),
// so it returns ALL options for each field across all plan kinds.
const allOptionValuesByFieldKey = new Map(
  sachaFieldKeys.map((key) => [
    key,
    key === 'stage'
      ? StageFieldOptions.map((o) => o.value)
      : [
          ...new Map(
            AllFieldConfigs.filter((c) => c.field.key === key)
              .flatMap((c) => c.field.options)
              .map((o) => [o.value, o.value])
          ).values()
        ]
  ])
);

describe('findByPlanKind', () => {
  describe('PPV', () => {
    test('returns fields in order', async () => {
      const configs = await specificDataFieldConfigRepository.findByPlanSubPlan(
        PPVValidatedSubPlanId
      );

      expect(configs).toHaveLength(PPVFieldConfigs.length);
      expect(configs.map((c) => c.field.key)).toEqual(
        PPVFieldConfigs.map((c) => c.field.key)
      );
    });

    test('sets required flag correctly', async () => {
      const configs = await specificDataFieldConfigRepository.findByPlanSubPlan(
        PPVValidatedSubPlanId
      );

      const byKey = Object.fromEntries(configs.map((c) => [c.field.key, c]));
      for (const fixture of PPVFieldConfigs) {
        expect(byKey[fixture.field.key].required).toBe(fixture.required);
      }
    });

    test('returns correct options per field', async () => {
      const configs = await specificDataFieldConfigRepository.findByPlanSubPlan(
        PPVValidatedSubPlanId
      );

      const byKey = Object.fromEntries(configs.map((c) => [c.field.key, c]));
      for (const fixture of PPVFieldConfigs) {
        expect(
          byKey[fixture.field.key].field.options.map((o) => o.value)
        ).toEqual(fixture.field.options.map((o) => o.value));
      }
    });
  });

  describe('DAOA_VOLAILLE', () => {
    test('returns fields in order', async () => {
      const configs = await specificDataFieldConfigRepository.findByPlanSubPlan(
        DAOAInProgressVolailleSubPlanId
      );

      expect(configs).toHaveLength(DAOAVolailleFieldConfigs.length);
      expect(configs.map((c) => c.field.key)).toEqual(
        DAOAVolailleFieldConfigs.map((c) => c.field.key)
      );
    });

    test('returns correct options per field', async () => {
      const configs = await specificDataFieldConfigRepository.findByPlanSubPlan(
        DAOAInProgressVolailleSubPlanId
      );

      const byKey = Object.fromEntries(configs.map((c) => [c.field.key, c]));
      for (const fixture of DAOAVolailleFieldConfigs) {
        expect(
          byKey[fixture.field.key].field.options.map((o) => o.value)
        ).toEqual(fixture.field.options.map((o) => o.value));
      }
    });
  });

  describe('DAOA_BOVIN', () => {
    test('returns fields in order', async () => {
      const configs = await specificDataFieldConfigRepository.findByPlanSubPlan(
        DAOAInProgressBovinSubPlanId
      );

      expect(configs).toHaveLength(DAOABovinFieldConfigs.length);
      expect(configs.map((c) => c.field.key)).toEqual(
        DAOABovinFieldConfigs.map((c) => c.field.key)
      );
    });

    test('returns correct options per field', async () => {
      const configs = await specificDataFieldConfigRepository.findByPlanSubPlan(
        DAOAInProgressBovinSubPlanId
      );

      const byKey = Object.fromEntries(configs.map((c) => [c.field.key, c]));
      for (const fixture of DAOABovinFieldConfigs) {
        expect(
          byKey[fixture.field.key].field.options.map((o) => o.value)
        ).toEqual(fixture.field.options.map((o) => o.value));
      }
    });
  });
});

describe('field CRUD', () => {
  const testKey = 'testRepoFieldCRUD';

  afterAll(async () => {
    await kysely
      .deleteFrom('specificDataFields')
      .where('key', '=', testKey)
      .execute();
  });

  test('creates, queries, updates and deletes a field', async () => {
    // create
    const created = await specificDataFieldConfigRepository.createField({
      key: testKey,
      inputType: 'text',
      label: 'CRUD Test Field'
    });
    expect(created).toMatchObject({
      id: expect.any(String),
      key: testKey,
      inputType: 'text',
      label: 'CRUD Test Field',
      hintText: null,
      options: []
    });

    // query (findAllFields should include the new field)
    const all = await specificDataFieldConfigRepository.findAllFields();
    const found = all.find((f) => f.key === testKey);
    expect(found).toBeDefined();
    expect(found!.id).toBe(created.id);

    // update
    const updated = await specificDataFieldConfigRepository.updateField(
      created.id,
      { label: 'Updated Label', hintText: 'A hint' }
    );
    expect(updated).toMatchObject({
      id: created.id,
      key: testKey,
      label: 'Updated Label',
      hintText: 'A hint'
    });

    // delete
    await specificDataFieldConfigRepository.deleteField(created.id);
    const afterDelete = await specificDataFieldConfigRepository.findAllFields();
    expect(afterDelete.find((f) => f.key === testKey)).toBeUndefined();
  });
});

describe('field option CRUD', () => {
  const testKey = 'testRepoOptionCRUD';

  afterAll(async () => {
    await kysely
      .deleteFrom('specificDataFields')
      .where('key', '=', testKey)
      .execute();
  });

  test('creates, updates and deletes an option on a field', async () => {
    const field = await specificDataFieldConfigRepository.createField({
      key: testKey,
      inputType: 'select',
      label: 'Option CRUD Field'
    });

    // create option
    const created = await specificDataFieldConfigRepository.createFieldOption(
      field.id,
      { value: 'OPT1', label: 'Option 1', order: 1 }
    );
    expect(created).toMatchObject({
      id: expect.any(String),
      value: 'OPT1',
      label: 'Option 1',
      order: 1
    });

    // findAllFields includes option in field response
    const all = await specificDataFieldConfigRepository.findAllFields();
    const withOption = all.find((f) => f.key === testKey);
    expect(withOption!.options).toHaveLength(1);
    expect(withOption!.options[0].value).toBe('OPT1');

    // update option
    const updated = await specificDataFieldConfigRepository.updateFieldOption(
      created!.id,
      { label: 'Option 1 Updated', order: 2 }
    );
    expect(updated).toMatchObject({
      id: created!.id,
      value: 'OPT1',
      label: 'Option 1 Updated',
      order: 2
    });

    // delete option
    await specificDataFieldConfigRepository.deleteFieldOption(created!.id);
    const afterDelete = await specificDataFieldConfigRepository.findAllFields();
    const afterDeleteField = afterDelete.find((f) => f.key === testKey);
    expect(afterDeleteField!.options).toHaveLength(0);
  });
});

describe('settings form snapshots', () => {
  const testKey = 'testRepoProgrammingSubPlanFieldCRUD';
  const programmingPlanId = DAOAInProgressProgrammingPlanFixture.id;
  let fieldId: SpecificDataFieldId;
  let optionId: SpecificDataFieldOptionId;

  beforeAll(async () => {
    const field = await kysely
      .insertInto('specificDataFields')
      .values({ key: testKey, inputType: 'select', label: 'Plan Kind CRUD' })
      .returning('id')
      .executeTakeFirstOrThrow();
    fieldId = field.id;

    const option = await kysely
      .insertInto('specificDataFieldOptions')
      .values({
        fieldKey: testKey,
        value: 'OPT1',
        label: 'Option 1',
        order: 1,
        sachaCommemoratifValueSigle: null
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    optionId = option.id;
  });

  afterAll(async () => {
    await kysely
      .deleteFrom('specificDataFields')
      .where('key', '=', testKey)
      .execute();
  });

  const subPlanForm = () =>
    specificDataFieldConfigRepository.findSubPlanFieldSettings(
      DAOAInProgressVolailleSubPlanId
    );

  test('adds and drops a sub-plan descriptor through a whole-form write', async () => {
    const before = await subPlanForm();
    const added = {
      fieldId,
      required: false,
      optionIds: [optionId],
      inheritance: 'Own' as const,
      managedAtPlanLevel: false
    };

    await executeNewTransaction((trx) =>
      specificDataFieldConfigRepository.replaceSubPlanFields(
        trx,
        DAOAInProgressVolailleSubPlanId,
        [...before, added]
      )
    );

    await expect(subPlanForm()).resolves.toEqual([...before, added]);

    const config = (
      await specificDataFieldConfigRepository.findByPlanSubPlan(
        DAOAInProgressVolailleSubPlanId
      )
    ).find((_) => _.field.key === testKey);
    expect(config).toMatchObject({
      order: before.length + 1,
      required: false
    });
    expect(config?.field.options.map((_) => _.value)).toEqual(['OPT1']);

    await executeNewTransaction((trx) =>
      specificDataFieldConfigRepository.replaceSubPlanFields(
        trx,
        DAOAInProgressVolailleSubPlanId,
        before
      )
    );

    await expect(subPlanForm()).resolves.toEqual(before);
  });

  test('adds and drops a plan descriptor through a whole-form write', async () => {
    const planField = { fieldId, required: true, optionIds: [optionId] };

    await newKysely2
      .transaction()
      .execute((trx) =>
        specificDataFieldConfigRepository.replacePlanFields(
          trx,
          programmingPlanId,
          [planField]
        )
      );

    await expect(
      specificDataFieldConfigRepository.findPlanFieldSettings(programmingPlanId)
    ).resolves.toEqual([planField]);

    await newKysely2
      .transaction()
      .execute((trx) =>
        specificDataFieldConfigRepository.replacePlanFields(
          trx,
          programmingPlanId,
          []
        )
      );

    await expect(
      specificDataFieldConfigRepository.findPlanFieldSettings(programmingPlanId)
    ).resolves.toEqual([]);
  });
});

describe('findSachaFields', () => {
  test('returns distinct fields from non-PPV plan kinds', async () => {
    const fields = await specificDataFieldConfigRepository.findSachaFields();

    expect(fields).toHaveLength(sachaFieldKeys.length);
  });

  test('does not include PPV-only fields', async () => {
    const fields = await specificDataFieldConfigRepository.findSachaFields();

    const keys = fields.map((f) => f.key);
    for (const key of ppvOnlyKeys) {
      expect(keys).not.toContain(key);
    }
  });

  test('includes all expected Sacha field keys', async () => {
    const fields = await specificDataFieldConfigRepository.findSachaFields();

    expect(fields.map((f) => f.key).sort()).toEqual([...sachaFieldKeys].sort());
  });

  test('returns correct options per field', async () => {
    const fields = await specificDataFieldConfigRepository.findSachaFields();

    const byKey = Object.fromEntries(fields.map((f) => [f.key, f]));
    for (const key of sachaFieldKeys) {
      const expectedValues = allOptionValuesByFieldKey.get(key) ?? [];
      expect(byKey[key].options.map((o) => o.value)).toEqual(
        expect.arrayContaining(expectedValues)
      );
      expect(byKey[key].options).toHaveLength(expectedValues.length);
    }
  });
});
