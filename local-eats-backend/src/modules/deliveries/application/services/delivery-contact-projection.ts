import type { OrderDeliveryView } from "../../../orders/application/ports/order-delivery-reader.port";
export function redactDeliveryContacts(
  order: OrderDeliveryView,
): OrderDeliveryView {
  return {
    ...order,
    recipientName: undefined,
    recipientPhone: undefined,
    deliveryAddressText: undefined,
    courierLocation: null,
    contactsRedacted: true,
  };
}
export function isActiveDelivery(status: string): boolean {
  return ["ASSIGNED_TO_COURIER", "PICKED_UP", "DELIVERING", "PROBLEM"].includes(
    status,
  );
}
