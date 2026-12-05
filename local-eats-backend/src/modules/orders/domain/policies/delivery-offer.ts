export type DeliveryOffer = {
  subtotalCents: number;
  deliveryFeeCents: number;
  remainingCents: number;
  totalCents: number;
};

// A compiling placeholder lets RED report missing behavior, not an import error.
export function deliveryOffer(subtotalCents: number): DeliveryOffer {
  throw new Error('LAB3-DELIVERY is not implemented');
}
