import { beforeEach, describe, expect, test, vi } from 'vitest';
import { HttpStatus } from '../constants/httpStatus';
import { executeWithLazyTransaction } from './lazyTransaction';

const { start, commit, rollback } = vi.hoisted(() => ({
  start: vi.fn(),
  commit: vi.fn(),
  rollback: vi.fn()
}));

vi.mock('../repositories/kysely', () => ({
  newKysely2: { startTransaction: () => ({ execute: start }) }
}));

const trx = {
  isRolledBack: false,
  commit: () => ({ execute: commit }),
  rollback: () => ({ execute: rollback })
};

describe('executeWithLazyTransaction', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    start.mockResolvedValue(trx);
  });

  test("n'ouvre pas de transaction si getTrx n'est pas appelé", async () => {
    const result = { status: HttpStatus.OK, response: 'ok' };

    await expect(executeWithLazyTransaction(async () => result)).resolves.toBe(
      result
    );

    expect(start).not.toHaveBeenCalled();
    expect(commit).not.toHaveBeenCalled();
    expect(rollback).not.toHaveBeenCalled();
  });

  test('ouvre une seule transaction pour plusieurs appels et la valide', async () => {
    await executeWithLazyTransaction(async (getTrx) => {
      const [first, second] = await Promise.all([getTrx(), getTrx()]);
      expect(first).toBe(second);
      expect(commit).not.toHaveBeenCalled();
      return { status: HttpStatus.CREATED };
    });

    expect(start).toHaveBeenCalledOnce();
    expect(commit).toHaveBeenCalledOnce();
    expect(rollback).not.toHaveBeenCalled();
  });

  test.each([HttpStatus.BAD_REQUEST, HttpStatus.INTERNAL_SERVER_ERROR])(
    'annule la transaction si le statut est %i',
    async (status) => {
      await expect(
        executeWithLazyTransaction(async (getTrx) => {
          await getTrx();
          return { status };
        })
      ).resolves.toEqual({ status });

      expect(rollback).toHaveBeenCalledOnce();
      expect(commit).not.toHaveBeenCalled();
    }
  );

  test("annule la transaction et relance l'exception du handler", async () => {
    const error = new Error('handler');

    await expect(
      executeWithLazyTransaction(async (getTrx) => {
        await getTrx();
        throw error;
      })
    ).rejects.toBe(error);

    expect(rollback).toHaveBeenCalledOnce();
    expect(commit).not.toHaveBeenCalled();
  });

  test("un échec du rollback ne masque pas l'exception d'origine", async () => {
    const error = new Error('handler');
    const rollbackError = new Error('rollback');
    rollback.mockRejectedValue(rollbackError);
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    await expect(
      executeWithLazyTransaction(async (getTrx) => {
        await getTrx();
        throw error;
      })
    ).rejects.toBe(error);

    expect(consoleError).toHaveBeenCalledWith(rollbackError);
  });

  test('un échec du commit est relancé après un rollback', async () => {
    const error = new Error('commit');
    commit.mockRejectedValue(error);

    await expect(
      executeWithLazyTransaction(async (getTrx) => {
        await getTrx();
        return { status: HttpStatus.OK };
      })
    ).rejects.toBe(error);

    expect(rollback).toHaveBeenCalledOnce();
  });
});
