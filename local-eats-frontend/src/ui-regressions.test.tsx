// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from './App'
const state = vi.hoisted(() => ({
  guest: false,
  reset: vi.fn(),
  createReview: vi.fn(),
}))
vi.mock('./context/AppContext', () => ({
  useApp: () => ({
    authStatus: 'authenticated',
    isGuest: state.guest,
    user: state.guest
      ? null
      : {
          id: 'u',
          role: 'CUSTOMER',
          email: 'test@example.com',
          phone: '+380501234567',
        },
    activeFrontRole: 'customer',
    allowedFrontRoles: ['customer'],
    authError: null,
    cart: [],
    cartCount: 0,
    cartSubtotal: 0,
    login: vi.fn(),
    register: vi.fn(),
    continueAsGuest: vi.fn(),
    logout: vi.fn(),
    clearAuthError: vi.fn(),
    setActiveFrontRole: vi.fn(),
    clearCart: vi.fn(),
    removeRestaurantFromCart: vi.fn(),
    addToCart: vi.fn(),
    changeCartQty: vi.fn(),
    removeFromCart: vi.fn(),
  }),
}))
vi.mock('./api/authApi', () => ({
  requestPasswordReset: state.reset,
  confirmPasswordReset: vi.fn(),
}))
vi.mock('./api/customersApi', () => ({
  getCustomerProfile: async () => ({ displayName: 'SavedName' }),
  getCustomerAddresses: async () => [],
  createCustomerProfile: vi.fn(),
  updateCustomerProfile: vi.fn(),
}))
const delivered = {
  id: 'o',
  publicCode: 'LE1',
  restaurantId: 'r',
  restaurantName: 'Actual Cafe',
  customerName: 'Test',
  customerPhone: '',
  address: 'Kyiv',
  paymentMethod: 'CASH_ON_DELIVERY',
  status: 'DELIVERED',
  items: [],
  subtotal: 100,
  deliveryFee: 49,
  serviceFee: 20,
  total: 169,
  createdAt: new Date().toISOString(),
}
vi.mock('./api/foodApi', async (original) => ({
  ...(await original<typeof import('./api/foodApi')>()),
  getOrdersMe: async () => ({ data: [delivered], source: 'api' }),
}))
vi.mock('./api/notificationsApi', () => ({
  getUnreadNotificationsCount: async () => 0,
  getNotifications: async () => ({ data: [], source: 'api' }),
  markNotificationAsRead: vi.fn(),
  markAllNotificationsAsRead: vi.fn(),
}))
vi.mock('./api/reviewsApi', () => ({
  getMyReviews: async () => ({ data: [], source: 'api' }),
  getRestaurantReviews: async () => ({ data: [], source: 'api' }),
  getCourierReviews: async () => ({ data: [], source: 'api' }),
  createRestaurantReview: state.createReview,
  createCourierReview: state.createReview,
}))
beforeEach(() => {
  state.guest = false
  state.reset.mockReset()
  state.createReview.mockReset()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
function open(path: string) {
  window.history.replaceState({}, '', path)
  render(<App />)
}
describe('Actual React audited flows', () => {
  it('keeps a guest on the login route and displays the noninteractive future OAuth notice', async () => {
    state.guest = true
    open('/auth')
    expect(
      await screen.findByText(
        'Вхід через Google та Apple додамо в майбутньому.',
      ),
    ).toBeTruthy()
    expect(window.location.pathname).toBe('/auth')
  })
  it('shows password recovery transport errors instead of swallowing them', async () => {
    state.guest = true
    state.reset.mockRejectedValue(new Error('Network unavailable'))
    open('/auth')
    fireEvent.click(screen.getByRole('button', { name: 'Забули пароль?' }))
    fireEvent.change(screen.getByLabelText('Email або телефон'), {
      target: { value: 'test@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Змінити пароль' }))
    expect(await screen.findByText('Network unavailable')).toBeTruthy()
  })
  it('preserves the profile draft when background polling returns the old saved name', async () => {
    open('/customer/profile')
    const input = (await screen.findByLabelText(
      "Ім'я у профілі",
    )) as HTMLInputElement
    expect(input.value).toBe('SavedName')
    vi.useFakeTimers()
    fireEvent.change(input, { target: { value: 'UnsavedNewName' } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(input.value).toBe('UnsavedNewName')
  })
  it('keeps the review form editable after a server validation error', async () => {
    state.createReview.mockRejectedValue(new Error('Comment rejected'))
    open('/customer/reviews')
    const comment = await screen.findByLabelText('Коментар')
    fireEvent.change(comment, { target: { value: 'Retry this comment' } })
    fireEvent.click(screen.getByRole('button', { name: 'Надіслати відгук' }))
    expect(await screen.findByText('Comment rejected')).toBeTruthy()
    expect(screen.getByLabelText('Коментар')).toBe(comment)
    fireEvent.change(comment, { target: { value: 'Corrected' } })
    expect((comment as HTMLInputElement).value).toBe('Corrected')
  })
})
