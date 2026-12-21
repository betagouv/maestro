import { describe, expect, test } from 'vitest';
import { sachaConfRepository } from './sachaConfRepository';

describe('sachaConfRepository', () => {
  test('get and update version', async () => {
    const conf = await sachaConfRepository.get();
    expect(conf.version_reference_standardisees).toBe('v0');
    expect(conf.version_reference_prescripteur).toBe('v0');

    await sachaConfRepository.update({ version_reference_standardisees: 'v2' });

    let updatedConf = await sachaConfRepository.get();
    expect(updatedConf.version_reference_standardisees).toBe('v2');
    expect(updatedConf.version_reference_prescripteur).toBe('v0');

    await sachaConfRepository.update({ version_reference_prescripteur: 'v2' });

    updatedConf = await sachaConfRepository.get();
    expect(updatedConf.version_reference_standardisees).toBe('v2');
    expect(updatedConf.version_reference_prescripteur).toBe('v2');
  });
});
