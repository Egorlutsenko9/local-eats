import type { Payment } from "../../domain/entities/payment.entity";
import type { ParsedWebhookResult } from "./payment-provider.port";
export const PAYMENT_ATTEMPT_LEDGER = Symbol("PAYMENT_ATTEMPT_LEDGER");
export type PaymentAttemptView = {
  id: string;
  status: string;
  providerPaymentId: string | null;
  amount: number;
  currency: string;
  expiresAt: Date;
  createdAt: Date;
  refundPending: boolean;
  reconciliationRequired?: boolean;
};
export type PaymentOperation = {
  id: string;
  attemptId: string;
  paymentId: string;
  provider: string;
  providerPaymentId: string | null;
  kind: string;
  leaseToken: string;
  amount: number;
  currency: string;
  expiresAt: Date;
};
export interface PaymentAttemptLedger {
  list(paymentId: string): Promise<PaymentAttemptView[]>;
  lockOrder(orderId: string): Promise<void>;
  open(payment: Payment, idempotencyKey: string): Promise<boolean>;
  validateCallback(
    payment: Payment,
    callback: ParsedWebhookResult,
  ): Promise<boolean>;
  recordStatus(payment: Payment): Promise<void>;
  finishRefund(operation: PaymentOperation): Promise<void>;
  requestRefund(paymentId: string): Promise<void>;
  requestOrderReconciliation(orderId: string): Promise<void>;
  claim(now: Date): Promise<PaymentOperation | null>;
  complete(operation: PaymentOperation): Promise<void>;
  retry(operation: PaymentOperation, error: unknown, now: Date): Promise<void>;
  providerCreated(
    operation: PaymentOperation,
    providerPaymentId: string | null,
  ): Promise<void>;
}
