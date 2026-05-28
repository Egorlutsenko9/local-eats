import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class AssignRestaurantManagerByAdminRequestDto {
    @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000', description: 'IAM user id to assign as manager' })
    @IsUUID()
    userId!: string;
}
