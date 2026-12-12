import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from "../../../../../shared/application/unit-of-work.port";
import { Inject, Injectable } from "@nestjs/common";
import { UUID } from "../../../../../shared/domain/value-objects/uuid.vo";
import { CustomerProfileNotFoundError } from "../../../domain/errors/customer-profile-not-found.error";
import { CustomerAddressNotFoundError } from "../../../domain/errors/customer-address-not-found.error";
import { CustomerAddressDoesNotBelongToCustomerError } from "../../../domain/errors/customer-address-does-not-belong-to-customer.error";
import { CustomerAddressUpdatedEvent } from "../../../domain/events/customer-address-updated.event";
import {
  CUSTOMER_PROFILE_REPOSITORY,
  type CustomerProfileRepository,
} from "../../ports/customer-profile.repository.port";
import {
  CUSTOMER_ADDRESS_REPOSITORY,
  type CustomerAddressRepository,
} from "../../ports/customer-address.repository.port";
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from "../../../../../shared/domain/events/domain-event-publisher.port";
import type { UpdateCustomerAddressCommand } from "./update-customer-address.command";

@Injectable()
export class UpdateCustomerAddressUseCase {
  constructor(
    @Inject(CUSTOMER_PROFILE_REPOSITORY)
    private readonly profileRepository: CustomerProfileRepository,
    @Inject(CUSTOMER_ADDRESS_REPOSITORY)
    private readonly addressRepository: CustomerAddressRepository,
    @Inject(DOMAIN_EVENT_PUBLISHER)
    private readonly eventPublisher: DomainEventPublisher,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
  ) {}

  async execute(command: UpdateCustomerAddressCommand): Promise<void> {
    return this.unitOfWork.run(async () => {
      const userId = UUID.create(command.userId);
      const profile = await this.profileRepository.findByUserId(userId);

      if (!profile) {
        throw new CustomerProfileNotFoundError();
      }

      const addressId = UUID.create(command.addressId);
      const address = await this.addressRepository.findById(addressId);

      if (!address) {
        throw new CustomerAddressNotFoundError();
      }

      if (!address.isOwnedBy(profile.id)) {
        throw new CustomerAddressDoesNotBelongToCustomerError();
      }

      address.update({
        label: command.label,
        city: command.city,
        street: command.street,
        building: command.building,
        apartment: command.apartment,
        entrance: command.entrance,
        floor: command.floor,
        comment: command.comment,
      });

      await this.addressRepository.save(address);

      await this.eventPublisher.publishAll([
        new CustomerAddressUpdatedEvent(address.id.value, profile.id.value),
      ]);
    });
  }
}
