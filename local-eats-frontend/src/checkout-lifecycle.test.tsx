// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import App from './App'
import type { CartItem, Order, PaymentInfo } from './types'
import { ApiError } from './api/http'
const state = vi.hoisted(() => ({
  cart: [] as CartItem[],
  createOrder: vi.fn(),
  getRestaurantMenu: vi.fn(),
  createPayment: vi.fn(),
  payment: null as PaymentInfo | null,
  orders: [] as Order[],
}))
vi.mock('./context/AppContext', async () => {
  const { useState } = await import('react')
  return {
    useApp: () => {
      const [cart, setCart] = useState(state.cart)
      return {
        authStatus: 'authenticated',
        isGuest: false,
        user: {
          id: 'u',
          role: 'CUSTOMER',
          email: 'test@example.com',
          phone: '+380501234567',
        },
        activeFrontRole: 'customer',
        allowedFrontRoles: ['customer'],
        authError: null,
        cart,
        cartCount: cart.length,
        cartSubtotal: cart.reduce((s, x) => s + x.price * x.qty, 0),
        login: vi.fn(),
        register: vi.fn(),
        continueAsGuest: vi.fn(),
        logout: vi.fn(),
        clearAuthError: vi.fn(),
        setActiveFrontRole: vi.fn(),
        clearCart: () => setCart([]),
        removeRestaurantFromCart: (r: string) =>
          setCart((xs) => xs.filter((x) => x.restaurantId !== r)),
        addToCart: vi.fn(),
        changeCartQty: vi.fn(),
        removeFromCart: vi.fn(),
      }
    },
  }
})
vi.mock('./api/customersApi', () => ({
  getCustomerProfile: async () => ({ displayName: 'SavedName' }),
  getCustomerAddresses: async () => [],
  createCustomerProfile: vi.fn(),
  updateCustomerProfile: vi.fn(),
}))
vi.mock('./api/foodApi', async (original) => ({
  ...(await original<typeof import('./api/foodApi')>()),
  createOrder: state.createOrder,
  getRestaurantMenu: state.getRestaurantMenu,
  getOrdersMe: async () => ({ data: state.orders, source: 'api' }),
}))
vi.mock('./api/paymentsApi', () => ({
  createPayment: state.createPayment,
  getPaymentByOrder: async () => ({ data: state.payment, source: 'api' }),
}))
vi.mock('./api/notificationsApi', () => ({
  getUnreadNotificationsCount: async () => 0,
  getNotifications: async () => ({ data: [], source: 'api' }),
  markNotificationAsRead: vi.fn(),
  markAllNotificationsAsRead: vi.fn(),
}))
const order: Order = {
  id: 'o',
  publicCode: 'ONE',
  restaurantId: 'r',
  restaurantName: 'Actual Cafe',
  customerName: 'Test',
  customerPhone: '',
  address: 'Kyiv',
  paymentMethod: 'CARD_ONLINE',
  status: 'CREATED',
  items: [],
  subtotal: 100,
  deliveryFee: 49,
  serviceFee: 20,
  total: 169,
  createdAt: new Date().toISOString(),
}
function paymentWithAttempt(id: string): PaymentInfo {
  const date = new Date().toISOString()
  return {
    id: 'p',
    orderId: order.id,
    provider: 'MOCK',
    status: 'FAILED',
    amount: 169,
    currency: 'UAH',
    providerPaymentId: null,
    failureReason: null,
    paidAt: null,
    refundedAt: null,
    createdAt: date,
    updatedAt: date,
    attempts: [
      {
        id,
        status: 'FAILED',
        providerPaymentId: null,
        amount: 169,
        currency: 'UAH',
        expiresAt: date,
        createdAt: date,
        refundPending: false,
      },
    ],
  }
}
function open(path: string) {
  window.history.replaceState({}, '', path)
  return render(<App />)
}
async function checkout() {
  open('/customer/checkout')
  await waitFor(() =>
    expect(
      (screen.getByDisplayValue('SavedName') as HTMLInputElement).value,
    ).toBe('SavedName'),
  )
  fireEvent.change(
    screen.getByPlaceholderText('Наприклад: Київ, вул. Хрещатик, 10'),
    { target: { value: 'Kyiv, Tester1' } },
  )
  fireEvent.click(screen.getAllByRole('radio')[1])
  fireEvent.click(screen.getByRole('button', { name: 'Замовити' }))
}
beforeEach(() => {
  localStorage.clear()
  state.cart = [
    {
      id: 'dish',
      catalogVersion: 0,
      name: 'Dish',
      restaurantId: 'r',
      price: 100,
      qty: 1,
      category: 'Menu',
      description: '',
      image: '',
    },
  ]
  state.orders = []
  state.payment = null
  state.createOrder.mockReset()
  state.getRestaurantMenu.mockReset()
  state.createPayment.mockReset()
  state.createPayment.mockResolvedValue(undefined)
})
afterEach(cleanup)
it('requires explicit confirmation of a changed menu version even when the total is unchanged', async () => {
  state.createOrder
    .mockRejectedValueOnce(
      new ApiError('Меню змінилося', 409, {
        error: {
          code: 'CATALOG_CHANGED',
          details: {
            quote: {
              catalogVersion: 1,
              totalPrice: 169,
              items: [
                {
                  menuItemId: 'dish',
                  name: 'Updated composition',
                  price: 100,
                  quantity: 1,
                },
              ],
            },
          },
        },
      }),
    )
    .mockResolvedValue({ data: order, source: 'api' })
  await checkout()
  await screen.findByText(/Updated composition/)
  expect(state.createOrder).toHaveBeenCalledTimes(1)
  expect(state.createOrder.mock.calls[0][0].catalogVersion).toBe(0)
  const firstKey = state.createOrder.mock.calls[0][0].checkoutKey
  fireEvent.click(
    screen.getByRole('button', { name: 'Погоджую актуальне меню і суму' }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Замовити' }))
  await waitFor(() => expect(window.location.pathname).toBe('/customer/status'))
  expect(state.createOrder.mock.calls[1][0]).toMatchObject({
    catalogVersion: 1,
    expectedTotal: 169,
  })
  expect(state.createOrder.mock.calls[1][0].checkoutKey).not.toBe(firstKey)
})
it('refreshes an old unversioned cart and requests confirmation before any checkout POST', async () => {
  state.cart[0].catalogVersion = undefined
  state.getRestaurantMenu.mockResolvedValue({
    data: [
      {
        ...state.cart[0],
        name: 'Current menu dish',
        price: 120,
        status: 'AVAILABLE',
        catalogVersion: 4,
      },
    ],
    catalogVersion: 4,
    source: 'api',
  })
  state.createOrder.mockResolvedValue({ data: order, source: 'api' })
  await checkout()
  await screen.findByText(/Current menu dish/)
  expect(state.createOrder).not.toHaveBeenCalled()
  fireEvent.click(
    screen.getByRole('button', { name: 'Погоджую актуальне меню і суму' }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Замовити' }))
  await waitFor(() => expect(window.location.pathname).toBe('/customer/status'))
  expect(state.createOrder.mock.calls[0][0]).toMatchObject({
    catalogVersion: 4,
    expectedTotal: 187,
  })
})
it('actual checkout completion retires successful key before a fresh identical purchase', async () => {
  state.createOrder.mockResolvedValue({ data: order, source: 'api' })
  await checkout()
  await waitFor(() => expect(window.location.pathname).toBe('/customer/status'))
  const first = state.createOrder.mock.calls[0][0].checkoutKey
  cleanup()
  await checkout()
  await waitFor(() => expect(state.createOrder).toHaveBeenCalledTimes(2))
  const second = state.createOrder.mock.calls[1][0].checkoutKey
  expect(second).not.toBe(first)
})
it('actual ambiguous checkout retry keeps its key', async () => {
  state.createOrder
    .mockRejectedValueOnce(new Error('Response lost'))
    .mockResolvedValue({ data: order, source: 'api' })
  await checkout()
  expect(await screen.findByText('Response lost')).toBeTruthy()
  const first = state.createOrder.mock.calls[0][0].checkoutKey
  fireEvent.click(screen.getByRole('button', { name: 'Замовити' }))
  await waitFor(() => expect(window.location.pathname).toBe('/customer/status'))
  expect(state.createOrder.mock.calls[1][0].checkoutKey).toBe(first)
})
it('actual payment page creates a new key after each newly observed FAILED attempt', async () => {
  state.cart = []
  state.orders = [order]
  state.payment = paymentWithAttempt('A')
  state.createPayment.mockImplementation(async () => {
    state.payment = paymentWithAttempt('B')
  })
  open('/customer/payments')
  fireEvent.click(
    await screen.findByRole('button', { name: 'Повторити оплату' }),
  )
  await waitFor(() => expect(state.createPayment).toHaveBeenCalledTimes(1))
  await screen.findByText(/Спроба B/)
  fireEvent.click(screen.getByRole('button', { name: 'Повторити оплату' }))
  await waitFor(() => expect(state.createPayment).toHaveBeenCalledTimes(2))
  expect(state.createPayment.mock.calls[1][1]).not.toBe(
    state.createPayment.mock.calls[0][1],
  )
})
it('actual payment page retains nonce after an ambiguous request failure', async () => {
  state.cart = []
  state.orders = [order]
  state.payment = paymentWithAttempt('A')
  state.createPayment.mockRejectedValue(new Error('Uncertain response'))
  open('/customer/payments')
  fireEvent.click(
    await screen.findByRole('button', { name: 'Повторити оплату' }),
  )
  expect(await screen.findByText('Uncertain response')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Повторити оплату' }))
  await waitFor(() => expect(state.createPayment).toHaveBeenCalledTimes(2))
  expect(state.createPayment.mock.calls[1][1]).toBe(
    state.createPayment.mock.calls[0][1],
  )
})

it('shows explicit reconciliation progress for an ambiguous legacy payment without starting a new charge', async () => {
  state.cart = []
  state.orders = [order]
  state.payment = paymentWithAttempt('legacy')
  state.payment.status = 'PENDING'
  state.payment.attempts![0].status = 'PENDING'
  state.payment.attempts![0].reconciliationRequired = true
  open('/customer/payments')
  expect(
    await screen.findByText(
      /Потрібна звірка з провайдером; нову оплату не створено/,
    ),
  ).toBeTruthy()
  expect(state.createPayment).not.toHaveBeenCalled()
})
