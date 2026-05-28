import { Controller, Get, UseGuards } from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiForbiddenResponse,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
    ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../iam/presentation/guards/jwt-auth.guard';
import { RolesGuard } from '../../../iam/presentation/guards/roles.guard';
import { Roles } from '../../../iam/presentation/decorators/roles.decorator';
import { UserRole } from '../../../iam/domain/enums/user-role.enum';
import { GetAvailableCouriersUseCase } from '../../application/use-cases/get-available-couriers/get-available-couriers.use-case';
import { AvailableCourierResponseDto } from './dto/available-courier.response.dto';

@Controller('couriers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.RESTAURANT_MANAGER, UserRole.ADMIN)
@ApiTags('Couriers')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
@ApiForbiddenResponse({ description: 'Requires RESTAURANT_MANAGER or ADMIN role' })
export class CouriersAvailableController {
    constructor(private readonly getAvailableCouriersUseCase: GetAvailableCouriersUseCase) {}

    @Get('available')
    @ApiOperation({ summary: 'Get currently available couriers for delivery assignment' })
    @ApiOkResponse({ type: [AvailableCourierResponseDto] })
    async getAvailable(): Promise<AvailableCourierResponseDto[]> {
        return this.getAvailableCouriersUseCase.execute();
    }
}

