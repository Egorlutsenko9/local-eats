import { API_BASE_URL } from './config'
import { clearStoredTokens, getStoredTokens, storeTokens } from './tokenStorage'
import type { AuthPayload } from '../types'

export class ApiError extends Error {
  status: number
  payload: unknown

  constructor(message: string, status: number, payload: unknown) {
    super(message)
    this.status = status
    this.payload = payload
  }
}

interface RequestOptions extends RequestInit {
  auth?: boolean
  retry?: boolean
}

let refreshInFlight: Promise<void> | null = null

async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204) {
    return null
  }

  const contentType = response.headers.get('content-type')
  if (contentType?.includes('application/json')) {
    return response.json()
  }

  const text = await response.text()
  return text ? { message: text } : null
}

async function refreshTokensOrThrow(): Promise<void> {
  if (refreshInFlight) {
    return refreshInFlight
  }

  refreshInFlight = (async () => {
    const tokens = getStoredTokens()
    if (!tokens?.refreshToken) {
      throw new ApiError('No refresh token available', 401, null)
    }

    const response = await fetch(`${API_BASE_URL}/auth/refresh-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        refreshToken: tokens.refreshToken,
      }),
    })

    const payload = (await parseBody(response)) as AuthPayload | { message?: string }

    if (!response.ok || !payload || typeof payload !== 'object' || !('accessToken' in payload)) {
      clearStoredTokens()
      throw new ApiError('Unable to refresh token', response.status, payload)
    }

    storeTokens({
      accessToken: payload.accessToken,
      refreshToken: payload.refreshToken,
    })
  })()

  try {
    await refreshInFlight
  } finally {
    refreshInFlight = null
  }
}

function mapStatusToUserMessage(status: number): string {
  switch (status) {
    case 400:
      return 'Некоректний запит. Перевірте введені дані.'
    case 401:
      return 'Сесія завершилась. Увійдіть повторно.'
    case 403:
      return 'Недостатньо прав для цієї дії.'
    case 404:
      return 'Дані не знайдено.'
    case 409:
      return 'Конфлікт даних. Спробуйте оновити сторінку.'
    case 422:
      return 'Дані не пройшли валідацію.'
    case 429:
      return 'Забагато запитів. Спробуйте трохи пізніше.'
    case 500:
      return 'Тимчасова помилка сервера. Спробуйте ще раз.'
    case 502:
    case 503:
    case 504:
      return 'Сервіс тимчасово недоступний. Спробуйте пізніше.'
    default:
      return `Сталася помилка (${status}).`
  }
}

function parsePayloadMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object' || !('message' in payload)) return null
  const raw = (payload as { message?: unknown }).message
  if (typeof raw === 'string') return raw.trim() || null
  if (Array.isArray(raw)) {
    const items = raw
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
    return items.length > 0 ? items.join('. ') : null
  }
  return null
}

export async function httpRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { auth = true, retry = true, headers, ...rest } = options

  const requestHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string> | undefined),
  }

  if (auth) {
    const tokens = getStoredTokens()
    if (tokens?.accessToken) {
      requestHeaders.Authorization = `Bearer ${tokens.accessToken}`
    }
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: requestHeaders,
  })

  const payload = await parseBody(response)

  if (response.ok) {
    return payload as T
  }

  if (response.status === 401 && auth && retry) {
    await refreshTokensOrThrow()
    return httpRequest<T>(path, { ...options, retry: false })
  }

  const payloadMessage = parsePayloadMessage(payload)
  const message = payloadMessage ?? mapStatusToUserMessage(response.status)

  throw new ApiError(message, response.status, payload)
}
