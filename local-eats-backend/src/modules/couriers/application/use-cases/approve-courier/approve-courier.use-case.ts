import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from "../../../../../shared/application/unit-of-work.port";
import { Inject, Injectable } from "@nestjs/common";
import { UUID } from "../../../../../shared/domain/value-objects/uuid.vo";
import { CourierProfileNotFoundError } from "../../../domain/errors/courier-profile-not-found.error";
import { CourierApprovedEvent } from "../../../domain/events/courier-approved.event";
import {
  COURIER_PROFILE_REPOSITORY,
  type CourierProfileRepository,
} from "../../ports/courier-profile.repository.port";
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from "../../../../../shared/domain/events/domain-event-publisher.port";
import type { ApproveCourierCommand } from "./approve-courier.command";

@Injectable()
export class ApproveCourierUseCase {
  constructor(
    @Inject(COURIER_PROFILE_REPOSITORY)
    private readonly courierProfileRepository: CourierProfileRepository,
    @Inject(DOMAIN_EVENT_PUBLISHER)
    private readonly eventPublisher: DomainEventPublisher,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
  ) {}

  async execute(command: ApproveCourierCommand): Promise<void> {
    return this.unitOfWork.run(async () => {
      const profileId = UUID.create(command.courierProfileId);
      const profile = await this.courierProfileRepository.findById(profileId);

      if (!profile) {
        throw new CourierProfileNotFoundError();
      }

      profile.approve(new Date());

      await this.courierProfileRepository.save(profile);
      await this.eventPublisher.publishAll([
        new CourierApprovedEvent(
          profile.id.value,
          profile.userId.value,
          command.actorUserId,
        ),
      ]);
    });
  }
}
