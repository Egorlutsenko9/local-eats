import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from "../../../../../shared/application/unit-of-work.port";
import { Inject, Injectable } from "@nestjs/common";
import { UUID } from "../../../../../shared/domain/value-objects/uuid.vo";
import { RestaurantNotFoundError } from "../../../domain/errors/restaurant-not-found.error";
import { RestaurantStaffNotFoundError } from "../../../domain/errors/restaurant-staff-not-found.error";
import { RestaurantOwnerCannotBeRemovedError } from "../../../domain/errors/restaurant-owner-cannot-be-removed.error";
import { RestaurantStaffRemovedEvent } from "../../../domain/events/restaurant-staff-removed.event";
import {
  RESTAURANT_REPOSITORY,
  type RestaurantRepository,
} from "../../ports/restaurant.repository.port";
import {
  RESTAURANT_STAFF_REPOSITORY,
  type RestaurantStaffRepository,
} from "../../ports/restaurant-staff.repository.port";
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from "../../../../../shared/domain/events/domain-event-publisher.port";
import type { RemoveRestaurantManagerByAdminCommand } from "./remove-restaurant-manager-by-admin.command";

@Injectable()
export class RemoveRestaurantManagerByAdminUseCase {
  constructor(
    @Inject(RESTAURANT_REPOSITORY)
    private readonly restaurantRepository: RestaurantRepository,
    @Inject(RESTAURANT_STAFF_REPOSITORY)
    private readonly staffRepository: RestaurantStaffRepository,
    @Inject(DOMAIN_EVENT_PUBLISHER)
    private readonly eventPublisher: DomainEventPublisher,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
  ) {}

  async execute(command: RemoveRestaurantManagerByAdminCommand): Promise<void> {
    return this.unitOfWork.run(async () => {
      const restaurantId = UUID.create(command.restaurantId);
      const targetUserId = UUID.create(command.targetUserId);

      const restaurant = await this.restaurantRepository.findById(restaurantId);
      if (!restaurant) {
        throw new RestaurantNotFoundError();
      }

      const staffByRestaurant =
        await this.staffRepository.findManyByRestaurantId(restaurantId);
      const targetStaff = staffByRestaurant.find(
        (staff) => staff.userId.value === targetUserId.value,
      );
      if (!targetStaff) {
        throw new RestaurantStaffNotFoundError();
      }

      if (targetStaff.isOwner()) {
        throw new RestaurantOwnerCannotBeRemovedError();
      }

      await this.staffRepository.delete(targetStaff.id);
      await this.eventPublisher.publishAll([
        new RestaurantStaffRemovedEvent(
          restaurant.id.value,
          targetStaff.userId.value,
        ),
      ]);
    });
  }
}
