export const ORDER_PAYMENT_CANCELLATION = Symbol("ORDER_PAYMENT_CANCELLATION");
export interface OrderPaymentCancellation {
  cancel(orderId: string): Promise<void>;
}
