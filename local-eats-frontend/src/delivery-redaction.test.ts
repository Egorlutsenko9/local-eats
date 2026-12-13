import { expect, it, vi } from 'vitest'
import { getAvailableDeliveries } from './api/foodApi'
const http = vi.hoisted(() => vi.fn())
vi.mock('./api/http', () => ({
  httpRequest: http,
  ApiError: class ApiError extends Error {},
}))
it('preserves explicit server redaction without inventing recipient identity or recovering alternate contact fields', async () => {
  http.mockResolvedValue([
    {
      orderId: 'redacted-order',
      publicCode: 'LE-1',
      restaurantName: 'Public restaurant',
      contactsRedacted: true,
      status: 'READY_FOR_PICKUP',
      createdAt: '2026-12-12T00:00:00.000Z',
      customerName: 'Legacy stale name',
      customerPhone: '+380501119988',
      address: 'Legacy stale address',
      courierLocation: { latitude: 50.451234, longitude: 30.521234 },
    },
  ])
  const [order] = await getAvailableDeliveries()
  expect(order.contactsRedacted).toBe(true)
  expect([order.customerName, order.customerPhone, order.address]).toEqual([
    '',
    '',
    '',
  ])
  expect(order.courierLocation).toBeNull()
  expect(order.restaurantName).toBe('Public restaurant')
})
