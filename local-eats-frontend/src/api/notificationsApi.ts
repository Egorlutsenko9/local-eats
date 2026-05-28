import { ENABLE_FALLBACK_MOCKS } from './config'
import { ApiError, httpRequest } from './http'
import type { AppNotification } from '../types'

function shouldFallback(error: unknown): boolean {
  if (!ENABLE_FALLBACK_MOCKS) return false
  if (error instanceof ApiError) {
    return [400, 404, 405, 409, 422, 501, 502, 503, 504].includes(error.status)
  }
  return true
}

function toNotification(raw: any): AppNotification {
  return {
    id: String(raw?.id ?? ''),
    userId: String(raw?.userId ?? ''),
    type: String(raw?.type ?? 'SYSTEM'),
    title: String(raw?.title ?? ''),
    body: String(raw?.body ?? ''),
    data: (raw?.data ?? null) as Record<string, unknown> | null,
    readAt: raw?.readAt ? String(raw.readAt) : null,
    createdAt: String(raw?.createdAt ?? new Date().toISOString()),
  }
}

export async function getNotifications(): Promise<{ data: AppNotification[]; source: 'api' | 'fallback' }> {
  try {
    const response = await httpRequest<any[]>('/notifications')
    return { data: response.map(toNotification), source: 'api' }
  } catch (error) {
    if (!shouldFallback(error)) throw error
    return { data: [], source: 'fallback' }
  }
}

export async function getUnreadNotificationsCount(): Promise<{ count: number; source: 'api' | 'fallback' }> {
  try {
    const response = await httpRequest<{ count: number }>('/notifications/unread-count')
    return { count: Number(response?.count ?? 0), source: 'api' }
  } catch (error) {
    if (!shouldFallback(error)) throw error
    return { count: 0, source: 'fallback' }
  }
}

export async function markNotificationAsRead(notificationId: string): Promise<void> {
  await httpRequest<void>(`/notifications/${notificationId}/read`, { method: 'PATCH' })
}

export async function markAllNotificationsAsRead(): Promise<{ count: number }> {
  return httpRequest<{ count: number }>('/notifications/read-all', { method: 'PATCH' })
}
