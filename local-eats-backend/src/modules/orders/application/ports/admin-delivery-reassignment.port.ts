import type { OrderDeliveryView } from "./order-delivery-reader.port";
export const ADMIN_DELIVERY_REASSIGNMENT = Symbol(
  "ADMIN_DELIVERY_REASSIGNMENT",
);
export interface AdminDeliveryReassignment {
  listAssigned(): Promise<OrderDeliveryView[]>;
  reassign(input: {
    orderId: string;
    courierProfileId: string;
    actorUserId: string;
    expectedVersion: number;
    reason: string;
  }): Promise<OrderDeliveryView>;
}
