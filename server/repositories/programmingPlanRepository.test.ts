import { Regions } from 'maestro-shared/referential/Region';
import { planDistributionKind } from 'maestro-shared/schema/ProgrammingPlan/DistributionKind';
import {
  DAOAInProgressProgrammingPlanFixture,
  DAOAValidatedProgrammingPlanFixture,
  PPVValidatedProgrammingPlanFixture
} from 'maestro-shared/test/programmingPlanFixtures';
import { describe, expect, test } from 'vitest';
import { newKysely2 } from './kysely';
import programmingPlanRepository from './programmingPlanRepository';

describe('findUnique', () => {
  test('should give the matrices of each sub-plan', async () => {
    const programmingPlan = await programmingPlanRepository.findUnique(
      DAOAInProgressProgrammingPlanFixture.id
    );

    expect(
      programmingPlan?.subPlans.map(({ id, matrices }) => ({ id, matrices }))
    ).toStrictEqual(
      DAOAInProgressProgrammingPlanFixture.subPlans.map(({ id, matrices }) => ({
        id,
        matrices
      }))
    );
  });
});

describe('upsertManyLocalStatus', () => {
  test('should insert the missing statuses, then update only the given ones', async () => {
    const programmingPlanId = DAOAInProgressProgrammingPlanFixture.id;
    const distributionKind = planDistributionKind(
      DAOAInProgressProgrammingPlanFixture
    );
    const [department1, department2] = Regions['84'].departments;

    const findLocalStatus = () =>
      newKysely2
        .selectFrom('programming_plan_local_status')
        .select(['region', 'department', 'status', 'sent_at', 'last_sent_at'])
        .where('programming_plan_id', '=', programmingPlanId)
        .execute();
    const findDepartment1 = async () =>
      (await findLocalStatus()).find(
        ({ department }) => department === department1
      );

    const initialLocalStatus = await findLocalStatus();

    await programmingPlanRepository.upsertManyLocalStatus(
      programmingPlanId,
      [
        {
          region: '84',
          department: department1,
          status: 'SubmittedToDepartments'
        },
        {
          region: '84',
          department: department2,
          status: 'SubmittedToDepartments'
        }
      ],
      distributionKind
    );

    const department2Submitted = {
      region: '84',
      department: department2,
      status: 'SubmittedToDepartments',
      sent_at: null,
      last_sent_at: null
    };
    const insertedLocalStatus = await findLocalStatus();
    expect(insertedLocalStatus).toHaveLength(initialLocalStatus.length + 2);
    expect(insertedLocalStatus).toEqual(
      expect.arrayContaining([
        ...initialLocalStatus,
        { ...department2Submitted, department: department1 },
        department2Submitted
      ])
    );

    const sentAtDate = new Date('2026-03-10T10:00:00Z');
    await programmingPlanRepository.upsertManyLocalStatus(
      programmingPlanId,
      [{ region: '84', department: department1, status: 'Validated' }],
      distributionKind,
      sentAtDate
    );

    expect(await findDepartment1()).toMatchObject({
      status: 'Validated',
      sent_at: sentAtDate,
      last_sent_at: sentAtDate
    });

    const newSentAtDate = new Date('2026-03-20T10:00:00Z');
    await programmingPlanRepository.upsertManyLocalStatus(
      programmingPlanId,
      [{ region: '84', department: department1, status: 'Closed' }],
      distributionKind,
      newSentAtDate
    );

    expect(await findDepartment1()).toMatchObject({
      status: 'Closed',
      sent_at: sentAtDate,
      last_sent_at: newSentAtDate
    });

    const updatedLocalStatus = await findLocalStatus();
    expect(updatedLocalStatus).toHaveLength(insertedLocalStatus.length);
    expect(updatedLocalStatus).toEqual(
      expect.arrayContaining([...initialLocalStatus, department2Submitted])
    );
  });
});

describe('findMany', () => {
  test('should give a department the regional plans of its region, but not the other plans without a departmental status', async () => {
    const programmingPlans = await programmingPlanRepository.findMany({
      region: '44',
      department: Regions['44'].departments[0]
    });

    const ids = programmingPlans.map(({ id }) => id);
    expect(ids).toContain(PPVValidatedProgrammingPlanFixture.id);
    expect(ids).not.toContain(DAOAValidatedProgrammingPlanFixture.id);
    expect(ids).not.toContain(DAOAInProgressProgrammingPlanFixture.id);
  });
});
