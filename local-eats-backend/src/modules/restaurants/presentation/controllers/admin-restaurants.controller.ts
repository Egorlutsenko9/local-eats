import {
    Body,
    Controller,
    Delete,
    HttpCode,
    HttpStatus,
    Param,
    ParseUUIDPipe,
    Post,
    UseGuards,
} from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiBody,
    ApiConflictResponse,
    ApiCreatedResponse,
    ApiForbiddenResponse,
    ApiNoContentResponse,
    ApiNotFoundResponse,
    ApiOperation,
    ApiParam,
    ApiTags,
    ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../iam/presentation/guards/jwt-auth.guard';
import { RolesGuard } from '../../../iam/presentation/guards/roles.guard';
import { Roles } from '../../../iam/presentation/decorators/roles.decorator';
import { UserRole } from '../../../iam/domain/enums/user-role.enum';
import { ApproveRestaurantUseCase } from '../../application/use-cases/approve-restaurant/approve-restaurant.use-case';
import { RejectRestaurantUseCase } from '../../application/use-cases/reject-restaurant/reject-restaurant.use-case';
import { BlockRestaurantUseCase } from '../../application/use-cases/block-restaurant/block-restaurant.use-case';
import { AssignRestaurantManagerByAdminUseCase } from '../../application/use-cases/assign-restaurant-manager-by-admin/assign-restaurant-manager-by-admin.use-case';
import { RemoveRestaurantManagerByAdminUseCase } from '../../application/use-cases/remove-restaurant-manager-by-admin/remove-restaurant-manager-by-admin.use-case';
import { RejectRestaurantRequestDto } from '../dto/reject-restaurant.request.dto';
import { AssignRestaurantManagerByAdminRequestDto } from '../dto/assign-restaurant-manager-by-admin.request.dto';

@Controller('admin/restaurants')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@ApiTags('Restaurants Admin')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
@ApiForbiddenResponse({ description: 'User does not have ADMIN role' })
export class AdminRestaurantsController {
    constructor(
        private readonly approveRestaurantUseCase: ApproveRestaurantUseCase,
        private readonly rejectRestaurantUseCase: RejectRestaurantUseCase,
        private readonly blockRestaurantUseCase: BlockRestaurantUseCase,
        private readonly assignRestaurantManagerByAdminUseCase: AssignRestaurantManagerByAdminUseCase,
        private readonly removeRestaurantManagerByAdminUseCase: RemoveRestaurantManagerByAdminUseCase,
    ) {}

    @Post(':id/approve')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Approve restaurant verification request' })
    @ApiParam({ name: 'id', description: 'Restaurant UUID' })
    @ApiNoContentResponse({ description: 'Restaurant approved' })
    @ApiNotFoundResponse({ description: 'Restaurant not found' })
    @ApiConflictResponse({ description: 'Restaurant is not in PENDING_VERIFICATION status' })
    async approve(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
        return this.approveRestaurantUseCase.execute({ restaurantId: id });
    }

    @Post(':id/reject')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Reject restaurant verification request' })
    @ApiParam({ name: 'id', description: 'Restaurant UUID' })
    @ApiBody({ type: RejectRestaurantRequestDto })
    @ApiNoContentResponse({ description: 'Restaurant rejected' })
    @ApiNotFoundResponse({ description: 'Restaurant not found' })
    @ApiConflictResponse({ description: 'Restaurant is not in PENDING_VERIFICATION status' })
    async reject(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: RejectRestaurantRequestDto,
    ): Promise<void> {
        return this.rejectRestaurantUseCase.execute({ restaurantId: id, reason: dto.reason });
    }

    @Post(':id/block')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Block restaurant' })
    @ApiParam({ name: 'id', description: 'Restaurant UUID' })
    @ApiNoContentResponse({ description: 'Restaurant blocked' })
    @ApiNotFoundResponse({ description: 'Restaurant not found' })
    async block(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
        return this.blockRestaurantUseCase.execute({ restaurantId: id });
    }

    @Post(':id/staff/manager')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Assign existing RESTAURANT_MANAGER account to a restaurant' })
    @ApiParam({ name: 'id', description: 'Restaurant UUID' })
    @ApiBody({ type: AssignRestaurantManagerByAdminRequestDto })
    @ApiCreatedResponse({ description: 'Manager assigned to restaurant' })
    @ApiNotFoundResponse({ description: 'Restaurant or target user not found' })
    @ApiConflictResponse({ description: 'User is already a staff member' })
    @ApiForbiddenResponse({ description: 'Target account must have RESTAURANT_MANAGER role' })
    async assignManager(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: AssignRestaurantManagerByAdminRequestDto,
    ): Promise<void> {
        return this.assignRestaurantManagerByAdminUseCase.execute({
            restaurantId: id,
            targetUserId: dto.userId,
        });
    }

    @Delete(':id/staff/manager/:userId')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Remove manager assignment from a restaurant by target user id' })
    @ApiParam({ name: 'id', description: 'Restaurant UUID' })
    @ApiParam({ name: 'userId', description: 'Target IAM user UUID' })
    @ApiNoContentResponse({ description: 'Manager removed from restaurant staff' })
    @ApiNotFoundResponse({ description: 'Restaurant or manager assignment not found' })
    @ApiConflictResponse({ description: 'Cannot remove restaurant owner' })
    async removeManager(
        @Param('id', ParseUUIDPipe) id: string,
        @Param('userId', ParseUUIDPipe) userId: string,
    ): Promise<void> {
        return this.removeRestaurantManagerByAdminUseCase.execute({
            restaurantId: id,
            targetUserId: userId,
        });
    }
}
