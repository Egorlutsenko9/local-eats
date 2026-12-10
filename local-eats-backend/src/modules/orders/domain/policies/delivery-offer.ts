export type DeliveryOffer = {
  subtotalCents: number;
  deliveryFeeCents: number;
  remainingCents: number;
  totalCents: number;
};

export const FREE_DELIVERY_THRESHOLD_CENTS = 50000;
export const BASE_DELIVERY_FEE_CENTS = 4900;

function assertValidSubtotal(subtotalCents: number): void {
  if (!Number.isSafeInteger(subtotalCents) || subtotalCents <= 0) {
    throw new RangeError('Subtotal must be a positive safe integer in kopecks');
  }
}

export function deliveryOffer(subtotalCents: number): DeliveryOffer {
  assertValidSubtotal(subtotalCents);
  const deliveryFeeCents = subtotalCents >= FREE_DELIVERY_THRESHOLD_CENTS ? 0 : BASE_DELIVERY_FEE_CENTS;
  return {
    subtotalCents,
    deliveryFeeCents,
    remainingCents: Math.max(0, FREE_DELIVERY_THRESHOLD_CENTS - subtotalCents),
    totalCents: subtotalCents + deliveryFeeCents,
  };
}
