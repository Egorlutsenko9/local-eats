import type {
  AuthPayload,
  ConfirmPasswordResetPayload,
  LoginRequest,
  RegisterRequest,
  RequestPasswordResetPayload,
} from '../types'
import { httpRequest } from './http'

export async function registerAccount(payload: RegisterRequest): Promise<void> {
  await httpRequest<void>('/auth/register', {
    method: 'POST',
    auth: false,
    body: JSON.stringify(payload),
  })
}

export async function loginWithPassword(payload: LoginRequest): Promise<AuthPayload> {
  return httpRequest<AuthPayload>('/auth/login', {
    method: 'POST',
    auth: false,
    body: JSON.stringify(payload),
  })
}

export async function logoutWithRefreshToken(refreshToken: string): Promise<void> {
  await httpRequest<void>('/auth/logout', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ refreshToken }),
  })
}

export async function getCurrentAccount(): Promise<AuthPayload['user']> {
  return httpRequest<AuthPayload['user']>('/account/me')
}

export async function requestPasswordReset(payload: RequestPasswordResetPayload): Promise<void> {
  await httpRequest<void>('/auth/password-reset/request', {
    method: 'POST',
    auth: false,
    body: JSON.stringify(payload),
  })
}

export async function confirmPasswordReset(payload: ConfirmPasswordResetPayload): Promise<void> {
  await httpRequest<void>('/auth/password-reset/confirm', {
    method: 'POST',
    auth: false,
    body: JSON.stringify(payload),
  })
}
