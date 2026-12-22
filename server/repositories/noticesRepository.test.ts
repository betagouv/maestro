import { describe, expect, test } from 'vitest';
import { newKysely2 } from './kysely';
import { noticesRepository } from './noticesRepository';

describe('notices', () => {
  test('find and update', async () => {
    await newKysely2.transaction().execute(async (trx) => {
      let noticeRoot = await noticesRepository.findByType('root', trx);

      expect(noticeRoot).toEqual({
        type: 'root',
        title: null,
        description: null
      });

      await noticesRepository.update(
        {
          type: 'root',
          title: 'title',
          description: 'description'
        },
        trx
      );

      noticeRoot = await noticesRepository.findByType('root', trx);
      expect(noticeRoot).toEqual({
        type: 'root',
        title: 'title',
        description: 'description'
      });
    });
  });
});
