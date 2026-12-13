import {
  isActiveDelivery,
  redactDeliveryContacts,
} from "../../../application/services/delivery-contact-projection";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import type { OrderDeliveryView } from "../../../../orders/application/ports/order-delivery-reader.port";
import type { OrderStatus } from "../../../../orders/domain/enums/order-status.enum";

export class DeliveryResponseDto {
  @ApiProperty() version!: number;
  @ApiProperty() restaurantName!: string;
  @ApiPropertyOptional({ nullable: true }) recipientName?: string | null;
  @ApiPropertyOptional({ nullable: true }) recipientPhone?: string | null;
  @ApiProperty() paymentMethod!: string;
  @ApiProperty() paymentStatus!: string;
  @ApiProperty() subtotalPrice!: number;
  @ApiProperty() totalPrice!: number;
  @ApiProperty() deliveryFee!: number;
  @ApiProperty() serviceFee!: number;
  @ApiProperty() orderId!: string;
  @ApiProperty() publicCode!: string;
  @ApiProperty() customerId!: string;
  @ApiProperty() restaurantId!: string;
  @ApiPropertyOptional({ nullable: true }) courierId!: string | null;
  @ApiProperty() status!: OrderStatus;
  @ApiPropertyOptional() deliveryAddressText?: string;
  @ApiPropertyOptional() contactsRedacted?: boolean;
  @ApiPropertyOptional({
    nullable: true,
    example: { latitude: 50.4501, longitude: 30.5234 },
  })
  courierLocation!: { latitude: number; longitude: number } | null;
  @ApiPropertyOptional({ nullable: true }) pickedUpAt!: Date | null;
  @ApiPropertyOptional({ nullable: true }) deliveredAt!: Date | null;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() updatedAt!: Date;

  static fromCourierView(view: OrderDeliveryView): DeliveryResponseDto {
    return DeliveryResponseDto.fromView(
      isActiveDelivery(view.status) && view.courierId
        ? view
        : redactDeliveryContacts(view),
    );
  }
  static fromView(view: OrderDeliveryView): DeliveryResponseDto {
    const dto = new DeliveryResponseDto();
    dto.version = view.version ?? 0;
    dto.restaurantName = view.restaurantName ?? "";
    dto.recipientName = view.recipientName;
    dto.recipientPhone = view.recipientPhone;
    dto.paymentMethod = view.paymentMethod ?? "CASH_ON_DELIVERY";
    dto.paymentStatus = view.paymentStatus ?? "PENDING";
    dto.subtotalPrice = view.subtotalPrice ?? 0;
    dto.totalPrice = view.totalPrice ?? 0;
    dto.deliveryFee = view.deliveryFee ?? 0;
    dto.serviceFee = view.serviceFee ?? 0;
    dto.orderId = view.orderId;
    dto.publicCode = view.publicCode;
    dto.customerId = view.customerId;
    dto.restaurantId = view.restaurantId;
    dto.courierId = view.courierId;
    dto.status = view.status;
    dto.deliveryAddressText = view.deliveryAddressText;
    dto.contactsRedacted = view.contactsRedacted;
    dto.courierLocation = view.courierLocation;
    dto.pickedUpAt = view.pickedUpAt;
    dto.deliveredAt = view.deliveredAt;
    dto.createdAt = view.createdAt;
    dto.updatedAt = view.updatedAt;
    return dto;
  }
}
