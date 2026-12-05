import { deliveryOffer } from '../../src/modules/orders/domain/policies/delivery-offer';

describe('LAB3-DELIVERY delivery offer', () => {
  test.each([
    [49999, 4900, 1],
    [50000, 0, 0],
    [50001, 0, 0],
  ])('TC-01..03: subtotal %i has fee %i and remaining %i', (subtotal, fee, remaining) => {
    // Arrange: integer kopecks; Act: quote; Assert: public result.
    const result = deliveryOffer(subtotal);
    expect(result.deliveryFeeCents).toBe(fee);
    expect(result.remainingCents).toBe(remaining);
    expect(result.totalCents).toBe(subtotal + fee);
  });
});
