// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import AdminAuditJournalPanel from './components/AdminAuditJournalPanel'
import { storeTokens } from './api/tokenStorage'
const api = vi.hoisted(() => ({ getAdminAuditEvents: vi.fn() }))
vi.mock('./api/auditApi', () => api)
const entry = (id: string, eventType = 'OrderCreatedEvent') => ({
  id,
  eventType,
  recordedAt: '2026-12-12T10:00:00Z',
  occurredAt: null,
  subject: { type: 'order', id: `order-${id}` },
  actorUserId: null,
  deliveryStatus: 'NOT_REQUIRED',
  attempts: 0,
})
beforeEach(() => {
  api.getAdminAuditEvents.mockReset()
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
it('reads pages, retains earlier entries and restarts from the selected event filter', async () => {
  api.getAdminAuditEvents
    .mockResolvedValueOnce({ items: [entry('first')], nextCursor: 'cursor-1' })
    .mockResolvedValueOnce({ items: [entry('older')], nextCursor: null })
    .mockResolvedValueOnce({
      items: [entry('filtered', 'MenuItemStatusChangedEvent')],
      nextCursor: null,
    })
  render(<AdminAuditJournalPanel />)
  await screen.findByText('Запис: first')
  fireEvent.click(
    screen.getByRole('button', { name: 'Показати попередні події' }),
  )
  await screen.findByText('Запис: older')
  expect(screen.getByText('Запис: first')).toBeTruthy()
  expect(api.getAdminAuditEvents.mock.calls[1][0]).toMatchObject({
    limit: 25,
    cursor: 'cursor-1',
  })
  fireEvent.change(screen.getByLabelText('Тип події'), {
    target: { value: 'MenuItemStatusChangedEvent' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Оновити журнал' }))
  await screen.findByText('Запис: filtered')
  expect(screen.queryByText('Запис: first')).toBeNull()
  expect(api.getAdminAuditEvents.mock.calls[2][0]).toMatchObject({
    limit: 25,
    eventType: 'MenuItemStatusChangedEvent',
  })
  expect(api.getAdminAuditEvents.mock.calls[2][0].cursor).toBeUndefined()
})
it('recovers from a failed read and rejects an inverted period without a request', async () => {
  api.getAdminAuditEvents
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ items: [], nextCursor: null })
  render(<AdminAuditJournalPanel />)
  await screen.findByRole('alert')
  await waitFor(() =>
    expect(
      (
        screen.getByRole('button', {
          name: 'Оновити журнал',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Оновити журнал' }))
  await screen.findByText('За цими умовами подій немає.')
  fireEvent.change(screen.getByLabelText('Записано від'), {
    target: { value: '2026-12-12T12:00' },
  })
  fireEvent.change(screen.getByLabelText('Записано до'), {
    target: { value: '2026-12-11T12:00' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Оновити журнал' }))
  await screen.findByText('Початок періоду має передувати його завершенню.')
  expect(api.getAdminAuditEvents).toHaveBeenCalledTimes(2)
})
it('uses the actual authenticated API adapter and encodes journal filters', async () => {
  storeTokens({ accessToken: 'audit-access', refreshToken: 'audit-refresh' })
  const fetcher = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ items: [], nextCursor: null }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
  vi.stubGlobal('fetch', fetcher)
  const actual =
    await vi.importActual<typeof import('./api/auditApi')>('./api/auditApi')
  await actual.getAdminAuditEvents({
    limit: 2,
    eventType: 'OrderCreatedEvent',
    cursor: 'example-id',
    from: '2026-12-12T10:00:00Z',
  })
  const [url, options] = fetcher.mock.calls[0]
  const parsed = new URL(url)
  expect(parsed.pathname).toBe('/admin/audit-events')
  expect(parsed.searchParams.get('eventType')).toBe('OrderCreatedEvent')
  expect(parsed.searchParams.get('cursor')).toBe('example-id')
  expect(parsed.searchParams.get('from')).toBe('2026-12-12T10:00:00Z')
  expect(options.headers.Authorization).toBe('Bearer audit-access')
})
