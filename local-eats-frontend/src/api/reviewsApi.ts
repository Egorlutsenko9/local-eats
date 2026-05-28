import { ENABLE_FALLBACK_MOCKS } from './config'
import { ApiError, httpRequest } from './http'
import type { AppReview } from '../types'

function shouldFallback(error: unknown): boolean {
  if (!ENABLE_FALLBACK_MOCKS) return false
  if (error instanceof ApiError) {
    return [400, 404, 405, 409, 422, 501, 502, 503, 504].includes(error.status)
  }
  return true
}

function toReview(raw: any): AppReview {
  return {
    id: String(raw?.id ?? ''),
    orderId: String(raw?.orderId ?? ''),
    reviewerUserId: String(raw?.reviewerUserId ?? ''),
    customerId: String(raw?.customerId ?? ''),
    target: (raw?.target ?? 'RESTAURANT') as AppReview['target'],
    restaurantId: raw?.restaurantId ? String(raw.restaurantId) : null,
    courierId: raw?.courierId ? String(raw.courierId) : null,
    rating: Number(raw?.rating ?? 0),
    comment: raw?.comment ? String(raw.comment) : null,
    createdAt: String(raw?.createdAt ?? new Date().toISOString()),
    updatedAt: String(raw?.updatedAt ?? new Date().toISOString()),
  }
}

export async function getMyReviews(): Promise<{ data: AppReview[]; source: 'api' | 'fallback' }> {
  try {
    const response = await httpRequest<any[]>('/reviews/my')
    return { data: response.map(toReview), source: 'api' }
  } catch (error) {
    if (!shouldFallback(error)) throw error
    return { data: [], source: 'fallback' }
  }
}

export async function getCourierReviews(
  courierId: string,
): Promise<{ data: AppReview[]; source: 'api' | 'fallback' }> {
  try {
    const response = await httpRequest<any[]>(`/couriers/${courierId}/reviews`, { auth: false })
    return { data: response.map(toReview), source: 'api' }
  } catch (error) {
    if (!shouldFallback(error)) throw error
    return { data: [], source: 'fallback' }
  }
}

export async function getRestaurantReviews(
  restaurantId: string,
): Promise<{ data: AppReview[]; source: 'api' | 'fallback' }> {
  try {
    const response = await httpRequest<any[]>(`/restaurants/${restaurantId}/reviews`, { auth: false })
    return { data: response.map(toReview), source: 'api' }
  } catch (error) {
    if (!shouldFallback(error)) throw error
    return { data: [], source: 'fallback' }
  }
}

export async function createRestaurantReview(payload: { orderId: string; rating: number; comment?: string }): Promise<void> {
  await httpRequest<void>('/reviews/restaurant', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function createCourierReview(payload: { orderId: string; rating: number; comment?: string }): Promise<void> {
  await httpRequest<void>('/reviews/courier', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
