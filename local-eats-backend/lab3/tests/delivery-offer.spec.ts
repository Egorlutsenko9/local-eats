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

  test.each([0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'TC-04..06: rejects invalid subtotal %s', (subtotal) => {
      expect(() => deliveryOffer(subtotal)).toThrow(RangeError);
    },
  );

  test('accepts one kopeck as a nonempty basket', () => {
    expect(deliveryOffer(1).totalCents).toBe(4901);
  });

  test('accepts the maximum safe integer without precision loss', () => {
    expect(deliveryOffer(Number.MAX_SAFE_INTEGER).totalCents).toBe(Number.MAX_SAFE_INTEGER);
  });
});
