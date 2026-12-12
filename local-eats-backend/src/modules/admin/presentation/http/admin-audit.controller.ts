import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../../iam/presentation/guards/jwt-auth.guard";
import { RolesGuard } from "../../../iam/presentation/guards/roles.guard";
import { Roles } from "../../../iam/presentation/decorators/roles.decorator";
import { UserRole } from "../../../iam/domain/enums/user-role.enum";
import { GetAdminAuditEventsUseCase } from "../../application/use-cases/get-admin-audit-events/get-admin-audit-events.use-case";
import { AdminAuditQueryDto, AdminAuditPageDto } from "./dto/admin-audit.dto";
@Controller("admin/audit-events")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@ApiTags("Admin — Audit journal")
@ApiBearerAuth("access-token")
@ApiUnauthorizedResponse()
@ApiForbiddenResponse({ description: "Requires current ADMIN role" })
export class AdminAuditController {
  constructor(private readonly journal: GetAdminAuditEventsUseCase) {}
  @Get()
  @ApiOperation({
    summary:
      "Read committed business events; safe projection without raw payloads",
  })
  @ApiOkResponse({ type: AdminAuditPageDto })
  @ApiBadRequestResponse({ description: "Invalid filters, period or cursor" })
  read(@Query() query: AdminAuditQueryDto): Promise<AdminAuditPageDto> {
    return this.journal.execute(query);
  }
}
