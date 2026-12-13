import {
  ORDER_DELIVERY_WRITER,
  type OrderDeliveryWriter,
} from "../../../../orders/application/ports/order-delivery-writer.port";
import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from "../../../../../shared/application/unit-of-work.port";
import { Inject, Injectable } from "@nestjs/common";
import { UUID } from "../../../../../shared/domain/value-objects/uuid.vo";
import { DeliveryProblemReportNotFoundError } from "../../../domain/errors/delivery-problem-report-not-found.error";
import { DeliveryProblemResolvedEvent } from "../../../domain/events/delivery-problem-resolved.event";
import {
  DELIVERY_PROBLEM_REPORT_REPOSITORY,
  type DeliveryProblemReportRepository,
} from "../../ports/delivery-problem-report.repository.port";
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from "../../../../../shared/domain/events/domain-event-publisher.port";
import type { ResolveDeliveryProblemCommand } from "./resolve-delivery-problem.command";
import type { DeliveryProblemReport } from "../../../domain/entities/delivery-problem-report.entity";

@Injectable()
export class ResolveDeliveryProblemUseCase {
  constructor(
    @Inject(DELIVERY_PROBLEM_REPORT_REPOSITORY)
    private readonly reportRepository: DeliveryProblemReportRepository,
    @Inject(DOMAIN_EVENT_PUBLISHER)
    private readonly eventPublisher: DomainEventPublisher,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(ORDER_DELIVERY_WRITER)
    private readonly orderWriter: OrderDeliveryWriter,
  ) {}

  async execute(
    command: ResolveDeliveryProblemCommand,
  ): Promise<DeliveryProblemReport> {
    return this.unitOfWork.run(async () => {
      let report = await this.reportRepository.findById(
        UUID.create(command.problemReportId),
      );
      if (!report) throw new DeliveryProblemReportNotFoundError();

      await this.reportRepository.lockOrder(report.orderId.value);
      report = await this.reportRepository.findById(
        UUID.create(command.problemReportId),
      );
      if (!report) throw new DeliveryProblemReportNotFoundError();
      report.resolve(new Date());
      await this.reportRepository.save(report);
      if (
        (await this.reportRepository.countOpenByOrderId(
          report.orderId.value,
        )) === 0
      )
        await this.orderWriter.resumeAfterProblem(
          report.orderId.value,
          command.adminUserId,
        );

      await this.eventPublisher.publishAll([
        new DeliveryProblemResolvedEvent(
          report.id.value,
          report.orderId.value,
          command.adminUserId,
        ),
      ]);

      return report;
    });
  }
}
