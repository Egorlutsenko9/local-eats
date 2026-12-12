import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomUUID } from "crypto";
import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from "../../../shared/application/unit-of-work.port";
import { CLOCK, type Clock } from "../../../shared/application/clock.port";
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from "../../../shared/domain/events/domain-event-publisher.port";
import { DomainEvent } from "../../../shared/domain/events/domain-event.base";
import {
  RESTAURANT_ACCESS_READER,
  type RestaurantAccessReader,
} from "../../restaurants/application/ports/restaurant-access-reader.port";
import {
  ORDER_COMMUNICATION_READER,
  type OrderCommunicationReader,
} from "../../communication/application/ports/order-communication-reader.port";
import {
  COMPLAINT_REPOSITORY,
  type ComplaintRepository,
} from "./complaint.repository.port";
import {
  transitionComplaint,
  type ComplaintAction,
  type ComplaintSnapshot,
} from "../domain/complaint";
export type ComplaintActor = { userId: string; role: string };
export class ComplaintChangedEvent extends DomainEvent {
  constructor(
    readonly complaintId: string,
    readonly status: string,
    readonly version: number,
  ) {
    super();
  }
}
@Injectable()
export class ComplaintService {
  constructor(
    @Inject(COMPLAINT_REPOSITORY)
    private readonly repository: ComplaintRepository,
    @Inject(RESTAURANT_ACCESS_READER)
    private readonly restaurants: RestaurantAccessReader,
    @Inject(ORDER_COMMUNICATION_READER)
    private readonly orders: OrderCommunicationReader,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(DOMAIN_EVENT_PUBLISHER)
    private readonly events: DomainEventPublisher,
  ) {}
  list(actor: ComplaintActor): Promise<ComplaintSnapshot[]> {
    return this.repository.list(actor.userId, actor.role === "ADMIN");
  }
  async get(actor: ComplaintActor, id: string): Promise<ComplaintSnapshot> {
    const complaint = await this.repository.find(id);
    if (!complaint) throw new NotFoundException("Complaint not found");
    if (
      actor.role !== "ADMIN" &&
      complaint.requesterUserId !== actor.userId &&
      !(await this.restaurants.canManageRestaurant(
        actor.userId,
        complaint.restaurantId,
      ))
    )
      throw new ForbiddenException();
    return complaint;
  }
  async register(
    actor: ComplaintActor,
    input: { orderId: string; description: string; registrationKey: string },
  ): Promise<ComplaintSnapshot> {
    return this.uow.run(async () => {
      const order = await this.orders.findOrderForConversation(input.orderId);
      if (!order || order.customerUserId !== actor.userId)
        throw new ForbiddenException(
          "Only the order owner can register a complaint",
        );
      const prior = await this.repository.findRegistration(
        actor.userId,
        input.registrationKey,
      );
      if (prior) {
        if (
          prior.orderId !== input.orderId ||
          prior.description !== input.description.trim()
        )
          throw new ConflictException("Registration key reused");
        return prior;
      }
      if (!input.description.trim())
        throw new BadRequestException("Description required");
      const now = this.clock.now();
      const complaint: ComplaintSnapshot = {
        id: randomUUID(),
        orderId: input.orderId,
        restaurantId: order.restaurantId,
        requesterUserId: actor.userId,
        registrationKey: input.registrationKey,
        description: input.description.trim(),
        status: "REGISTERED",
        version: 0,
        restaurantResponse: null,
        resolutionReason: null,
        resolvedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      await this.repository.create(complaint);
      await this.events.publishAll([
        new ComplaintChangedEvent(
          complaint.id,
          complaint.status,
          complaint.version,
        ),
      ]);
      return complaint;
    });
  }
  async act(
    actor: ComplaintActor,
    id: string,
    input: {
      action: ComplaintAction;
      expectedVersion: number;
      reason: string;
      commandKey: string;
    },
  ): Promise<ComplaintSnapshot> {
    return this.uow.run(async () => {
      const complaint = await this.get(actor, id);
      const staff = await this.restaurants.canManageRestaurant(
        actor.userId,
        complaint.restaurantId,
      );
      if (input.action === "RESPOND" ? !staff : actor.role !== "ADMIN")
        throw new ForbiddenException("Action is not allowed for this role");
      const fingerprint = createHash("sha256")
        .update(JSON.stringify({ actor: actor.userId, ...input }))
        .digest("hex");
      const prior = await this.repository.findCommand(id, input.commandKey);
      if (prior) {
        if (prior.fingerprint !== fingerprint)
          throw new ConflictException("Command key reused");
        return prior.result;
      }
      if (complaint.version !== input.expectedVersion)
        throw new ConflictException(
          "Complaint changed; reload before retrying",
        );
      let next: ComplaintSnapshot;
      try {
        next = transitionComplaint(
          complaint,
          input.action,
          input.reason,
          this.clock.now(),
        );
      } catch {
        throw new ConflictException(
          "Invalid complaint transition or missing reason",
        );
      }
      await this.repository.save(
        next,
        input.expectedVersion,
        actor.userId,
        input.reason.trim(),
        input.commandKey,
        fingerprint,
      );
      await this.events.publishAll([
        new ComplaintChangedEvent(next.id, next.status, next.version),
      ]);
      return next;
    });
  }
}
