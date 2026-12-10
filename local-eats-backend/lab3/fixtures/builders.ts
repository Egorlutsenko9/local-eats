import type { PreviewDeliveryOfferCommand, DeliveryOfferRecord } from '../../src/modules/orders/application/ports/delivery-offer.port';

export function command(overrides: Partial<PreviewDeliveryOfferCommand> = {}): PreviewDeliveryOfferCommand {
  return { id: 'quote-1', customerId: 'customer-1', subtotalCents: 50000, createdAt: '2026-12-05T10:00:00.000Z', ...overrides };
}

export function record(overrides: Partial<DeliveryOfferRecord> = {}): DeliveryOfferRecord {
  return { ...command(), deliveryFeeCents: 0, remainingCents: 0, totalCents: 50000, ...overrides };
}
