export type DeliveryOffer = {
  subtotalCents: number;
  deliveryFeeCents: number;
  remainingCents: number;
  totalCents: number;
};

export function deliveryOffer(subtotalCents: number): DeliveryOffer {
  const deliveryFeeCents = subtotalCents >= 50000 ? 0 : 4900;
  return {
    subtotalCents,
    deliveryFeeCents,
    remainingCents: Math.max(0, 50000 - subtotalCents),
    totalCents: subtotalCents + deliveryFeeCents,
  };
}
