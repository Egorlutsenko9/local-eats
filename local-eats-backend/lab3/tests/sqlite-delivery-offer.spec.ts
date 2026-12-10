import { SqliteDeliveryOfferRepository } from '../fixtures/sqlite-delivery-offer.repository';
import { DeliveryOfferService } from '../../src/modules/orders/application/services/delivery-offer.service';
import { command, record } from '../fixtures/builders';

describe('SQLite :memory: quote history', () => {
  let repository: SqliteDeliveryOfferRepository;
  beforeEach(() => { repository = new SqliteDeliveryOfferRepository(); });
  afterEach(() => { repository.close(); });

  test('TC-18: inserts and reads the complete record', async () => {
    const expected = record();
    await repository.save(expected);
    expect(await repository.findById(expected.id)).toEqual(expected);
  });

  test('TC-19: updates an existing quote', async () => {
    await repository.save(record());
    const updated = record({ subtotalCents: 60000, totalCents: 60000 });
    await repository.save(updated);
    expect(await repository.findById(updated.id)).toEqual(updated);
  });

  test('TC-20: deletes a record', async () => {
    await repository.save(record());
    await repository.delete('quote-1');
    expect(await repository.findById('quote-1')).toBeNull();
  });

  test('TC-21: period boundaries are inclusive and sorted by UTC time then id', async () => {
    await repository.save(record({ id: 'z', createdAt: '2026-12-06T10:00:00.000Z' }));
    await repository.save(record({ id: 'b' }));
    await repository.save(record({ id: 'a' }));
    await repository.save(record({ id: 'out', createdAt: '2026-12-04T10:00:00.000Z' }));
    const result = await repository.findByPeriod('2026-12-05T10:00:00.000Z', '2026-12-06T10:00:00.000Z');
    expect(result.map(x => x.id)).toEqual(['a', 'b', 'z']);
  });

  test('each test starts with an empty database', async () => {
    expect(await repository.findById('quote-1')).toBeNull();
  });

  test('TC-22: business service -> repository -> real SQLite', async () => {
    const notifier = { send: jest.fn().mockResolvedValue(undefined) };
    const result = await new DeliveryOfferService(repository, notifier).preview(command());
    expect(await repository.findById(result.id)).toEqual(result);
    expect(result.deliveryFeeCents).toBe(0);
    expect(notifier.send).toHaveBeenCalledTimes(1);
  });

  test('closing twice is safe during cleanup', () => {
    repository.close();
    expect(() => repository.close()).not.toThrow();
  });

  test('values containing SQL punctuation are stored literally', async () => {
    const expected = record({ id: "quote'; DROP TABLE offers;--" });
    await repository.save(expected);
    expect(await repository.findById(expected.id)).toEqual(expected);
  });
});
