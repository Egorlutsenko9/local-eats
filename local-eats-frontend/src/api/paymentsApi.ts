import { ENABLE_FALLBACK_MOCKS } from './config'
import { ApiError, httpRequest } from './http'
import type { PaymentInfo } from '../types'

function shouldFallback(error: unknown): boolean {
  if (!ENABLE_FALLBACK_MOCKS) return false
  if (error instanceof ApiError) {
    return [400, 404, 405, 409, 422, 500, 501, 502, 503, 504].includes(
      error.status,
    )
  }
  return true
}

function toPayment(raw: any): PaymentInfo {
  return {
    attempts: Array.isArray(raw?.attempts) ? raw.attempts : [],
    id: String(raw?.id ?? ''),
    orderId: String(raw?.orderId ?? ''),
    provider: String(raw?.provider ?? 'CASH'),
    status: String(raw?.status ?? 'PENDING'),
    amount: Number(raw?.amount ?? 0),
    currency: String(raw?.currency ?? 'UAH'),
    providerPaymentId: raw?.providerPaymentId
      ? String(raw.providerPaymentId)
      : null,
    failureReason: raw?.failureReason ? String(raw.failureReason) : null,
    paidAt: raw?.paidAt ? String(raw.paidAt) : null,
    refundedAt: raw?.refundedAt ? String(raw.refundedAt) : null,
    createdAt: String(raw?.createdAt ?? new Date().toISOString()),
    updatedAt: String(raw?.updatedAt ?? new Date().toISOString()),
  }
}

export async function createPayment(
  orderId: string,
  idempotencyKey = 'initial',
): Promise<void> {
  await httpRequest<void>(`/payments/orders/${orderId}`, {
    method: 'POST',
    body: JSON.stringify({ idempotencyKey }),
  })
}

export async function getPaymentByOrder(
  orderId: string,
): Promise<{ data: PaymentInfo | null; source: 'api' | 'fallback' }> {
  try {
    const response = await httpRequest<any>(`/payments/orders/${orderId}`)
    return { data: toPayment(response), source: 'api' }
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return { data: null, source: 'api' }
    }
    if (!shouldFallback(error)) throw error
    return { data: null, source: 'fallback' }
  }
}
