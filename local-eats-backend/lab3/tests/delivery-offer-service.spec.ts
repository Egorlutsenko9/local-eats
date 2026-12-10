import { DeliveryOfferService } from '../../src/modules/orders/application/services/delivery-offer.service';
import { command } from '../fixtures/builders';

describe('delivery offer service mock and stub', () => {
  let repository: { save: jest.Mock };
  let notifier: { send: jest.Mock };
  let service: DeliveryOfferService;

  beforeEach(() => {
    repository = { save: jest.fn().mockResolvedValue(undefined) };
    notifier = { send: jest.fn().mockResolvedValue(undefined) };
    service = new DeliveryOfferService(repository, notifier);
  });

  test('TC-14: eligible preview sends exactly one notification', async () => {
    await service.preview(command());
    expect(notifier.send).toHaveBeenCalledTimes(1);
  });

  test('TC-15: notification contains the intended customer and message', async () => {
    await service.preview(command());
    expect(notifier.send).toHaveBeenCalledWith('customer-1', 'Безкоштовна доставка від 500 грн доступна');
  });

  test('TC-16: below threshold does not notify', async () => {
    const result = await service.preview(command({ subtotalCents: 49999 }));
    expect(result.remainingCents).toBe(1);
    expect(notifier.send).not.toHaveBeenCalled();
  });

  test('TC-17: repository error stub propagates without notification', async () => {
    const stub = { save: async () => { throw new Error('storage offline'); } };
    service = new DeliveryOfferService(stub, notifier);
    await expect(service.preview(command())).rejects.toThrow('storage offline');
    expect(notifier.send).not.toHaveBeenCalled();
  });

  test('saves the exact quote before notifying', async () => {
    const result = await service.preview(command());
    expect(repository.save).toHaveBeenCalledWith(result);
    expect(repository.save.mock.invocationCallOrder[0]).toBeLessThan(notifier.send.mock.invocationCallOrder[0]);
  });

  test('invalid money does not write or notify', async () => {
    await expect(service.preview(command({ subtotalCents: 0 }))).rejects.toThrow(RangeError);
    expect(repository.save).not.toHaveBeenCalled();
    expect(notifier.send).not.toHaveBeenCalled();
  });

  test.each([{ id: '' }, { customerId: ' ' }, { createdAt: 'not-a-date' }, { createdAt: '2026-12-05' }])(
    'rejects invalid metadata %j before side effects', async (overrides) => {
      await expect(service.preview(command(overrides))).rejects.toThrow(RangeError);
      expect(repository.save).not.toHaveBeenCalled();
    },
  );

  test('notification failure propagates after a successful save', async () => {
    notifier.send.mockRejectedValue(new Error('notifier offline'));
    await expect(service.preview(command())).rejects.toThrow('notifier offline');
    expect(repository.save).toHaveBeenCalledTimes(1);
  });
});
