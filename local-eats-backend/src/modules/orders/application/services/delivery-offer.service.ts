import type {
  DeliveryOfferNotifier, DeliveryOfferRecord, DeliveryOfferRepository,
  PreviewDeliveryOfferCommand,
} from '../ports/delivery-offer.port';
import { deliveryOffer } from '../../domain/policies/delivery-offer';

export class DeliveryOfferService {
  constructor(
    private readonly repository: DeliveryOfferRepository,
    private readonly notifier: DeliveryOfferNotifier,
  ) {}

  async preview(command: PreviewDeliveryOfferCommand): Promise<DeliveryOfferRecord> {
    if (!command.id.trim() || !command.customerId.trim()) {
      throw new RangeError('Quote and customer identifiers must not be empty');
    }
    const timestamp = Date.parse(command.createdAt);
    if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString() !== command.createdAt) {
      throw new RangeError('createdAt must be a canonical UTC ISO timestamp');
    }
    const record: DeliveryOfferRecord = { ...command, ...deliveryOffer(command.subtotalCents) };
    await this.repository.save(record);
    if (record.deliveryFeeCents === 0) {
      await this.notifier.send(record.customerId, 'Безкоштовна доставка від 500 грн доступна');
    }
    return record;
  }
}
