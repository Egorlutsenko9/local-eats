import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../iam/presentation/guards/jwt-auth.guard";
import { CurrentUser } from "../../iam/presentation/decorators/current-user.decorator";
import type { AuthUser } from "../../iam/presentation/types/auth-user.type";
import { ComplaintService } from "../application/complaint.service";
import {
  ComplaintActionDto,
  ComplaintResponseDto,
  RegisterComplaintDto,
} from "./complaint.dto";
@ApiTags("Complaints")
@ApiBearerAuth("access-token")
@ApiForbiddenResponse({
  description:
    "Owner, actual restaurant staff, or administrator access required",
})
@UseGuards(JwtAuthGuard)
@Controller("complaints")
export class ComplaintsController {
  constructor(private readonly complaints: ComplaintService) {}
  @Get()
  @ApiOperation({ summary: "List complaints accessible to the current user" })
  @ApiOkResponse({ type: [ComplaintResponseDto] })
  list(@CurrentUser() user: AuthUser): Promise<ComplaintResponseDto[]> {
    return this.complaints.list(user);
  }
  @Get(":id")
  @ApiOperation({ summary: "Get a complaint" })
  @ApiOkResponse({ type: ComplaintResponseDto })
  @ApiNotFoundResponse()
  get(
    @CurrentUser() user: AuthUser,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<ComplaintResponseDto> {
    return this.complaints.get(user, id);
  }
  @Post()
  @ApiOperation({ summary: "Register an order complaint idempotently" })
  @ApiCreatedResponse({ type: ComplaintResponseDto })
  @ApiConflictResponse()
  register(
    @CurrentUser() user: AuthUser,
    @Body() dto: RegisterComplaintDto,
  ): Promise<ComplaintResponseDto> {
    return this.complaints.register(user, dto);
  }
  @Patch(":id")
  @ApiOperation({
    summary:
      "Apply a versioned complaint action; restaurant responses return to review",
  })
  @ApiOkResponse({ type: ComplaintResponseDto })
  @ApiConflictResponse()
  act(
    @CurrentUser() user: AuthUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ComplaintActionDto,
  ): Promise<ComplaintResponseDto> {
    return this.complaints.act(user, id, dto);
  }
}
