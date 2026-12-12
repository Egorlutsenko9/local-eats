import { Body, Get } from "@nestjs/common";
import {
  IsUUID,
  IsInt,
  Min,
  IsString,
  MinLength,
  MaxLength,
} from "class-validator";
import { Transform } from "class-transformer";
import { ReassignCourierUseCase } from "../../application/use-cases/reassign-courier.use-case";
import { DeliveryResponseDto } from "./dto/delivery.response.dto";
class ReassignCourierDto {
  @IsUUID() courierProfileId!: string;
  @IsInt() @Min(0) expectedVersion!: number;
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  reason!: string;
}
import {
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../../iam/presentation/guards/jwt-auth.guard";
import { RolesGuard } from "../../../iam/presentation/guards/roles.guard";
import { Roles } from "../../../iam/presentation/decorators/roles.decorator";
import { CurrentUser } from "../../../iam/presentation/decorators/current-user.decorator";
import { UserRole } from "../../../iam/domain/enums/user-role.enum";
import type { AuthUser } from "../../../iam/presentation/types/auth-user.type";
import { ResolveDeliveryProblemUseCase } from "../../application/use-cases/resolve-delivery-problem/resolve-delivery-problem.use-case";
import { ResolveDeliveryProblemCommand } from "../../application/use-cases/resolve-delivery-problem/resolve-delivery-problem.command";
import { DeliveryProblemReportResponseDto } from "./dto/delivery-problem-report.response.dto";

@ApiTags("Admin — Deliveries")
@ApiBearerAuth("access-token")
@ApiUnauthorizedResponse()
@ApiForbiddenResponse({ description: "Requires ADMIN role" })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller("admin/deliveries")
export class AdminDeliveriesController {
  constructor(
    private readonly resolveProblemUseCase: ResolveDeliveryProblemUseCase,
    private readonly reassignCourier: ReassignCourierUseCase,
  ) {}
  @Get("assigned-orders")
  async assignedOrders() {
    return (await this.reassignCourier.listAssigned()).map(
      DeliveryResponseDto.fromView,
    );
  }
  @Patch("orders/:orderId/reassign")
  async reassign(
    @CurrentUser() user: AuthUser,
    @Param("orderId", ParseUUIDPipe) orderId: string,
    @Body() dto: ReassignCourierDto,
  ) {
    return DeliveryResponseDto.fromView(
      await this.reassignCourier.execute({
        ...dto,
        orderId,
        actorUserId: user.userId,
        actorRole: user.role,
      }),
    );
  }

  @Patch("problems/:problemReportId/resolve")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Resolve a delivery problem report" })
  @ApiParam({ name: "problemReportId", description: "Problem report UUID" })
  @ApiOkResponse({ type: DeliveryProblemReportResponseDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: "Problem already resolved" })
  async resolveProblem(
    @CurrentUser() user: AuthUser,
    @Param("problemReportId", ParseUUIDPipe) problemReportId: string,
  ): Promise<DeliveryProblemReportResponseDto> {
    const report = await this.resolveProblemUseCase.execute(
      ResolveDeliveryProblemCommand.create({
        adminUserId: user.userId,
        problemReportId,
      }),
    );
    return DeliveryProblemReportResponseDto.from(report);
  }
}
