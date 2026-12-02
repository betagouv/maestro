import { describe, expect, test } from 'vitest';
import { Regions } from '../../referential/Region';
import {
  DAOABovinValidatedSubPlanFixture,
  DAOAVolailleValidatedSubPlanFixture,
  PPVInProgressSubPlanFixture
} from '../../test/programmingPlanFixtures';
import {
  AdminFixture,
  DepartmentalCoordinator,
  genUser,
  NationalCoordinator,
  NationalObserver,
  Region1Fixture,
  RegionalCoordinator,
  RegionalObserver,
  Sampler1Fixture,
  SamplerDaoaFixture
} from '../../test/userFixtures';
import { toArray } from '../../utils/utils';
import type { Matrix } from '../Matrix/MatrixReferential';
import { programmingPlanIdValidator } from '../ProgrammingPlan/ProgrammingPlanId';
import { departmentIsRequired } from '../User/User';
import { buildFindSampleOptions } from './FindSampleOptions';

describe('buildFindSampleOptions', () => {
  const baseQuery = {
    programmingPlanIds: toArray(
      programmingPlanIdValidator.parse('00000000-0000-0000-0000-000000000000')
    )
  };

  describe('National roles', () => {
    test('NationalCoordinator can access all regions and departments', () => {
      const result = buildFindSampleOptions(
        NationalCoordinator,
        'NationalCoordinator',
        {
          ...baseQuery,
          regions: [Region1Fixture],
          departments: ['01', '02']
        }
      );

      expect(result.regions).toEqual([Region1Fixture]);
      expect(result.departments).toEqual(['01', '02']);
      expect(result.companySirets).toBeUndefined();
    });

    test('NationalCoordinator without query filters gets all data', () => {
      const result = buildFindSampleOptions(
        NationalCoordinator,
        'NationalCoordinator',
        baseQuery
      );

      expect(result.regions).toBeUndefined();
      expect(result.departments).toBeUndefined();
      expect(result.companySirets).toBeUndefined();
    });

    test('NationalCoordinator can filter by specific region', () => {
      const result = buildFindSampleOptions(
        NationalCoordinator,
        'NationalCoordinator',
        {
          ...baseQuery,
          regions: ['93']
        }
      );

      expect(result.regions).toEqual(['93']);
    });

    test('NationalCoordinator is restricted to the sub plans they own', () => {
      const result = buildFindSampleOptions(
        NationalCoordinator,
        'NationalCoordinator',
        { ...baseQuery, programmingSubPlanIds: [] }
      );

      expect(result.programmingSubPlanIds).toEqual(
        NationalCoordinator.programmingSubPlans.map((subPlan) => subPlan.id)
      );
    });

    test('AdministratorMaestro is not restricted to any sub plan', () => {
      const result = buildFindSampleOptions(
        AdminFixture,
        'AdministratorMaestro',
        baseQuery
      );

      expect(result.programmingSubPlanIds).toBeUndefined();
    });

    test('NationalObserver can access all regions and departments', () => {
      const result = buildFindSampleOptions(
        NationalObserver,
        'NationalObserver',
        {
          ...baseQuery,
          regions: [Region1Fixture],
          departments: ['01', '02']
        }
      );

      expect(result.regions).toEqual([Region1Fixture]);
      expect(result.departments).toEqual(['01', '02']);
      expect(result.companySirets).toBeUndefined();
    });

    test('AdministratorMaestro can access all regions and departments', () => {
      const result = buildFindSampleOptions(
        AdminFixture,
        'AdministratorMaestro',
        {
          ...baseQuery,
          regions: [Region1Fixture],
          departments: ['01', '02']
        }
      );

      expect(result.regions).toEqual([Region1Fixture]);
      expect(result.departments).toEqual(['01', '02']);
      expect(result.companySirets).toBeUndefined();
    });
  });

  describe('Regional roles', () => {
    test('RegionalCoordinator is restricted to their region', () => {
      const result = buildFindSampleOptions(
        RegionalCoordinator,
        'RegionalCoordinator',
        {
          ...baseQuery,
          regions: ['52'],
          departments: ['01', '02']
        }
      );

      expect(result.regions).toEqual([RegionalCoordinator.region]);
      expect(result.departments).toEqual(['01', '02']);
      expect(result.companySirets).toBeUndefined();
    });

    test('RegionalCoordinator can filter by specific departments in their region', () => {
      const regionDepartments = Regions[RegionalCoordinator.region].departments;
      const result = buildFindSampleOptions(
        RegionalCoordinator,
        'RegionalCoordinator',
        {
          ...baseQuery,
          departments: [regionDepartments[0], regionDepartments[1]]
        }
      );

      expect(result.regions).toEqual([RegionalCoordinator.region]);
      expect(result.departments).toEqual([
        regionDepartments[0],
        regionDepartments[1]
      ]);
    });

    test('RegionalCoordinator can filter by one of their sub plans', () => {
      const result = buildFindSampleOptions(
        RegionalCoordinator,
        'RegionalCoordinator',
        {
          ...baseQuery,
          programmingSubPlanIds: [PPVInProgressSubPlanFixture.id]
        }
      );

      expect(result.programmingSubPlanIds).toEqual([
        PPVInProgressSubPlanFixture.id
      ]);
    });

    test('RegionalCoordinator cannot filter by a sub plan they do not own', () => {
      const result = buildFindSampleOptions(
        RegionalCoordinator,
        'RegionalCoordinator',
        {
          ...baseQuery,
          programmingSubPlanIds: [
            PPVInProgressSubPlanFixture.id,
            DAOABovinValidatedSubPlanFixture.id
          ]
        }
      );

      expect(result.programmingSubPlanIds).toEqual([
        PPVInProgressSubPlanFixture.id
      ]);
    });

    test('RegionalObserver is restricted to their region', () => {
      const result = buildFindSampleOptions(
        RegionalObserver,
        'RegionalObserver',
        {
          ...baseQuery,
          regions: ['52'],
          departments: ['01', '02']
        }
      );

      expect(result.regions).toEqual([RegionalObserver.region]);
      expect(result.departments).toEqual(['01', '02']);
      expect(result.companySirets).toBeUndefined();
    });

    test('RegionalCoordinator who is also a DAOA sampler is not forced to their own department', () => {
      const regionalSampler = genUser({
        roles: ['RegionalCoordinator', 'Sampler'],
        region: Region1Fixture,
        programmingSubPlans: [
          DAOAVolailleValidatedSubPlanFixture,
          DAOABovinValidatedSubPlanFixture
        ]
      });
      expect(departmentIsRequired(regionalSampler)).toBe(true);
      expect(regionalSampler.department).not.toBeNull();

      const result = buildFindSampleOptions(
        regionalSampler,
        'RegionalCoordinator',
        {
          ...baseQuery,
          departments: ['01', '02']
        }
      );

      expect(result.regions).toEqual([regionalSampler.region]);
      expect(result.departments).toEqual(['01', '02']);
    });
  });

  describe('Departmental roles', () => {
    test('DepartmentalCoordinator is restricted to their region and department', () => {
      const result = buildFindSampleOptions(
        DepartmentalCoordinator,
        'DepartmentalCoordinator',
        {
          ...baseQuery,
          regions: ['52'],
          departments: ['01', '02']
        }
      );

      expect(result.regions).toEqual([DepartmentalCoordinator.region]);
      expect(result.departments).toEqual([DepartmentalCoordinator.department]);
      expect(result.companySirets).toBeUndefined();
    });

    test('DepartmentalCoordinator can query with companySirets filter', () => {
      const result = buildFindSampleOptions(
        DepartmentalCoordinator,
        'DepartmentalCoordinator',
        {
          ...baseQuery,
          companySirets: ['12345678901234', '98765432109876']
        }
      );

      expect(result.regions).toEqual([DepartmentalCoordinator.region]);
      expect(result.departments).toEqual([DepartmentalCoordinator.department]);
      expect(result.companySirets).toEqual([
        '12345678901234',
        '98765432109876'
      ]);
    });
  });

  describe('Sampler role', () => {
    test('Sampler PPV is restricted to their region', () => {
      const result = buildFindSampleOptions(Sampler1Fixture, 'Sampler', {
        ...baseQuery,
        regions: ['52'],
        departments: ['01', '02']
      });

      expect(result.regions).toEqual([Sampler1Fixture.region]);
      expect(result.departments).toEqual(['01', '02']);
      expect(result.companySirets).toBeUndefined();
    });

    test('Sampler DAOA is restricted to their region, department and companies', () => {
      const result = buildFindSampleOptions(SamplerDaoaFixture, 'Sampler', {
        ...baseQuery,
        regions: ['52'],
        departments: ['01', '02'],
        companySirets: ['11111111111111', '22222222222222']
      });

      expect(result.regions).toEqual([SamplerDaoaFixture.region]);
      expect(result.departments).toEqual([SamplerDaoaFixture.department]);
      expect(result.companySirets).toEqual(
        SamplerDaoaFixture.companies.map((c) => c.siret)
      );
    });

    test('Sampler DAOA cannot override their companies', () => {
      const otherSirets = ['99999999999999'];
      const result = buildFindSampleOptions(SamplerDaoaFixture, 'Sampler', {
        ...baseQuery,
        companySirets: otherSirets
      });

      expect(result.companySirets).toEqual(
        SamplerDaoaFixture.companies.map((c) => c.siret)
      );
      expect(result.companySirets).not.toEqual(otherSirets);
    });
  });

  describe('Query parameters', () => {
    test('preserves all query parameters', () => {
      const query = {
        ...baseQuery,
        contexts: ['Control' as const],
        statuses: ['Submitted' as const],
        matrices: ['A01BR' as Matrix],
        sampledDate: '2024-01-01',
        reference: 'REF-123',
        compliance: 'Compliant' as const,
        withAtLeastOneResidue: true,
        perPage: 10,
        page: 2
      };

      const result = buildFindSampleOptions(
        NationalCoordinator,
        'NationalCoordinator',
        query
      );

      expect(result).toMatchObject({
        programmingPlanIds: baseQuery.programmingPlanIds,
        contexts: query.contexts,
        statuses: query.statuses,
        matrices: query.matrices,
        sampledDate: query.sampledDate,
        reference: query.reference,
        compliance: query.compliance,
        withAtLeastOneResidue: query.withAtLeastOneResidue,
        perPage: query.perPage,
        page: query.page
      });
    });
  });
});
