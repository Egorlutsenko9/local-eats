// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'
import { getRestaurantMenu, createOrder } from './api/foodApi'
import { ApiError, httpRequest } from './api/http'
import { cartCatalogVersion, quoteCurrentMenu } from './utils/catalog-version'
import type { CartItem, CreateOrderRequest } from './types'
vi.mock('./api/config', () => ({
  ENABLE_FALLBACK_MOCKS: true,
  API_BASE_URL: 'http://localhost:3000',
}))
vi.mock('./api/http', async (original) => ({
  ...(await original<typeof import('./api/http')>()),
  httpRequest: vi.fn(),
}))
beforeEach(() => {
  vi.mocked(httpRequest).mockReset()
  localStorage.clear()
})
const item: CartItem = {
  id: 'dish',
  restaurantId: 'r',
  name: 'Dish',
  price: 100,
  qty: 1,
  category: 'Menu',
  description: '',
  image: '',
  catalogVersion: 7,
}
const payload: CreateOrderRequest = {
  catalogVersion: 7,
  expectedTotal: 167,
  restaurantId: 'r',
  customerAddressId: 'address',
  deliveryAddressText: 'Kyiv',
  recipientName: 'Name',
  recipientPhone: '+380501234567',
  checkoutKey: 'stable-key-123',
  paymentMethod: 'CASH_ON_DELIVERY',
  items: [{ menuItemId: 'dish', quantity: 1 }],
}
it('keeps the public snapshot version on every dish and sends it unchanged to checkout', async () => {
  vi.mocked(httpRequest).mockResolvedValueOnce({
    catalogVersion: 7,
    uncategorizedItems: [
      {
        id: 'dish',
        restaurantId: 'r',
        name: 'Dish',
        price: 100,
        status: 'AVAILABLE',
      },
    ],
  })
  const menu = await getRestaurantMenu('r')
  expect(menu.catalogVersion).toBe(7)
  expect(menu.data[0].catalogVersion).toBe(7)
  vi.mocked(httpRequest).mockResolvedValueOnce({ id: 'created-order' })
  await createOrder(payload)
  expect(
    JSON.parse(vi.mocked(httpRequest).mock.calls[1][1]!.body as string),
  ).toMatchObject({ catalogVersion: 7, checkoutKey: 'stable-key-123' })
})
it('cannot turn a catalog conflict into a fallback order even with demo fallback enabled', async () => {
  const conflict = new ApiError('Changed menu', 409, {
    error: { code: 'CATALOG_CHANGED' },
  })
  vi.mocked(httpRequest).mockRejectedValue(conflict)
  await expect(createOrder(payload)).rejects.toBe(conflict)
  expect(localStorage.getItem('localeats-fallback-orders')).toBeNull()
})
it('requires refresh for mixed or missing versions and rejects unavailable current dishes', () => {
  expect(cartCatalogVersion([item])).toBe(7)
  expect(
    cartCatalogVersion([item, { ...item, id: 'second', catalogVersion: 8 }]),
  ).toBeNull()
  expect(
    cartCatalogVersion([{ ...item, catalogVersion: undefined }]),
  ).toBeNull()
  expect(() =>
    quoteCurrentMenu('r', [item], {
      catalogVersion: 8,
      data: [{ ...item, status: 'UNAVAILABLE' }],
    }),
  ).toThrow('недоступна')
})
