import { ENABLE_FALLBACK_MOCKS } from './config'
import { ApiError, httpRequest } from './http'
import type { Conversation, ConversationMessage } from '../types'

function shouldFallback(error: unknown): boolean {
  if (!ENABLE_FALLBACK_MOCKS) return false
  if (error instanceof ApiError) {
    return [400, 404, 405, 409, 422, 500, 501, 502, 503, 504].includes(error.status)
  }
  return true
}

function toConversation(raw: any): Conversation {
  return {
    id: String(raw?.id ?? ''),
    orderId: String(raw?.orderId ?? ''),
    type: String(raw?.type ?? 'ORDER'),
    participants: Array.isArray(raw?.participants)
      ? raw.participants.map((p: any) => ({
          id: String(p?.id ?? ''),
          userId: String(p?.userId ?? ''),
          role: String(p?.role ?? ''),
          createdAt: String(p?.createdAt ?? new Date().toISOString()),
        }))
      : [],
    createdAt: String(raw?.createdAt ?? new Date().toISOString()),
    updatedAt: String(raw?.updatedAt ?? new Date().toISOString()),
  }
}

function toMessage(raw: any): ConversationMessage {
  return {
    id: String(raw?.id ?? ''),
    conversationId: String(raw?.conversationId ?? ''),
    senderUserId: String(raw?.senderUserId ?? ''),
    type: String(raw?.type ?? 'TEXT'),
    body: String(raw?.body ?? ''),
    createdAt: String(raw?.createdAt ?? new Date().toISOString()),
  }
}

export async function getMyConversations(): Promise<{ data: Conversation[]; source: 'api' | 'fallback' }> {
  try {
    const response = await httpRequest<any[]>('/conversations')
    return { data: response.map(toConversation), source: 'api' }
  } catch (error) {
    if (!shouldFallback(error)) throw error
    return { data: [], source: 'fallback' }
  }
}

export async function getOrCreateOrderConversation(orderId: string): Promise<Conversation> {
  const response = await httpRequest<any>(`/conversations/order/${orderId}`)
  return toConversation(response)
}

export async function getConversationMessages(conversationId: string): Promise<ConversationMessage[]> {
  const response = await httpRequest<any[]>(`/conversations/${conversationId}/messages`)
  return response.map(toMessage)
}

export async function sendMessage(conversationId: string, body: string): Promise<void> {
  await httpRequest<void>(`/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  })
}

export async function markConversationAsRead(conversationId: string): Promise<void> {
  await httpRequest<void>(`/conversations/${conversationId}/messages/read`, {
    method: 'POST',
  })
}
