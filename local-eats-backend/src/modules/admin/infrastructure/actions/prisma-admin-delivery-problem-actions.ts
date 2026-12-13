import { Injectable } from "@nestjs/common";
import type { AdminDeliveryProblemActionsPort } from "../../application/ports/admin-delivery-problem-actions.port";
import { ResolveDeliveryProblemUseCase } from "../../../deliveries/application/use-cases/resolve-delivery-problem/resolve-delivery-problem.use-case";
@Injectable()
export class PrismaAdminDeliveryProblemActions implements AdminDeliveryProblemActionsPort {
  constructor(private readonly resolveProblem: ResolveDeliveryProblemUseCase) {}
  async resolve(
    problemId: string,
    _resolvedAt: Date,
    actorUserId: string,
  ): Promise<void> {
    await this.resolveProblem.execute({
      problemReportId: problemId,
      adminUserId: actorUserId,
    });
  }
}
