import { Controller, Get } from "@nestjs/common";
import {
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from "@nestjs/swagger";
import { GetPublicRestaurantsUseCase } from "../../application/use-cases/get-public-restaurants.use-case";
import type { PublicRestaurantView } from "../../application/ports/public-restaurant-query.port";
class PublicRestaurantResponseDto implements PublicRestaurantView {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() cuisine!: string;
  @ApiProperty() ratingAvg!: number;
  @ApiProperty() minOrderAmount!: number;
  @ApiProperty({ enum: ["$", "$$", "$$$"] }) priceTier!: "$" | "$$" | "$$$";
  @ApiProperty() deliveryTime!: string;
  @ApiPropertyOptional({ nullable: true }) coverUrl!: string | null;
  @ApiProperty({ type: [String] }) tags!: string[];
  @ApiProperty() deliveryFee!: number;
  @ApiProperty() serviceFee!: number;
  @ApiProperty() workingHours!: string;
}
@ApiTags("Public Restaurants")
@Controller("public/restaurants")
export class PublicRestaurantsController {
  constructor(private readonly query: GetPublicRestaurantsUseCase) {}
  @Get()
  @ApiOperation({
    summary:
      "List active verified restaurants with actual cuisine, rating and minimum order",
  })
  @ApiOkResponse({ type: [PublicRestaurantResponseDto] })
  list(): Promise<PublicRestaurantResponseDto[]> {
    return this.query.execute();
  }
}
