import type { OrderStatus } from "../../domain/enums/order-status.enum";

export const ORDER_DELIVERY_READER = Symbol("ORDER_DELIVERY_READER");

export type OrderDeliveryView = {
  version?: number;
  restaurantName?: string;
  recipientName?: string | null;
  recipientPhone?: string | null;
  paymentMethod?: string;
  paymentStatus?: string;
  subtotalPrice?: number;
  totalPrice?: number;
  deliveryFee?: number;
  serviceFee?: number;
  orderId: string;
  publicCode: string;
  customerId: string;
  customerUserId: string;
  restaurantId: string;
  courierId: string | null;
  status: OrderStatus;
  deliveryAddressText?: string;
  contactsRedacted?: boolean;
  courierLocation: { latitude: number; longitude: number } | null;
  pickedUpAt: Date | null;
  deliveredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export interface OrderDeliveryReader {
  findAvailable(): Promise<OrderDeliveryView[]>;
  findHistory(courierProfileId: string): Promise<OrderDeliveryView[]>;
  findById(orderId: string): Promise<OrderDeliveryView | null>;
  findActiveDeliveryByCourierId(
    courierProfileId: string,
  ): Promise<OrderDeliveryView | null>;
}
