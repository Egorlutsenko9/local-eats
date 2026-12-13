import {
  Inject,
  Injectable,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import {
  ADMIN_DELIVERY_REASSIGNMENT,
  type AdminDeliveryReassignment,
} from "../../../orders/application/ports/admin-delivery-reassignment.port";
import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from "../../../../shared/application/unit-of-work.port";
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from "../../../../shared/domain/events/domain-event-publisher.port";
import { DeliveryAssignedEvent } from "../../domain/events/delivery-assigned.event";
@Injectable()
export class ReassignCourierUseCase {
  constructor(
    @Inject(ADMIN_DELIVERY_REASSIGNMENT)
    private readonly deliveries: AdminDeliveryReassignment,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
    @Inject(DOMAIN_EVENT_PUBLISHER)
    private readonly events: DomainEventPublisher,
  ) {}
  listAssigned() {
    return this.deliveries.listAssigned();
  }
  execute(
    input: Parameters<AdminDeliveryReassignment["reassign"]>[0] & {
      actorRole: string;
    },
  ) {
    if (input.actorRole !== "ADMIN")
      throw new ForbiddenException("Requires ADMIN role");
    if (
      !Number.isSafeInteger(input.expectedVersion) ||
      input.expectedVersion < 0 ||
      !input.reason.trim() ||
      input.reason.trim().length > 1000
    )
      throw new BadRequestException("Expected version and reason required");
    return this.uow.run(async () => {
      const result = await this.deliveries.reassign({
        ...input,
        reason: input.reason.trim(),
      });
      await this.events.publishAll([
        new DeliveryAssignedEvent(
          input.orderId,
          input.courierProfileId,
          input.actorUserId,
        ),
      ]);
      return result;
    });
  }
}
