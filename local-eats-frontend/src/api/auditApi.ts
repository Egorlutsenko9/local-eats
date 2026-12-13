import { httpRequest } from './http'
export interface AuditEntry {
  id: string
  eventType: string
  occurredAt: string | null
  recordedAt: string
  subject: { type: string; id: string } | null
  actorUserId: string | null
  actorType: 'USER' | 'SYSTEM' | 'UNKNOWN'
  deliveryStatus: 'PENDING' | 'RETRYING' | 'DELIVERED' | 'NOT_REQUIRED'
  attempts: number
}
export interface AuditPage {
  items: AuditEntry[]
  nextCursor: string | null
}
export interface AuditQuery {
  limit?: number
  cursor?: string
  eventType?: string
  from?: string
  to?: string
}
export function getAdminAuditEvents(
  query: AuditQuery = {},
): Promise<AuditPage> {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  return httpRequest(`/admin/audit-events?${params.toString()}`)
}
