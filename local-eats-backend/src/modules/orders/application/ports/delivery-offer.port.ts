import type { DeliveryOffer } from '../../domain/policies/delivery-offer';

export type DeliveryOfferRecord = DeliveryOffer & {
  id: string;
  customerId: string;
  createdAt: string;
};

export interface DeliveryOfferRepository {
  save(record: DeliveryOfferRecord): Promise<void>;
}

export interface DeliveryOfferNotifier {
  send(customerId: string, message: string): Promise<void>;
}

export type PreviewDeliveryOfferCommand = {
  id: string;
  customerId: string;
  subtotalCents: number;
  createdAt: string;
};
