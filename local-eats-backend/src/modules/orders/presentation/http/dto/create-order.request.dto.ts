import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
  ArrayMinSize,
  IsNumber,
  IsInt,
  Max,
  Min,
  MaxLength,
  MinLength,
} from "class-validator";
import { Type } from "class-transformer";
import { PaymentMethod } from "../../../domain/enums/payment-method.enum";
import { CreateOrderItemRequestDto } from "./create-order-item.request.dto";

export class CreateOrderRequestDto {
  @ApiProperty({
    minimum: 0,
    maximum: 2147483647,
    description: "Catalog version explicitly confirmed with the displayed menu",
  })
  @IsInt()
  @Min(0)
  @Max(2147483647)
  catalogVersion!: number;

  @ApiProperty({
    description: "Total explicitly confirmed by the customer, in UAH",
    minimum: 0,
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  expectedTotal!: number;

  @ApiProperty({
    description:
      "Stable per-restaurant checkout group key; reuse after uncertain outcomes",
  })
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  checkoutKey!: string;

  @ApiProperty({ description: "Delivery recipient name" })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  recipientName!: string;

  @ApiProperty({ description: "Delivery recipient phone" })
  @IsString()
  @MinLength(10)
  @MaxLength(30)
  recipientPhone!: string;

  @ApiProperty({ description: "Restaurant UUID" })
  @IsUUID()
  restaurantId!: string;

  @ApiProperty({ description: "Customer delivery address UUID" })
  @IsUUID()
  customerAddressId!: string;

  @ApiProperty({ enum: PaymentMethod })
  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @ApiPropertyOptional({ description: "Optional comment for the restaurant" })
  @IsOptional()
  @IsString()
  customerComment?: string | null;

  @ApiProperty({ type: [CreateOrderItemRequestDto] })
  @ValidateNested({ each: true })
  @ArrayMinSize(1)
  @Type(() => CreateOrderItemRequestDto)
  items!: CreateOrderItemRequestDto[];
}
