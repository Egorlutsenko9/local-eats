import { httpRequest } from './http'
export type ComplaintStatus =
  | 'REGISTERED'
  | 'IN_REVIEW'
  | 'WAITING_RESTAURANT'
  | 'RESOLVED'
  | 'REJECTED'
export type ComplaintAction =
  | 'START_REVIEW'
  | 'REQUEST_RESTAURANT'
  | 'RESPOND'
  | 'RESOLVE'
  | 'REJECT'
export interface ComplaintRecord {
  id: string
  orderId: string
  restaurantId: string
  requesterUserId: string
  description: string
  status: ComplaintStatus
  version: number
  restaurantResponse: string | null
  resolutionReason: string | null
  resolvedAt: string | null
  createdAt: string
  updatedAt: string
}
export const getComplaints = (): Promise<ComplaintRecord[]> =>
  httpRequest('/complaints')
export const registerComplaint = (input: {
  orderId: string
  description: string
  registrationKey: string
}): Promise<ComplaintRecord> =>
  httpRequest('/complaints', { method: 'POST', body: JSON.stringify(input) })
export const actOnComplaint = (
  id: string,
  input: {
    action: ComplaintAction
    expectedVersion: number
    reason: string
    commandKey: string
  },
): Promise<ComplaintRecord> =>
  httpRequest(`/complaints/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
