import { OnOrderStatusChangedHandler } from '../../src/modules/notifications/application/event-handlers/on-order-status-changed.handler';
import { OrderStatusChangedEvent } from '../../src/modules/orders/domain/events/order-status-changed.event';
import { OrderStatus } from '../../src/modules/orders/domain/enums/order-status.enum';
import type { OrderPaymentReader } from '../../src/modules/payments/application/ports/order-payment-reader.port';
import type { CreateNotificationUseCase } from '../../src/modules/notifications/application/use-cases/create-notification/create-notification.use-case';
import { Logger } from '@nestjs/common';

describe('LOC-29 status notification', () => {
  const event = () => new OrderStatusChangedEvent('order-1', '2481', 'customer-1', 'restaurant-1', OrderStatus.ACCEPTED_BY_RESTAURANT, OrderStatus.PREPARING, 'actor-1');

  test.each(Object.values(OrderStatus))('TC-25: unchanged status %s produces no notification', async status => {
    const reader = { getOrderPaymentInfo: jest.fn() };
    const notification = { execute: jest.fn() };
    const handler = new OnOrderStatusChangedHandler(reader as unknown as OrderPaymentReader, notification as unknown as CreateNotificationUseCase);
    await handler.handle(new OrderStatusChangedEvent('order-1', '2481', 'customer-1', 'restaurant-1', status, status, 'actor-1'));
    expect(notification.execute).not.toHaveBeenCalled();
    expect(reader.getOrderPaymentInfo).not.toHaveBeenCalled();
  });

  test('TC-12: changed status creates one notification with the correct payload', async () => {
    const reader = { getOrderPaymentInfo: jest.fn().mockResolvedValue({ customerUserId: 'user-1' }) };
    const notification = { execute: jest.fn().mockResolvedValue(undefined) };
    const handler = new OnOrderStatusChangedHandler(reader as unknown as OrderPaymentReader, notification as unknown as CreateNotificationUseCase);
    await handler.handle(event());
    expect(notification.execute).toHaveBeenCalledTimes(1);
    expect(notification.execute).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-1', data: expect.objectContaining({ newStatus: OrderStatus.PREPARING, publicCode: '2481' }) }));
  });

  test('TC-13: missing order stub does not create a notification', async () => {
    const reader = { getOrderPaymentInfo: async () => null };
    const notification = { execute: jest.fn() };
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      await new OnOrderStatusChangedHandler(reader as unknown as OrderPaymentReader, notification as unknown as CreateNotificationUseCase).handle(event());
      expect(notification.execute).not.toHaveBeenCalled();
    } finally { warn.mockRestore(); }
  });
});
