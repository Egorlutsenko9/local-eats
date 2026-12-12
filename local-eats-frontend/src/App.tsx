import AdminDeliveryReassignmentPanel from './components/AdminDeliveryReassignmentPanel'
import AdminAuditJournalPanel from './components/AdminAuditJournalPanel'
import {
  cartCatalogVersion,
  quoteCurrentMenu,
  type CheckoutQuote,
} from './utils/catalog-version'
import ComplaintsPage from './components/ComplaintsPage'
import { formatMoney } from './utils/money'
import {
  checkoutKey,
  retireCheckoutKey,
  submitCheckoutGroups,
} from './utils/checkout'
import {
  getManagedRestaurants,
  getAvailableDeliveries,
  claimDelivery,
  declineDelivery,
  cancelCustomerOrder,
  getOrderDetails,
} from './api/foodApi'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type InvalidEvent,
  type ReactNode,
  type SyntheticEvent,
} from 'react'
import {
  BrowserRouter,
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useNavigate,
  useParams,
} from 'react-router-dom'
import {
  assignCourier,
  createOrder,
  getDeliveryDetails,
  getOrdersCourier,
  getOrdersMe,
  getOrdersRestaurant,
  getRestaurantMenu,
  reportDeliveryProblem,
  getRestaurants,
  updateCourierDeliveryLocation,
  updateOrderStatus,
} from './api/foodApi'
import { confirmPasswordReset, requestPasswordReset } from './api/authApi'
import {
  assignRestaurantManager,
  changeAdminUserRole,
  getAdminCouriers,
  getAdminDashboard,
  getAdminDeliveryProblems,
  getAdminOrdersMetrics,
  getAdminRestaurants,
  getAdminUsers,
  removeRestaurantManager,
  resolveDeliveryProblem,
} from './api/adminApi'
import {
  getNotifications,
  getUnreadNotificationsCount,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from './api/notificationsApi'
import {
  createCourierReview,
  createRestaurantReview,
  getCourierReviews,
  getMyReviews,
  getRestaurantReviews,
} from './api/reviewsApi'
import {
  getConversationMessages,
  getMyConversations,
  getOrCreateOrderConversation,
  markConversationAsRead,
  sendMessage,
} from './api/communicationApi'
import { createPayment, getPaymentByOrder } from './api/paymentsApi'
import {
  createCustomerProfile,
  getCustomerAddresses,
  getCustomerProfile,
  updateCustomerProfile,
} from './api/customersApi'
import { getAvailableCouriers, getMyCourierProfile } from './api/couriersApi'
import { ApiError } from './api/http'
import { DELIVERY_FEE_UAH, getRestaurantServiceFee } from './utils/pricing'
import { useApp } from './context/AppContext'
import type {
  AdminDashboardStats,
  AdminDeliveryProblem,
  AdminCourierSummary,
  AdminRestaurantSummary,
  AdminUserSummary,
  AppNotification,
  AppReview,
  CustomerAddress,
  Conversation,
  ConversationMessage,
  FrontRole,
  Order,
  OrderStatus,
  PaymentInfo,
  PaymentMethod,
  RegisterRequest,
  Restaurant,
} from './types'
import './App.css'

const roleHomePath: Record<FrontRole, string> = {
  customer: '/customer/restaurants',
  manager: '/manager/dashboard',
  courier: '/courier/dashboard',
  admin: '/admin/dashboard',
}

const roleLabel: Record<FrontRole, string> = {
  customer: 'Користувач',
  manager: 'Менеджер',
  courier: "Кур'єр",
  admin: 'Адмін',
}

const orderStatusLabel: Record<OrderStatus, string> = {
  CREATED: 'Створено',
  ACCEPTED_BY_RESTAURANT: 'Прийнято рестораном',
  REJECTED_BY_RESTAURANT: 'Відхилено рестораном',
  PREPARING: 'Готується',
  READY_FOR_PICKUP: 'Готове до видачі',
  ASSIGNED_TO_COURIER: "Призначено кур'єра",
  PICKED_UP: "Забрано кур'єром",
  DELIVERING: 'В дорозі',
  DELIVERED: 'Доставлено',
  CANCELLED: 'Скасовано',
  PROBLEM: 'Проблема',
}

const RESTAURANT_IMAGE_FALLBACK =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="900" height="500"><rect width="100%" height="100%" fill="%23e7ece8"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="%23607168" font-family="Arial" font-size="32">LocalEats</text></svg>'

const DISH_IMAGE_FALLBACK =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="700" height="420"><rect width="100%" height="100%" fill="%23eef2ee"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="%23607168" font-family="Arial" font-size="26">Страва</text></svg>'

function applyImageFallback(
  event: SyntheticEvent<HTMLImageElement>,
  fallback: string,
): void {
  const element = event.currentTarget
  if (element.src !== fallback) {
    element.src = fallback
  }
}

function calculateOrderFees(
  subtotal: number,
  cart: Array<{
    restaurantId: string
    restaurantServiceFee?: number
  }>,
): { delivery: number; service: number; total: number } {
  const perRestaurantFees = new Map<string, number>()
  for (const item of cart) {
    if (!item.restaurantId) continue
    if (!perRestaurantFees.has(item.restaurantId)) {
      perRestaurantFees.set(
        item.restaurantId,
        item.restaurantServiceFee ?? getRestaurantServiceFee(item.restaurantId),
      )
    }
  }

  const restaurantCount = perRestaurantFees.size
  if (subtotal <= 0 || restaurantCount <= 0) {
    return { delivery: 0, service: 0, total: subtotal }
  }

  const delivery = DELIVERY_FEE_UAH * restaurantCount
  const service = Array.from(perRestaurantFees.values()).reduce(
    (sum, fee) => sum + fee,
    0,
  )
  return { delivery, service, total: subtotal + delivery + service }
}

function formatAddressLine(address: CustomerAddress): string {
  return `${address.city}, ${address.street} ${address.building}${address.apartment ? `, кв. ${address.apartment}` : ''}`
}

const UA_PHONE_MASK_TEMPLATE = '+38 (0__) ___-__-__'
const UA_PHONE_MASK_REGEX = /^\+38 \(0\d{2}\) \d{3}-\d{2}-\d{2}$/

function formatUaPhoneForDisplay(value: string): string {
  const digitsOnly = value.replace(/\D/g, '')
  let subscriberDigits = digitsOnly

  if (subscriberDigits.startsWith('380')) {
    subscriberDigits = subscriberDigits.slice(3)
  } else if (subscriberDigits.startsWith('80')) {
    subscriberDigits = subscriberDigits.slice(2)
  } else if (subscriberDigits.startsWith('0')) {
    subscriberDigits = subscriberDigits.slice(1)
  }

  subscriberDigits = subscriberDigits.slice(0, 9)

  let index = 0
  return UA_PHONE_MASK_TEMPLATE.replace(/_/g, () => {
    const digit = subscriberDigits[index]
    index += 1
    return digit ?? '_'
  })
}

function getUaPhoneCaretPosition(maskedValue: string): number {
  const firstPlaceholderIndex = maskedValue.indexOf('_')
  return firstPlaceholderIndex >= 0 ? firstPlaceholderIndex : maskedValue.length
}

function setUaPhoneValidity(event: InvalidEvent<HTMLInputElement>): void {
  const value = event.currentTarget.value.trim()
  if (!value) {
    event.currentTarget.setCustomValidity('Вкажіть номер телефону.')
    return
  }

  if (!UA_PHONE_MASK_REGEX.test(value)) {
    event.currentTarget.setCustomValidity(
      'Введіть номер у форматі +38 (0XX) XXX-XX-XX',
    )
    return
  }

  event.currentTarget.setCustomValidity('')
}

function clearFieldValidity(event: FormEvent<HTMLInputElement>): void {
  event.currentTarget.setCustomValidity('')
}

function setRequiredFieldValidityUa(
  event: InvalidEvent<HTMLInputElement>,
): void {
  if (event.currentTarget.validity.valueMissing) {
    event.currentTarget.setCustomValidity('Заповніть це поле.')
    return
  }
  event.currentTarget.setCustomValidity('Перевірте коректність введених даних.')
}

function placePhoneCaretAtFirstPlaceholder(input: HTMLInputElement): void {
  const caretPosition = getUaPhoneCaretPosition(input.value)
  window.setTimeout(() => {
    input.setSelectionRange(caretPosition, caretPosition)
  }, 0)
}

function AppShell() {
  const navigate = useNavigate()
  const {
    authStatus,
    user,
    isGuest,
    allowedFrontRoles,
    activeFrontRole,
    setActiveFrontRole,
    logout,
    cartCount,
  } = useApp()

  useEffect(() => {
    if (authStatus !== 'authenticated') {
      navigate('/auth', { replace: true })
      return
    }

    if (!window.location.pathname.startsWith(`/${activeFrontRole}/`)) {
      navigate(roleHomePath[activeFrontRole], { replace: true })
    }
  }, [activeFrontRole, authStatus, navigate])

  if (authStatus === 'loading') {
    return <LoadingBox text="Перевіряємо сесію..." />
  }

  return (
    <div className="app">
      <header className="navbar">
        <div className="container nav-inner">
          <button
            className="brand"
            type="button"
            onClick={() => navigate(roleHomePath[activeFrontRole])}
          >
            <span className="brand-mark">LE</span>
            <span>LocalEats</span>
          </button>

          <nav className="nav-actions" aria-label="Головна навігація">
            {activeFrontRole === 'customer' ? (
              <>
                <NavLink
                  to="/customer/restaurants"
                  className={({ isActive }) =>
                    `nav-link ${isActive ? 'active' : ''}`
                  }
                >
                  Ресторани
                </NavLink>
                <NavLink
                  to="/customer/cart"
                  className={({ isActive }) =>
                    `nav-link ${isActive ? 'active' : ''}`
                  }
                >
                  Кошик
                </NavLink>
                {!isGuest ? (
                  <>
                    <NavLink
                      to="/customer/checkout"
                      className={({ isActive }) =>
                        `nav-link ${isActive ? 'active' : ''}`
                      }
                    >
                      Оформлення
                    </NavLink>
                    <NavLink
                      to="/customer/status"
                      className={({ isActive }) =>
                        `nav-link ${isActive ? 'active' : ''}`
                      }
                    >
                      Статус
                    </NavLink>
                    <NavLink
                      to="/customer/profile"
                      className={({ isActive }) =>
                        `nav-link ${isActive ? 'active' : ''}`
                      }
                    >
                      Профіль
                    </NavLink>
                    <NavLink
                      to="/customer/notifications"
                      className={({ isActive }) =>
                        `nav-link ${isActive ? 'active' : ''}`
                      }
                    >
                      Повідомлення
                    </NavLink>
                    <NavLink
                      to="/customer/reviews"
                      className={({ isActive }) =>
                        `nav-link ${isActive ? 'active' : ''}`
                      }
                    >
                      Відгуки
                    </NavLink>
                    <NavLink
                      to="/customer/messages"
                      className={({ isActive }) =>
                        `nav-link ${isActive ? 'active' : ''}`
                      }
                    >
                      Чат
                    </NavLink>
                    <NavLink
                      to="/customer/payments"
                      className={({ isActive }) =>
                        `nav-link ${isActive ? 'active' : ''}`
                      }
                    >
                      Платежі
                    </NavLink>
                  </>
                ) : null}
                <Link to="/customer/cart" className="cart-pill">
                  Кошик: {cartCount}
                </Link>
              </>
            ) : null}

            {activeFrontRole === 'manager' ? (
              <NavLink
                to="/manager/dashboard"
                className={({ isActive }) =>
                  `nav-link ${isActive ? 'active' : ''}`
                }
              >
                Кабінет ресторану
              </NavLink>
            ) : null}

            {activeFrontRole === 'courier' ? (
              <NavLink
                to="/courier/dashboard"
                className={({ isActive }) =>
                  `nav-link ${isActive ? 'active' : ''}`
                }
              >
                Кабінет кур'єра
              </NavLink>
            ) : null}

            {activeFrontRole === 'admin' ? (
              <NavLink
                to="/admin/dashboard"
                className={({ isActive }) =>
                  `nav-link ${isActive ? 'active' : ''}`
                }
              >
                Адмін-панель
              </NavLink>
            ) : null}
            {!isGuest ? (
              <NavLink to="/complaints" className="nav-link">
                Скарги
              </NavLink>
            ) : null}
          </nav>
        </div>

        <div className="container role-switcher role-switcher-row">
          {allowedFrontRoles.map((role) => (
            <button
              key={role}
              type="button"
              className={`tab ${activeFrontRole === role ? 'active' : ''}`}
              onClick={() => {
                setActiveFrontRole(role)
                navigate(roleHomePath[role])
              }}
            >
              {roleLabel[role]}
            </button>
          ))}
          <span className="user-chip">
            {isGuest ? 'Гість' : (user?.email ?? user?.phone ?? 'Користувач')}
          </span>
          <button
            type="button"
            className="ghost-button"
            onClick={() => (isGuest ? navigate('/auth') : void logout())}
          >
            {isGuest ? 'Увійти' : 'Вийти'}
          </button>
        </div>
      </header>

      <Routes>
        <Route path="/complaints" element={<ComplaintsPage />} />
        <Route
          path="/"
          element={<Navigate to={roleHomePath[activeFrontRole]} replace />}
        />

        <Route
          path="/customer/restaurants"
          element={
            <RoleGate role="customer">
              <RestaurantsPage />
            </RoleGate>
          }
        />
        <Route
          path="/customer/restaurants/:id"
          element={
            <RoleGate role="customer">
              <RestaurantMenuPage />
            </RoleGate>
          }
        />
        <Route
          path="/customer/cart"
          element={
            <RoleGate role="customer">
              <CustomerCartPage />
            </RoleGate>
          }
        />
        <Route
          path="/customer/checkout"
          element={
            <RoleGate role="customer">
              <CheckoutPage />
            </RoleGate>
          }
        />
        <Route
          path="/customer/status"
          element={
            <RoleGate role="customer">
              <StatusPage />
            </RoleGate>
          }
        />
        <Route
          path="/customer/profile"
          element={
            <RoleGate role="customer">
              <ProfilePage />
            </RoleGate>
          }
        />
        <Route
          path="/customer/notifications"
          element={
            <RoleGate role="customer">
              <NotificationsPage />
            </RoleGate>
          }
        />
        <Route
          path="/customer/reviews"
          element={
            <RoleGate role="customer">
              <ReviewsPage />
            </RoleGate>
          }
        />
        <Route
          path="/customer/messages"
          element={
            <RoleGate role="customer">
              <MessagesPage />
            </RoleGate>
          }
        />
        <Route
          path="/customer/payments"
          element={
            <RoleGate role="customer">
              <PaymentsPage />
            </RoleGate>
          }
        />

        <Route
          path="/manager/dashboard"
          element={
            <RoleGate role="manager">
              <ManagerDashboardPage />
            </RoleGate>
          }
        />
        <Route
          path="/courier/dashboard"
          element={
            <RoleGate role="courier">
              <CourierDashboardPage />
            </RoleGate>
          }
        />
        <Route
          path="/admin/dashboard"
          element={
            <RoleGate role="admin">
              <AdminDashboardPage />
            </RoleGate>
          }
        />

        <Route
          path="*"
          element={<Navigate to={roleHomePath[activeFrontRole]} replace />}
        />
      </Routes>
    </div>
  )
}

function RoleGate({
  role,
  children,
}: {
  role: FrontRole
  children: ReactNode
}) {
  const { allowedFrontRoles, authStatus } = useApp()

  if (authStatus !== 'authenticated') {
    return <Navigate to="/auth" replace />
  }

  if (!allowedFrontRoles.includes(role)) {
    return (
      <Navigate to={roleHomePath[allowedFrontRoles[0] ?? 'customer']} replace />
    )
  }

  return <>{children}</>
}

function AuthPage() {
  const navigate = useNavigate()
  const {
    authStatus,
    isGuest,
    login,
    register,
    continueAsGuest,
    authError,
    clearAuthError,
  } = useApp()
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login')
  const [identifier, setIdentifier] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)
  const [resetToken, setResetToken] = useState('')
  const [resetNewPassword, setResetNewPassword] = useState('')

  useEffect(() => {
    clearAuthError()
  }, [mode, clearAuthError])

  const switchMode = (nextMode: 'login' | 'register' | 'forgot') => {
    setMode(nextMode)
    setIdentifier('')
    setEmail('')
    setPhone('')
    setPassword('')
    setResetToken('')
    setResetNewPassword('')
    setSuccessMessage(null)
    setLocalError(null)
    clearAuthError()
  }

  useEffect(() => {
    if (authStatus === 'authenticated' && !isGuest) {
      navigate('/', { replace: true })
    }
  }, [authStatus, isGuest, navigate])

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSuccessMessage(null)
    setLocalError(null)
    setPending(true)

    try {
      if (mode === 'login') {
        if (!identifier.trim()) {
          setLocalError('Введіть email або телефон.')
          return
        }

        if (!password.trim()) {
          setLocalError('Введіть пароль.')
          return
        }

        await login({
          identifier: identifier.trim(),
          password,
          deviceName: 'LocalEats Frontend',
        })
        navigate('/', { replace: true })
        return
      }

      if (mode === 'register') {
        if (!email.trim() && !phone.trim()) {
          setLocalError('Вкажіть email або телефон для реєстрації.')
          return
        }

        if (!password.trim()) {
          setLocalError('Введіть пароль для реєстрації.')
          return
        }

        if (password.length < 8) {
          setLocalError('Пароль має містити щонайменше 8 символів.')
          return
        }

        const payload: RegisterRequest = { password }
        if (email.trim()) payload.email = email.trim()
        if (phone.trim()) payload.phone = phone.trim()

        await register(payload)
        setSuccessMessage('Акаунт успішно створено. Тепер увійдіть у систему.')
        setIdentifier(payload.email ?? payload.phone ?? '')
        setMode('login')
        setPassword('')
        return
      }

      if (!identifier.trim()) {
        setLocalError('Вкажіть email або телефон для відновлення пароля.')
        return
      }

      if (!resetToken.trim() || !resetNewPassword.trim()) {
        await requestPasswordReset({ identifier: identifier.trim() })
        setSuccessMessage(
          'Запит прийнято. Введіть отриманий токен і новий пароль, щоб завершити відновлення.',
        )
        return
      }

      await confirmPasswordReset({
        token: resetToken.trim(),
        newPassword: resetNewPassword,
      })

      setSuccessMessage(
        'Пароль успішно змінено. Тепер увійдіть з новим паролем.',
      )
      setMode('login')
      setPassword('')
      setResetNewPassword('')
      setResetToken('')
    } catch (error) {
      setLocalError(
        error instanceof Error
          ? error.message
          : 'Не вдалося виконати запит. Спробуйте ще раз.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="panel auth-card">
        <h1>LocalEats</h1>
        <p>Увійдіть, зареєструйтесь або відновіть пароль.</p>

        <div className="category-tabs">
          <button
            type="button"
            className={`tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => switchMode('login')}
          >
            Вхід
          </button>
          <button
            type="button"
            className={`tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => switchMode('register')}
          >
            Реєстрація
          </button>
        </div>

        <p className="muted">
          Вхід через Google та Apple додамо в майбутньому.
        </p>
        <form
          className="form-grid"
          noValidate
          onSubmit={(event) => void onSubmit(event)}
        >
          {mode !== 'register' ? (
            <label className="form-group">
              <span>Email або телефон</span>
              <input
                className="field"
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
              />
            </label>
          ) : (
            <>
              <label className="form-group">
                <span>Email (необов?язково)</span>
                <input
                  className="field"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <label className="form-group">
                <span>Телефон (необов?язково)</span>
                <input
                  className="field"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                />
              </label>
            </>
          )}

          {mode === 'forgot' ? (
            <>
              <label className="form-group">
                <span>Одноразовий токен</span>
                <input
                  className="field"
                  value={resetToken}
                  onChange={(event) => setResetToken(event.target.value)}
                  placeholder="Токен відновлення"
                />
              </label>
              <label className="form-group">
                <span>Новий пароль</span>
                <input
                  className="field"
                  type="password"
                  value={resetNewPassword}
                  onChange={(event) => setResetNewPassword(event.target.value)}
                  minLength={8}
                />
              </label>
            </>
          ) : (
            <>
              <label className="form-group">
                <span>Пароль</span>
                <input
                  className="field"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={mode === 'register' ? 8 : undefined}
                />
              </label>
            </>
          )}

          {successMessage ? <InlineSuccess text={successMessage} /> : null}
          {localError ? <InlineError text={localError} /> : null}
          {authError ? <InlineError text={authError} /> : null}

          <button className="primary-button" type="submit" disabled={pending}>
            {pending
              ? 'Зачекайте...'
              : mode === 'login'
                ? 'Увійти'
                : mode === 'register'
                  ? 'Створити акаунт'
                  : 'Змінити пароль'}
          </button>
        </form>

        <div className="auth-actions-row">
          <button
            type="button"
            className="secondary-button auth-action-left"
            onClick={() => {
              continueAsGuest()
              navigate('/', { replace: true })
            }}
          >
            Продовжити як гість
          </button>

          {mode === 'login' ? (
            <button
              type="button"
              className="secondary-button auth-action-right"
              onClick={() => switchMode('forgot')}
            >
              Забули пароль?
            </button>
          ) : null}

          {mode === 'forgot' ? (
            <button
              type="button"
              className="secondary-button auth-action-right"
              onClick={() => switchMode('login')}
            >
              Назад до входу
            </button>
          ) : null}
        </div>
      </section>
    </main>
  )
}

function RestaurantsPage() {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([])
  const [source, setSource] = useState<'api' | 'fallback' | null>(null)
  const [query, setQuery] = useState('')
  const [cuisine, setCuisine] = useState('Усі кухні')
  const [rating, setRating] = useState('Будь-який')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const response = await getRestaurants()
        if (!active) return
        setRestaurants(response.data)
        setSource(response.source)
      } catch (loadError) {
        if (!active) return
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Не вдалося завантажити ресторани.',
        )
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [])

  const filtered = restaurants.filter((restaurant) => {
    const byQuery =
      restaurant.name.toLowerCase().includes(query.toLowerCase()) ||
      restaurant.cuisine.toLowerCase().includes(query.toLowerCase())
    const byCuisine = cuisine === 'Усі кухні' || restaurant.cuisine === cuisine
    const byRating =
      rating === 'Будь-який' || restaurant.rating >= Number(rating)
    return byQuery && byCuisine && byRating
  })

  return (
    <main className="page">
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow">Каталог ресторанів</span>
            <h1>Замовляй їжу онлайн та відстежуй статус в реальному часі</h1>
            <p className="lead">
              Замовляй їжу онлайн, відстежуй статус і керуй замовленнями в
              одному сервісі.
            </p>
            <div className="hero-stats">
              <div className="stat">
                <strong>{restaurants.length}</strong>
                <span>ресторанів у каталозі</span>
              </div>
              <div className="stat">
                <strong>Щодня</strong>
                <span>доставка по місту</span>
              </div>
            </div>
          </div>
          <div className="hero-visual">
            <div className="delivery-card">
              <p>Доставка з локальних закладів у межах міста.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="container">
        <div className="section-head">
          <div>
            <h2>Ресторани</h2>
            <p>Пошук і вибір меню.</p>
          </div>
          {source ? <SourceBadge source={source} /> : null}
        </div>

        {loading ? <LoadingBox text="Завантажуємо ресторани..." /> : null}
        {error ? <ErrorBox text={error} /> : null}

        {!loading && !error ? (
          <>
            <div className="toolbar">
              <input
                className="field"
                placeholder="Пошук ресторану або кухні"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <select
                className="field"
                value={cuisine}
                onChange={(event) => setCuisine(event.target.value)}
              >
                <option>Усі кухні</option>
                {[...new Set(restaurants.map((item) => item.cuisine))].map(
                  (item) => (
                    <option key={item}>{item}</option>
                  ),
                )}
              </select>
              <select
                className="field"
                value={rating}
                onChange={(event) => setRating(event.target.value)}
              >
                <option>Будь-який</option>
                <option value="4.6">4.6+</option>
                <option value="4.8">4.8+</option>
                <option value="4.9">4.9+</option>
                <option value="5">5.0</option>
              </select>
            </div>

            {filtered.length === 0 ? (
              <div>
                <EmptyBox text="За вашими фільтрами нічого не знайдено." />
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    setQuery('')
                    setCuisine('Усі кухні')
                    setRating('Будь-який')
                  }}
                >
                  Скинути фільтри
                </button>
              </div>
            ) : (
              <div className="grid restaurant-grid">
                {filtered.map((restaurant) => (
                  <Link
                    key={restaurant.id}
                    className="restaurant-card"
                    to={`/customer/restaurants/${restaurant.id}`}
                  >
                    <img
                      className="card-image"
                      src={restaurant.image}
                      alt={restaurant.name}
                      onError={(event) =>
                        applyImageFallback(event, RESTAURANT_IMAGE_FALLBACK)
                      }
                    />
                    <div className="card-body">
                      <div className="restaurant-meta">
                        <h3>{restaurant.name}</h3>
                        <span className="tag">
                          ★ {restaurant.rating.toFixed(1)}
                        </span>
                      </div>
                      <p>
                        {restaurant.cuisine} · доставка {restaurant.deliveryFee}{' '}
                        грн · сервіс {restaurant.serviceFee} грн
                      </p>
                      <p>
                        {restaurant.deliveryTime} · {restaurant.workingHours} ·{' '}
                        {restaurant.priceTier}
                      </p>
                      <div className="tag-row">
                        {restaurant.tags.map((tag) => (
                          <span key={tag} className="tag">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </>
        ) : null}
      </section>
    </main>
  )
}

function RestaurantMenuPage() {
  const { id } = useParams()
  const { addToCart } = useApp()
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null)
  const [menu, setMenu] = useState<any[]>([])
  const [restaurantReviews, setRestaurantReviews] = useState<AppReview[]>([])
  const [category, setCategory] = useState('Усі')
  const [addedDishId, setAddedDishId] = useState<string | null>(null)
  const [source, setSource] = useState<'api' | 'fallback' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    const load = async () => {
      if (!id) {
        setError('Невірний ідентифікатор ресторану.')
        setLoading(false)
        return
      }

      setLoading(true)
      setError(null)
      try {
        const [restaurantsResult, menuResult] = await Promise.all([
          getRestaurants(),
          getRestaurantMenu(id),
        ])
        if (!active) return

        const found =
          restaurantsResult.data.find((item) => item.id === id) ?? null
        setRestaurant(found)
        setMenu(menuResult.data)
        setSource(
          menuResult.source === 'api' && restaurantsResult.source === 'api'
            ? 'api'
            : 'fallback',
        )

        const reviewsResult = await getRestaurantReviews(id)
        if (!active) return
        setRestaurantReviews(
          reviewsResult.data
            .filter((item) => item.target === 'RESTAURANT')
            .sort(
              (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime(),
            )
            .slice(0, 6),
        )
      } catch (loadError) {
        if (!active) return
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Не вдалося завантажити меню.',
        )
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [id])

  const categories = ['Усі', ...new Set(menu.map((item) => item.category))]
  const visible =
    category === 'Усі'
      ? menu
      : menu.filter((item) => item.category === category)

  if (loading) {
    return <LoadingBox text="Завантажуємо меню..." />
  }

  if (error) {
    return <ErrorBox text={error} />
  }

  if (!restaurant) {
    return <EmptyBox text="Ресторан не знайдено" />
  }

  return (
    <main className="page container">
      <section className="restaurant-top">
        <div
          className="restaurant-banner"
          style={
            {
              '--restaurant-image': `url(${restaurant.image})`,
            } as CSSProperties
          }
        >
          <span className="eyebrow">{restaurant.cuisine}</span>
          <h1>{restaurant.name}</h1>
          <p>
            ★ {restaurant.rating.toFixed(1)} · {restaurant.deliveryTime} ·
            доставка {restaurant.deliveryFee} грн
          </p>
        </div>

        <aside className="panel">
          <h2>Інформація</h2>
          {source ? <SourceBadge source={source} /> : null}
          <div className="summary-row">
            <span>Мін. замовлення</span>
            <strong>{formatMoney(restaurant.minOrderAmount ?? 0)} грн</strong>
          </div>
          <div className="summary-row">
            <span>Доставка</span>
            <strong>{restaurant.deliveryFee} грн</strong>
          </div>
          <div className="summary-row">
            <span>Сервіс</span>
            <strong>{restaurant.serviceFee} грн</strong>
          </div>
          <div className="summary-row">
            <span>Час роботи</span>
            <strong>{restaurant.workingHours}</strong>
          </div>
          <hr
            style={{
              border: 0,
              borderTop: '1px solid #e5e7eb',
              margin: '12px 0',
            }}
          />
          <h3 style={{ marginBottom: '8px' }}>Відгуки про ресторан</h3>
          {restaurantReviews.length === 0 ? (
            <p style={{ color: '#6b7280' }}>Поки що немає відгуків.</p>
          ) : (
            <div className="order-history">
              {restaurantReviews.slice(0, 3).map((review) => (
                <article key={review.id} className="order-card">
                  <div className="order-row">
                    <div>
                      <strong>{review.rating}/5</strong>
                      <p>{review.comment ?? 'Без коментаря'}</p>
                    </div>
                    <span className="tag">#{review.orderId.slice(0, 8)}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </aside>
      </section>

      <div className="category-tabs">
        {categories.map((item) => (
          <button
            key={item}
            type="button"
            className={`tab ${item === category ? 'active' : ''}`}
            onClick={() => setCategory(item)}
          >
            {item}
          </button>
        ))}
      </div>

      {addedDishId ? <InlineSuccess text="Додано в кошик." /> : null}

      {visible.length === 0 ? (
        <EmptyBox text="У цьому ресторані поки немає страв." />
      ) : (
        <section className="grid dish-grid">
          {visible.map((dish) => (
            <article key={dish.id} className="dish-card">
              <img
                src={dish.image}
                alt={dish.name}
                onError={(event) =>
                  applyImageFallback(event, DISH_IMAGE_FALLBACK)
                }
              />
              <div className="dish-info">
                <div>
                  <h3>{dish.name}</h3>
                  <p>{dish.description}</p>
                </div>
                <div className="dish-meta">
                  <span className="price">{dish.price} грн</span>
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={
                      dish.status === 'UNAVAILABLE' || dish.status === 'HIDDEN'
                    }
                    onClick={() => {
                      addToCart({
                        ...dish,
                        restaurantServiceFee: restaurant.serviceFee,
                      })
                      setAddedDishId(dish.id)
                      setTimeout(
                        () =>
                          setAddedDishId((current) =>
                            current === dish.id ? null : current,
                          ),
                        1200,
                      )
                    }}
                  >
                    {addedDishId === dish.id ? 'Додано в кошик' : 'Додати'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}
    </main>
  )
}

function CustomerCartPage() {
  const { cart, cartSubtotal, changeCartQty, removeFromCart } = useApp()

  return (
    <main className="page container">
      <div className="section-head">
        <div>
          <h2>Кошик</h2>
          <p>Перед оформленням перевірте склад і кількість.</p>
        </div>
      </div>

      <section className="cart-layout">
        <div className="cart-list">
          {cart.length === 0 ? (
            <EmptyBox text="Кошик порожній" />
          ) : (
            cart.map((item) => (
              <article key={item.id} className="cart-item">
                <img
                  src={item.image}
                  alt={item.name}
                  onError={(event) =>
                    applyImageFallback(event, DISH_IMAGE_FALLBACK)
                  }
                />
                <div>
                  <h3>{item.name}</h3>
                  <p>{item.price} грн за порцію</p>
                  <div className="qty">
                    <button
                      type="button"
                      onClick={() => changeCartQty(item.id, -1)}
                    >
                      -
                    </button>
                    <strong>{item.qty}</strong>
                    <button
                      type="button"
                      onClick={() => changeCartQty(item.id, 1)}
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    className="ghost-button cart-remove"
                    onClick={() => removeFromCart(item.id)}
                  >
                    Видалити
                  </button>
                </div>
                <strong className="price">{item.qty * item.price} грн</strong>
              </article>
            ))
          )}
        </div>

        <OrderSummary
          subtotal={cartSubtotal}
          cart={cart}
          cta="Перейти до оформлення"
          linkTo="/customer/checkout"
        />
      </section>
    </main>
  )
}

function OrderSummary({
  subtotal,
  cart,
  cta,
  linkTo,
}: {
  subtotal: number
  cart: Array<{ restaurantId: string; restaurantServiceFee?: number }>
  cta: string
  linkTo: string
}) {
  const { delivery, service, total } = calculateOrderFees(subtotal, cart)

  return (
    <aside className="panel">
      <h2>Підсумок</h2>
      <div className="summary-row">
        <span>Страви</span>
        <strong>{formatMoney(subtotal)} грн</strong>
      </div>
      <div className="summary-row">
        <span>Доставка</span>
        <strong>{formatMoney(delivery)} грн</strong>
      </div>
      <div className="summary-row">
        <span>Сервіс</span>
        <strong>{formatMoney(service)} грн</strong>
      </div>
      <div className="summary-row total">
        <span>Разом</span>
        <span>{formatMoney(total)} грн</span>
      </div>
      <Link
        className={`primary-button link-button ${total === 0 ? 'disabled' : ''}`}
        to={linkTo}
      >
        {cta}
      </Link>
    </aside>
  )
}

function CheckoutPage() {
  const navigate = useNavigate()
  const {
    cart,
    cartSubtotal,
    clearCart,
    removeRestaurantFromCart,
    user,
    isGuest,
  } = useApp()
  const pendingRestaurant = useRef<string | null>(null)
  const [quote, setQuote] = useState<
    (CheckoutQuote & { restaurantId: string }) | null
  >(null)
  const confirmedQuotes = useRef<Record<string, number>>({})
  const confirmedCatalogVersions = useRef<Record<string, number>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [source, setSource] = useState<'api' | 'fallback' | null>(null)
  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([])
  const [form, setForm] = useState({
    customerName: '',
    customerPhone: formatUaPhoneForDisplay(
      user?.phone ?? UA_PHONE_MASK_TEMPLATE,
    ),
    address: '',
    customerAddressId: '',
    paymentMethod: 'CARD_ONLINE' as PaymentMethod,
  })

  useEffect(() => {
    let active = true

    const bootstrap = async () => {
      try {
        const profile = await getCustomerProfile()
        if (!active) return
        setForm((prev) => ({
          ...prev,
          customerName: profile.displayName ?? '',
        }))
      } catch {
        try {
          await createCustomerProfile()
        } catch {
          // ignore if already exists or forbidden
        }
      }

      try {
        const addresses = await getCustomerAddresses()
        if (!active) return
        setSavedAddresses(addresses)
      } catch {
        // ignore
      }
    }

    void bootstrap()
    return () => {
      active = false
    }
  }, [])

  const submitOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (cart.length === 0) {
      return
    }

    if (!UA_PHONE_MASK_REGEX.test(form.customerPhone.trim())) {
      setError('Некоректний номер телефону. Формат: +38 (0XX) XXX-XX-XX')
      return
    }

    if (!form.address.trim()) {
      setError('Вкажіть адресу доставки.')
      return
    }

    setLoading(true)
    setError(null)
    try {
      const groupedByRestaurant = cart.reduce<Record<string, typeof cart>>(
        (acc, item) => {
          if (!acc[item.restaurantId]) acc[item.restaurantId] = []
          acc[item.restaurantId].push(item)
          return acc
        },
        {},
      )

      let overallSource: 'api' | 'fallback' = 'api'
      const completedKeys = new Map<string, [string, string]>()
      await submitCheckoutGroups(
        Object.entries(groupedByRestaurant),
        async ([restaurantId, items]) => {
          pendingRestaurant.current = restaurantId
          const catalogVersion =
            confirmedCatalogVersions.current[restaurantId] ??
            cartCatalogVersion(items)
          if (catalogVersion === null) {
            const refreshed = quoteCurrentMenu(
              restaurantId,
              items,
              await getRestaurantMenu(restaurantId),
            )
            setQuote({ restaurantId, ...refreshed })
            throw new Error(
              'Меню кошика потребує перевірки. Перегляньте актуальні позиції й підтвердьте їх.',
            )
          }
          const expectedTotal =
            confirmedQuotes.current[restaurantId] ??
            (items.reduce(
              (sum, item) => sum + Math.round(item.price * 100) * item.qty,
              0,
            ) +
              DELIVERY_FEE_UAH * 100 +
              getRestaurantServiceFee(restaurantId) * 100) /
              100
          const fingerprint = JSON.stringify({
            restaurantId,
            items: items.map((item) => [item.id, item.qty, item.price]),
            address: form.address,
            recipientName: form.customerName,
            recipientPhone: form.customerPhone,
            paymentMethod: form.paymentMethod,
            expectedTotal,
            catalogVersion,
          })
          const groupKey = checkoutKey(fingerprint)
          const response = await createOrder({
            restaurantId,
            catalogVersion,
            expectedTotal,
            checkoutKey: groupKey,
            recipientName: form.customerName,
            recipientPhone: form.customerPhone,
            paymentMethod: form.paymentMethod,
            customerAddressId: form.customerAddressId || undefined,
            deliveryAddressText: form.address,
            customerComment: '',
            items: items.map((item) => ({
              menuItemId: item.id,
              quantity: item.qty,
            })),
          })

          if (form.paymentMethod === 'CARD_ONLINE' && response.source === 'api')
            await createPayment(response.data.id)
          completedKeys.set(restaurantId, [fingerprint, groupKey])
          if (response.source === 'fallback') {
            overallSource = 'fallback'
          }
        },
        ([restaurantId]) => {
          removeRestaurantFromCart(restaurantId)
          const completed = completedKeys.get(restaurantId)
          if (completed) retireCheckoutKey(...completed)
        },
      )

      setSource(overallSource)
      clearCart()
      navigate('/customer/status')
    } catch (submitError) {
      if (submitError instanceof ApiError && submitError.status === 409) {
        const payload = submitError.payload as {
          error?: {
            code?: string
            details?: { quote?: CheckoutQuote }
          }
        }
        const next = payload?.error?.details?.quote
        if (
          next &&
          Number.isFinite(next.totalPrice) &&
          Number.isSafeInteger(next.catalogVersion) &&
          next.catalogVersion >= 0
        ) {
          const restaurantId = pendingRestaurant.current
          if (restaurantId) setQuote({ restaurantId, ...next })
        }
      }
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Не вдалося оформити замовлення.',
      )
    } finally {
      setLoading(false)
    }
  }

  if (isGuest) {
    return (
      <main className="page container">
        <div className="section-head">
          <div>
            <h2>Оформлення замовлення</h2>
            <p>Для створення замовлення потрібен вхід або реєстрація.</p>
          </div>
        </div>
        <div className="panel form-grid">
          <div className="empty-note">
            Гість може переглядати меню і додавати в кошик, але не оформлювати
            замовлення.
          </div>
          <button
            className="primary-button"
            type="button"
            onClick={() => navigate('/auth')}
          >
            Увійти або зареєструватися
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="page container">
      <div className="section-head">
        <div>
          <h2>Оформлення замовлення</h2>
          <p>Перевірте дані перед підтвердженням замовлення.</p>
        </div>
        {source ? <SourceBadge source={source} /> : null}
      </div>

      <section className="checkout-layout">
        {quote ? (
          <div className="panel" role="alert">
            <p>
              Меню оновлено. Актуальна сума: {formatMoney(quote.totalPrice)}{' '}
              грн. Перевірте позиції перед повторним оформленням.
            </p>
            <ul>
              {quote.items.map((item) => (
                <li key={item.menuItemId}>
                  {item.name} × {item.quantity}: {formatMoney(item.price)} грн
                  за порцію
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="secondary-button"
              disabled={loading}
              onClick={() => {
                confirmedQuotes.current = {
                  ...confirmedQuotes.current,
                  [quote.restaurantId]: quote.totalPrice,
                }
                confirmedCatalogVersions.current = {
                  ...confirmedCatalogVersions.current,
                  [quote.restaurantId]: quote.catalogVersion,
                }
                setQuote(null)
                setError(null)
              }}
            >
              Погоджую актуальне меню і суму
            </button>
          </div>
        ) : null}
        <form
          className="panel form-grid"
          onSubmit={(event) => void submitOrder(event)}
        >
          <label className="form-group">
            <span>Ім'я</span>
            <input
              className="field"
              value={form.customerName}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  customerName: event.target.value,
                }))
              }
              onInvalid={setRequiredFieldValidityUa}
              onInput={clearFieldValidity}
              required
            />
          </label>
          <label className="form-group">
            <span>Телефон</span>
            <input
              className="field"
              type="tel"
              placeholder={UA_PHONE_MASK_TEMPLATE}
              pattern="\+38 \(0\d{2}\) \d{3}-\d{2}-\d{2}"
              value={form.customerPhone}
              onChange={(event) => {
                const input = event.currentTarget
                const formatted = formatUaPhoneForDisplay(input.value)
                setForm((prev) => ({
                  ...prev,
                  customerPhone: formatted,
                }))
                const caretPosition = getUaPhoneCaretPosition(formatted)
                window.setTimeout(() => {
                  input.setSelectionRange(caretPosition, caretPosition)
                }, 0)
              }}
              onFocus={(event) =>
                placePhoneCaretAtFirstPlaceholder(event.currentTarget)
              }
              onClick={(event) =>
                placePhoneCaretAtFirstPlaceholder(event.currentTarget)
              }
              onInvalid={setUaPhoneValidity}
              onInput={clearFieldValidity}
              required
            />
          </label>
          <label className="form-group">
            <span>Збережена адреса (необов?язково)</span>
            <select
              className="field"
              value={form.customerAddressId}
              onChange={(event) => {
                const selectedId = event.target.value
                const selectedAddress = savedAddresses.find(
                  (item) => item.id === selectedId,
                )
                if (!selectedAddress) {
                  setForm((prev) => ({
                    ...prev,
                    customerAddressId: '',
                    address: '',
                  }))
                  return
                }
                setForm((prev) => ({
                  ...prev,
                  customerAddressId: selectedAddress.id,
                  address: formatAddressLine(selectedAddress),
                }))
              }}
            >
              <option value="">Оберіть адресу зі списку</option>
              {savedAddresses.map((address) => (
                <option key={address.id} value={address.id}>
                  {formatAddressLine(address)}
                </option>
              ))}
            </select>
          </label>
          <label className="form-group">
            <span>Нова або уточнена адреса доставки</span>
            <input
              className="field"
              placeholder="Наприклад: Київ, вул. Хрещатик, 10"
              value={form.address}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  address: event.target.value,
                  customerAddressId: '',
                }))
              }
              onInvalid={setRequiredFieldValidityUa}
              onInput={clearFieldValidity}
              required
            />
          </label>

          <div className="form-group">
            <span>Оплата</span>
            <div className="payment-options">
              <label className="payment-option">
                <input
                  type="radio"
                  name="payment"
                  checked={form.paymentMethod === 'CARD_ONLINE'}
                  onChange={() =>
                    setForm((prev) => ({
                      ...prev,
                      paymentMethod: 'CARD_ONLINE',
                    }))
                  }
                />
                Карткою онлайн
              </label>
              <label className="payment-option">
                <input
                  type="radio"
                  name="payment"
                  checked={form.paymentMethod === 'CASH_ON_DELIVERY'}
                  onChange={() =>
                    setForm((prev) => ({
                      ...prev,
                      paymentMethod: 'CASH_ON_DELIVERY',
                    }))
                  }
                />
                Готівкою кур'єру
              </label>
            </div>
          </div>

          {error ? <InlineError text={error} /> : null}

          <button
            className="primary-button"
            type="submit"
            disabled={loading || cart.length === 0}
          >
            {loading ? 'Оформлюємо...' : 'Замовити'}
          </button>
        </form>

        <OrderSummary
          subtotal={cartSubtotal}
          cart={cart}
          cta="Перевірити кошик"
          linkTo="/customer/cart"
        />
      </section>
    </main>
  )
}

function StatusPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [courierLocation, setCourierLocation] = useState<{
    latitude: number
    longitude: number
  } | null>(null)
  const [source, setSource] = useState<'api' | 'fallback' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [problemType, setProblemType] = useState<
    | 'COURIER_DELAY'
    | 'WRONG_ADDRESS'
    | 'DAMAGED_ORDER'
    | 'MISSING_ITEMS'
    | 'OTHER'
  >('OTHER')
  const [problemDescription, setProblemDescription] = useState('')
  const [problemPending, setProblemPending] = useState(false)
  const [problemResult, setProblemResult] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    const load = async (silent = false) => {
      if (!silent) {
        setLoading(true)
      }
      setError(null)
      try {
        const response = await getOrdersMe()
        if (!active) return
        setOrders(response.data)
        setSource(response.source)

        const currentOrder =
          response.data.find(
            (item) =>
              !['DELIVERED', 'CANCELLED', 'REJECTED_BY_RESTAURANT'].includes(
                item.status,
              ),
          ) ?? response.data[0]
        if (currentOrder) {
          const canShowCourierLocation = [
            'ASSIGNED_TO_COURIER',
            'PICKED_UP',
            'DELIVERING',
            'DELIVERED',
          ].includes(currentOrder.status)
          if (!canShowCourierLocation) {
            setCourierLocation(null)
          } else {
            try {
              const delivery = await getDeliveryDetails(currentOrder.id)
              if (!active) return
              setCourierLocation(delivery.courierLocation)
            } catch {
              if (!active) return
              setCourierLocation(null)
            }
          }
        } else {
          setCourierLocation(null)
        }
      } catch (loadError) {
        if (!active) return
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Не вдалося завантажити статус.',
        )
      } finally {
        if (active && !silent) setLoading(false)
      }
    }

    void load()
    const intervalId = window.setInterval(() => {
      const activeTag = document.activeElement?.tagName?.toUpperCase() ?? ''
      if (
        activeTag === 'INPUT' ||
        activeTag === 'SELECT' ||
        activeTag === 'TEXTAREA' ||
        activeTag === 'BUTTON'
      ) {
        return
      }
      void load(true)
    }, 7000)

    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [])

  if (loading) return <LoadingBox text="Оновлюємо статус замовлення..." />
  if (error) return <ErrorBox text={error} />

  const order =
    orders.find(
      (item) =>
        !['DELIVERED', 'CANCELLED', 'REJECTED_BY_RESTAURANT'].includes(
          item.status,
        ),
    ) ?? orders[0]
  if (!order) return <EmptyBox text="Замовлень поки немає." />
  const deliveredOrders = orders.filter((item) => item.status === 'DELIVERED')

  const steps: Array<{ key: OrderStatus; label: string }> = [
    { key: 'CREATED', label: 'Створено' },
    { key: 'ACCEPTED_BY_RESTAURANT', label: 'Прийнято' },
    { key: 'PREPARING', label: 'Готується' },
    { key: 'READY_FOR_PICKUP', label: 'Готове до видачі' },
    { key: 'DELIVERING', label: 'В дорозі' },
    { key: 'DELIVERED', label: 'Доставлено' },
  ]

  const activeIndexByStatus: Record<OrderStatus, number> = {
    CREATED: 0,
    ACCEPTED_BY_RESTAURANT: 1,
    REJECTED_BY_RESTAURANT: 0,
    PREPARING: 2,
    READY_FOR_PICKUP: 3,
    ASSIGNED_TO_COURIER: 4,
    PICKED_UP: 4,
    DELIVERING: 4,
    DELIVERED: 5,
    CANCELLED: 0,
    PROBLEM: 0,
  }

  const activeIndex = activeIndexByStatus[order.status] ?? 0
  const canReportProblem = order.status !== 'CANCELLED'

  const submitProblem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!problemDescription.trim()) {
      setProblemResult('Опишіть проблему перед надсиланням.')
      return
    }

    setProblemPending(true)
    setProblemResult(null)
    try {
      await reportDeliveryProblem(order.id, {
        type: problemType,
        description: problemDescription.trim(),
      })
      setProblemDescription('')
      setProblemResult('Проблему зафіксовано. Адміністратор отримає звернення.')
    } catch (problemError) {
      setProblemResult(
        problemError instanceof Error
          ? problemError.message
          : 'Не вдалося надіслати звернення.',
      )
    } finally {
      setProblemPending(false)
    }
  }

  return (
    <main className="page container">
      <section className="status-shell panel">
        <div className="status-head">
          <span className="eyebrow">Замовлення #{order.publicCode}</span>
          {source ? <SourceBadge source={source} /> : null}
        </div>
        <h1>Статус: {orderStatusLabel[order.status]}</h1>
        <p className="lead">
          Ресторан: {order.restaurantName}. Сума: {formatMoney(order.total)}{' '}
          грн.
        </p>

        <div className="map-preview">
          {courierLocation ? (
            <iframe
              title="Локація кур'єра"
              src={`https://maps.google.com/maps?q=${courierLocation.latitude},${courierLocation.longitude}&z=15&output=embed`}
              style={{
                width: '100%',
                height: '100%',
                border: 0,
                borderRadius: '14px',
              }}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          ) : (
            <div className="map-pin">+</div>
          )}
        </div>
        {courierLocation ? (
          <div
            className="actions-row"
            style={{ marginTop: '-6px', justifyContent: 'space-between' }}
          >
            <p className="lead">
              Локація курʼєра: {courierLocation.latitude.toFixed(5)},{' '}
              {courierLocation.longitude.toFixed(5)}
            </p>
            <a
              className="secondary-button"
              href={`https://www.google.com/maps?q=${courierLocation.latitude},${courierLocation.longitude}`}
              target="_blank"
              rel="noreferrer"
            >
              Відкрити в Google Maps
            </a>
          </div>
        ) : (
          <p className="lead" style={{ marginTop: '-6px' }}>
            Локація курʼєра зʼявиться після натискання курʼєром кнопки «Оновити
            локацію».
          </p>
        )}

        <div className="progress">
          {steps.map((step, index) => (
            <div
              key={step.key}
              className={`step ${activeIndex > index ? 'done' : ''} ${activeIndex === index ? 'active' : ''}`}
            >
              <div className="step-dot">
                {activeIndex > index ? '✓' : index + 1}
              </div>
              <span>{step.label}</span>
            </div>
          ))}
        </div>

        {order.status === 'DELIVERED' ? (
          <>
            <p className="lead" style={{ marginTop: '12px' }}>
              Замовлення успішно доставлено.
            </p>
            <div className="actions-row status-finish-actions">
              <Link className="secondary-button" to="/customer/restaurants">
                Замовити ще
              </Link>
              <Link className="secondary-button" to="/customer/reviews">
                Залишити відгук
              </Link>
            </div>
          </>
        ) : null}

        {deliveredOrders.length > 0 ? (
          <div className="panel" style={{ marginTop: '12px' }}>
            <h3>Доставлені замовлення</h3>
            <div className="order-history">
              {deliveredOrders.slice(0, 5).map((deliveredOrder) => (
                <article key={deliveredOrder.id} className="order-card">
                  <div className="order-row">
                    <div>
                      <strong>#{deliveredOrder.publicCode}</strong>
                      <p>{deliveredOrder.restaurantName}</p>
                    </div>
                    <Link className="secondary-button" to="/customer/reviews">
                      Відгук
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : null}

        {canReportProblem ? (
          <form
            className="panel form-grid"
            style={{ marginTop: '12px' }}
            onSubmit={(event) => void submitProblem(event)}
          >
            <h3>Проблема з доставкою</h3>
            <label className="form-group">
              <span>Тип проблеми</span>
              <select
                className="field"
                value={problemType}
                onChange={(event) =>
                  setProblemType(event.target.value as typeof problemType)
                }
              >
                <option value="COURIER_DELAY">Кур'єр запізнюється</option>
                <option value="WRONG_ADDRESS">Неправильна адреса</option>
                <option value="MISSING_ITEMS">Не вистачає позицій</option>
                <option value="DAMAGED_ORDER">Пошкоджене замовлення</option>
                <option value="OTHER">Інше</option>
              </select>
            </label>
            <label className="form-group">
              <span>Опис</span>
              <input
                className="field"
                value={problemDescription}
                onChange={(event) => setProblemDescription(event.target.value)}
                placeholder="Коротко опишіть ситуацію"
                required
              />
            </label>
            {problemResult ? <InlineSuccess text={problemResult} /> : null}
            <button
              className="secondary-button"
              type="submit"
              disabled={problemPending}
            >
              {problemPending ? 'Надсилаємо...' : 'Повідомити про проблему'}
            </button>
          </form>
        ) : null}
      </section>
    </main>
  )
}

function ProfilePage() {
  const [profileName, setProfileName] = useState('Користувач')
  const [profileNameInput, setProfileNameInput] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileSaveMessage, setProfileSaveMessage] = useState<string | null>(
    null,
  )
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null)
  const [addresses, setAddresses] = useState<string[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const nameDirty = useRef(false)
  const detailsDialog = useRef<HTMLDialogElement>(null)
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [source, setSource] = useState<'api' | 'fallback' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    const load = async (silent = false) => {
      if (!silent) {
        setLoading(true)
      }
      setError(null)
      try {
        const [profile, customerAddresses, customerOrders] = await Promise.all([
          getCustomerProfile().catch(async () => {
            await createCustomerProfile()
            return getCustomerProfile()
          }),
          getCustomerAddresses().catch(() => []),
          getOrdersMe(),
        ])

        if (!active) return
        const nextName = profile.displayName?.trim() || 'Користувач'
        setProfileName(nextName)
        if (!nameDirty.current) setProfileNameInput(nextName)
        setAddresses(
          customerAddresses.map((address) => formatAddressLine(address)),
        )
        setOrders(customerOrders.data)
        setSource(customerOrders.source)
      } catch (loadError) {
        if (!active) return
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Не вдалося завантажити профіль.',
        )
      } finally {
        if (active && !silent) setLoading(false)
      }
    }

    void load()
    const intervalId = window.setInterval(() => {
      void load(true)
    }, 5000)

    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [])

  useEffect(() => {
    const dialog = detailsDialog.current
    if (selectedOrder && dialog && !dialog.open) dialog.showModal()
    else if (!selectedOrder && dialog?.open) dialog.close()
  }, [selectedOrder])

  if (loading) return <LoadingBox text="Завантажуємо профіль..." />
  if (error) return <ErrorBox text={error} />

  const saveProfileName = async () => {
    const trimmed = profileNameInput.trim()
    if (!trimmed) {
      setProfileSaveError('Вкажіть ім?я.')
      setProfileSaveMessage(null)
      return
    }

    setSavingProfile(true)
    setProfileSaveError(null)
    setProfileSaveMessage(null)
    try {
      await updateCustomerProfile({ displayName: trimmed })
      setProfileName(trimmed)
      nameDirty.current = false
      setProfileSaveMessage("Ім'я оновлено.")
    } catch (saveError) {
      setProfileSaveError(
        saveError instanceof Error
          ? saveError.message
          : "Не вдалося зберегти ім'я.",
      )
    } finally {
      setSavingProfile(false)
    }
  }

  return (
    <main className="page container">
      <div className="section-head">
        <div>
          <h2>Профіль користувача</h2>
          <p>Ваш профіль, адреси доставки та історія замовлень.</p>
        </div>
        {source ? <SourceBadge source={source} /> : null}
      </div>

      <dialog
        className="panel"
        ref={detailsDialog}
        onCancel={() => setSelectedOrder(null)}
        aria-label="Деталі замовлення"
      >
        {selectedOrder ? (
          <>
            <h3>
              #{selectedOrder.publicCode} · {selectedOrder.restaurantName}
            </h3>
            <p>
              {selectedOrder.address} · {formatMoney(selectedOrder.total)} грн
            </p>
            {selectedOrder.items.map((item) => (
              <p key={item.dishId}>
                {item.name} × {item.qty}
              </p>
            ))}
            {selectedOrder.status === 'DELIVERED' ? (
              <Link to={`/customer/reviews?orderId=${selectedOrder.id}`}>
                Залишити відгук
              </Link>
            ) : null}
            {selectedOrder.status === 'CREATED' ? (
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  void cancelCustomerOrder(selectedOrder.id)
                    .then(() => {
                      setSelectedOrder(null)
                      setOrders((rows) =>
                        rows.map((row) =>
                          row.id === selectedOrder.id
                            ? { ...row, status: 'CANCELLED' }
                            : row,
                        ),
                      )
                    })
                    .catch((error) => setProfileSaveError(String(error)))
                }}
              >
                Скасувати замовлення
              </button>
            ) : null}
            <button
              type="button"
              className="secondary-button"
              onClick={() => setSelectedOrder(null)}
            >
              Закрити
            </button>
          </>
        ) : null}
      </dialog>
      <section className="profile-layout">
        <div className="order-history">
          {orders.map((order) => (
            <article key={order.id} className="order-card">
              <div className="order-row">
                <div>
                  <h3>Замовлення #{order.publicCode}</h3>
                  <p>
                    {order.restaurantName} ·{' '}
                    {new Date(order.createdAt).toLocaleString('uk-UA')}
                  </p>
                </div>
                <div>
                  <strong>{formatMoney(order.total)} грн</strong>
                  <div className="tag">{orderStatusLabel[order.status]}</div>
                </div>
              </div>
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  void getOrderDetails(order.id)
                    .then(setSelectedOrder)
                    .catch((error) =>
                      setProfileSaveError(
                        error instanceof Error
                          ? error.message
                          : 'Не вдалося завантажити деталі',
                      ),
                    )
                }}
              >
                Деталі замовлення
              </button>
            </article>
          ))}

          {orders.length === 0 ? (
            <EmptyBox text="Історія замовлень поки порожня." />
          ) : null}
        </div>

        <aside className="panel profile-card">
          <div className="profile-row">
            <div className="avatar user-large">
              {profileName.slice(0, 1).toUpperCase()}
            </div>
            <span className="tag">Customer</span>
          </div>
          <div>
            <h2>{profileName}</h2>
            <p>Особистий кабінет</p>
          </div>
          <div className="form-grid">
            <label className="form-group">
              <span>Ім'я у профілі</span>
              <input
                className="field"
                value={profileNameInput}
                disabled={savingProfile}
                onChange={(event) => {
                  nameDirty.current = true
                  setProfileNameInput(event.target.value)
                }}
                placeholder="Введіть ваше ім?я"
              />
            </label>
            <button
              type="button"
              className="secondary-button"
              onClick={() => void saveProfileName()}
              disabled={savingProfile}
            >
              {savingProfile ? 'Зберігаємо...' : 'Зберегти ім?я'}
            </button>
            {profileSaveMessage ? (
              <InlineSuccess text={profileSaveMessage} />
            ) : null}
            {profileSaveError ? <InlineError text={profileSaveError} /> : null}
          </div>
          <div className="summary-row">
            <span>Адрес(и)</span>
            <strong>{addresses.length}</strong>
          </div>
          {addresses.slice(0, 2).map((address) => (
            <div key={address} className="summary-row">
              <span>Доставка</span>
              <strong>{address}</strong>
            </div>
          ))}
        </aside>
      </section>
    </main>
  )
}

function NotificationsPage() {
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [source, setSource] = useState<'api' | 'fallback' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [listResponse, countResponse] = await Promise.all([
        getNotifications(),
        getUnreadNotificationsCount(),
      ])
      setNotifications(listResponse.data)
      setUnreadCount(countResponse.count)
      setSource(
        listResponse.source === 'api' && countResponse.source === 'api'
          ? 'api'
          : 'fallback',
      )
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Не вдалося завантажити повідомлення.',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const markOne = async (id: string) => {
    try {
      await markNotificationAsRead(id)
      await load()
    } catch (markError) {
      setError(
        markError instanceof Error
          ? markError.message
          : 'Не вдалося позначити як прочитане.',
      )
    }
  }

  const markAll = async () => {
    try {
      await markAllNotificationsAsRead()
      await load()
    } catch (markError) {
      setError(
        markError instanceof Error
          ? markError.message
          : 'Не вдалося позначити всі як прочитані.',
      )
    }
  }

  return (
    <main className="page container">
      <div className="section-head">
        <div>
          <h2>Повідомлення</h2>
          <p>Оновлення по замовленнях і статусах.</p>
        </div>
        {source ? <SourceBadge source={source} /> : null}
      </div>

      {loading ? <LoadingBox text="Завантажуємо повідомлення..." /> : null}
      {error ? <ErrorBox text={error} /> : null}

      {!loading && !error ? (
        <section className="panel">
          <div className="order-row">
            <strong>Непрочитані: {unreadCount}</strong>
            <button
              type="button"
              className="secondary-button"
              onClick={() => void markAll()}
            >
              Позначити всі прочитаними
            </button>
          </div>

          <div className="order-history">
            {notifications.map((item) => (
              <article key={item.id} className="order-card">
                <div className="order-row">
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.body}</p>
                  </div>
                  <div className="actions-row">
                    <span className="tag">
                      {item.readAt ? 'Прочитано' : 'Нове'}
                    </span>
                    {!item.readAt ? (
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => void markOne(item.id)}
                      >
                        Прочитати
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            ))}
            {notifications.length === 0 ? (
              <EmptyBox text="Повідомлень поки немає." />
            ) : null}
          </div>
        </section>
      ) : null}
    </main>
  )
}

function ReviewsPage() {
  const [reviews, setReviews] = useState<AppReview[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [source, setSource] = useState<'api' | 'fallback' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedOrderId, setSelectedOrderId] = useState(
    () => new URLSearchParams(window.location.search).get('orderId') ?? '',
  )
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [target, setTarget] = useState<'RESTAURANT' | 'COURIER'>('RESTAURANT')

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [myReviews, myOrders] = await Promise.all([
        getMyReviews(),
        getOrdersMe(),
      ])
      setReviews(myReviews.data)
      setOrders(myOrders.data)
      setSource(
        myReviews.source === 'api' && myOrders.source === 'api'
          ? 'api'
          : 'fallback',
      )
      const deliveredOrders = myOrders.data.filter(
        (order) => order.status === 'DELIVERED',
      )
      if (!selectedOrderId && deliveredOrders.length > 0) {
        setSelectedOrderId(deliveredOrders[0].id)
      } else if (
        selectedOrderId &&
        !deliveredOrders.some((order) => order.id === selectedOrderId)
      ) {
        setSelectedOrderId(deliveredOrders[0]?.id ?? '')
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Не вдалося завантажити відгуки.',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const deliveredOrders = orders.filter((order) => order.status === 'DELIVERED')
  const selectedOrderAlreadyReviewed = reviews.some(
    (review) => review.orderId === selectedOrderId && review.target === target,
  )

  const submitReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedOrderId) return

    if (selectedOrderAlreadyReviewed) {
      setError('Відгук для цього замовлення і типу вже створено.')
      return
    }

    setError(null)
    try {
      const payload = {
        orderId: selectedOrderId,
        rating,
        comment: comment.trim() || undefined,
      }
      if (target === 'RESTAURANT') {
        await createRestaurantReview(payload)
      } else {
        await createCourierReview(payload)
      }
      setComment('')
      await load()
    } catch (submitError) {
      if (submitError instanceof ApiError && submitError.status === 409) {
        setError(
          'Відгук уже існує для цього замовлення. Оберіть інше замовлення або тип відгуку.',
        )
      } else {
        setError(
          submitError instanceof Error
            ? submitError.message
            : 'Не вдалося створити відгук.',
        )
      }
    }
  }

  return (
    <main className="page container">
      <div className="section-head">
        <div>
          <h2>Відгуки</h2>
          <p>Оцінка ресторану або кур'єра після замовлення.</p>
        </div>
        {source ? <SourceBadge source={source} /> : null}
      </div>

      {loading ? <LoadingBox text="Завантажуємо відгуки..." /> : null}
      {error ? <ErrorBox text={error} /> : null}

      {!loading ? (
        <section className="dashboard-grid">
          <form
            className="panel form-grid"
            onSubmit={(event) => void submitReview(event)}
          >
            <h3>Залишити відгук</h3>
            {deliveredOrders.length === 0 ? (
              <InlineError text="Доступних доставлених замовлень для відгуку поки немає." />
            ) : null}
            <label className="form-group">
              <span>Замовлення</span>
              <select
                className="field"
                value={selectedOrderId}
                onChange={(event) => setSelectedOrderId(event.target.value)}
              >
                {deliveredOrders.map((order) => (
                  <option key={order.id} value={order.id}>
                    #{order.publicCode} - {order.restaurantName}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-group">
              <span>Кому</span>
              <select
                className="field"
                value={target}
                onChange={(event) =>
                  setTarget(event.target.value as 'RESTAURANT' | 'COURIER')
                }
              >
                <option value="RESTAURANT">Ресторан</option>
                <option value="COURIER">Кур'єр</option>
              </select>
            </label>
            <label className="form-group">
              <span>Оцінка (1-5)</span>
              <input
                className="field"
                type="number"
                min={1}
                max={5}
                value={rating}
                onChange={(event) => setRating(Number(event.target.value) || 5)}
              />
            </label>
            <label className="form-group">
              <span>Коментар</span>
              <input
                className="field"
                maxLength={1000}
                value={comment}
                onChange={(event) => setComment(event.target.value)}
              />
            </label>
            <button
              className="primary-button"
              type="submit"
              disabled={!selectedOrderId || selectedOrderAlreadyReviewed}
            >
              {selectedOrderAlreadyReviewed
                ? 'Відгук вже створено'
                : 'Надіслати відгук'}
            </button>
          </form>

          <div className="panel">
            <h3>Мої відгуки</h3>
            <div className="order-history">
              {reviews.map((review) => (
                <article key={review.id} className="order-card">
                  <div className="order-row">
                    <div>
                      <strong>
                        {review.target === 'RESTAURANT' ? 'Ресторан' : "Кур'єр"}{' '}
                        · {review.rating}/5
                      </strong>
                      <p>{review.comment ?? 'Без коментаря'}</p>
                    </div>
                    <span className="tag">#{review.orderId.slice(0, 8)}</span>
                  </div>
                </article>
              ))}
              {reviews.length === 0 ? (
                <EmptyBox text="Відгуків поки немає." />
              ) : null}
            </div>
          </div>
        </section>
      ) : null}
    </main>
  )
}

function MessagesPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [selectedConversation, setSelectedConversation] =
    useState<Conversation | null>(null)
  const [messages, setMessages] = useState<ConversationMessage[]>([])
  const [draft, setDraft] = useState('')
  const [source, setSource] = useState<'api' | 'fallback' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [ordersResponse, conversationsResponse] = await Promise.all([
        getOrdersMe(),
        getMyConversations(),
      ])
      setOrders(ordersResponse.data)
      setConversations(conversationsResponse.data)
      setSource(
        ordersResponse.source === 'api' &&
          conversationsResponse.source === 'api'
          ? 'api'
          : 'fallback',
      )
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Не вдалося завантажити чати.',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const openByOrder = async (orderId: string) => {
    setError(null)
    try {
      const conversation = await getOrCreateOrderConversation(orderId)
      setSelectedConversation(conversation)
      const thread = await getConversationMessages(conversation.id)
      setMessages(thread)
      await markConversationAsRead(conversation.id)
    } catch (openError) {
      setError(
        openError instanceof Error
          ? openError.message
          : 'Не вдалося відкрити чат.',
      )
    }
  }

  const send = async () => {
    if (!selectedConversation || !draft.trim()) return
    setError(null)
    try {
      await sendMessage(selectedConversation.id, draft.trim())
      setDraft('')
      const thread = await getConversationMessages(selectedConversation.id)
      setMessages(thread)
    } catch (sendError) {
      setError(
        sendError instanceof Error
          ? sendError.message
          : 'Не вдалося надіслати повідомлення.',
      )
    }
  }

  return (
    <main className="page container">
      <div className="section-head">
        <div>
          <h2>Чат по замовленнях</h2>
          <p>Зв'язок із рестораном або кур'єром.</p>
        </div>
        {source ? <SourceBadge source={source} /> : null}
      </div>

      {loading ? <LoadingBox text="Завантажуємо чати..." /> : null}
      {error ? <ErrorBox text={error} /> : null}

      {!loading && !error ? (
        <section className="dashboard-grid">
          <div className="panel">
            <h3>Замовлення для чату</h3>
            <p className="lead" style={{ marginBottom: '12px' }}>
              Активних діалогів: {conversations.length}
            </p>
            <div className="order-history">
              {orders.map((order) => (
                <article key={order.id} className="order-card">
                  <div className="order-row">
                    <div>
                      <strong>#{order.publicCode}</strong>
                      <p>{order.restaurantName}</p>
                    </div>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => void openByOrder(order.id)}
                    >
                      Відкрити чат
                    </button>
                  </div>
                </article>
              ))}
              {orders.length === 0 ? (
                <EmptyBox text="Замовлень для чату немає." />
              ) : null}
            </div>
          </div>

          <div className="panel">
            <h3>Повідомлення</h3>
            <div className="order-history">
              {messages.map((message) => (
                <article key={message.id} className="order-card">
                  <div className="order-row">
                    <span>{message.body}</span>
                    <span className="tag">
                      {new Date(message.createdAt).toLocaleTimeString('uk-UA')}
                    </span>
                  </div>
                </article>
              ))}
              {selectedConversation && messages.length === 0 ? (
                <EmptyBox text="Повідомлень поки немає." />
              ) : null}
              {!selectedConversation ? (
                <EmptyBox text="Оберіть замовлення, щоб відкрити чат." />
              ) : null}
            </div>
            {selectedConversation ? (
              <div className="actions-row" style={{ marginTop: '12px' }}>
                <input
                  className="field"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Введіть повідомлення"
                />
                <button
                  type="button"
                  className="primary-button compact"
                  onClick={() => void send()}
                >
                  Надіслати
                </button>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}
    </main>
  )
}

function PaymentsPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [paymentsByOrder, setPaymentsByOrder] = useState<
    Record<string, PaymentInfo | null>
  >({})
  const [source, setSource] = useState<'api' | 'fallback' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    setNotice(null)
    try {
      const ordersResponse = await getOrdersMe()
      setOrders(ordersResponse.data)
      setSource(ordersResponse.source)

      let hasPartialErrors = false
      const entries = await Promise.all(
        ordersResponse.data.map(async (order) => {
          try {
            const paymentResponse = await getPaymentByOrder(order.id)
            return [order.id, paymentResponse.data] as const
          } catch {
            hasPartialErrors = true
            return [order.id, null] as const
          }
        }),
      )
      const map: Record<string, PaymentInfo | null> = {}
      for (const [orderId, payment] of entries) {
        map[orderId] = payment
      }
      setPaymentsByOrder(map)
      if (hasPartialErrors) {
        setNotice('Частину платежів тимчасово не вдалося завантажити.')
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Не вдалося завантажити платежі.',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const initPayment = async (orderId: string) => {
    setError(null)
    try {
      await createPayment(
        orderId,
        checkoutKey(
          JSON.stringify({
            paymentRetry: true,
            orderId,
            attempts:
              paymentsByOrder[orderId]?.attempts?.map((a) => a.id) ?? [],
          }),
        ),
      )
      await load()
    } catch (paymentError) {
      setError(
        paymentError instanceof Error
          ? paymentError.message
          : 'Не вдалося створити платіж.',
      )
    }
  }

  return (
    <main className="page container">
      <div className="section-head">
        <div>
          <h2>Платежі</h2>
          <p>Перегляд і ініціалізація оплати для замовлень.</p>
        </div>
        {source ? <SourceBadge source={source} /> : null}
      </div>

      {loading ? <LoadingBox text="Завантажуємо платежі..." /> : null}
      {error ? <ErrorBox text={error} /> : null}
      {notice ? <EmptyBox text={notice} /> : null}

      {!loading ? (
        <section className="panel">
          <div className="order-history">
            {orders.map((order) => {
              const payment = paymentsByOrder[order.id] ?? null
              return (
                <article key={order.id} className="order-card">
                  {payment?.attempts?.map((attempt) => (
                    <p key={attempt.id}>
                      Спроба {attempt.id.slice(0, 8)}: {attempt.status} ·{' '}
                      {formatMoney(attempt.amount)} {attempt.currency}
                      {attempt.reconciliationRequired
                        ? ' · Потрібна звірка з провайдером; нову оплату не створено'
                        : null}
                      {attempt.refundPending
                        ? ' · Повернення очікує підтвердження'
                        : null}
                    </p>
                  ))}
                  <div className="order-row">
                    <div>
                      <strong>#{order.publicCode}</strong>
                      <p>
                        {formatMoney(order.total)} грн · {order.restaurantName}
                      </p>
                    </div>
                    <div className="actions-row">
                      {order.paymentMethod === 'CASH_ON_DELIVERY' ? (
                        <span className="tag">
                          Оплата готівкою при доставці
                        </span>
                      ) : payment ? (
                        <>
                          <span className="tag">{payment.status}</span>
                          <span className="tag">{payment.provider}</span>
                          {['FAILED', 'CANCELLED'].includes(payment.status) &&
                          order.status === 'CREATED' ? (
                            <button
                              type="button"
                              className="secondary-button"
                              onClick={() => {
                                void initPayment(order.id)
                              }}
                            >
                              Повторити оплату
                            </button>
                          ) : null}
                        </>
                      ) : (
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => void initPayment(order.id)}
                        >
                          Створити платіж
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
            {orders.length === 0 ? (
              <EmptyBox text="Замовлень поки немає." />
            ) : null}
          </div>
        </section>
      ) : null}
    </main>
  )
}

function ManagerDashboardPage() {
  const [managedRestaurants, setManagedRestaurants] = useState<
    Array<{ id: string; name: string }>
  >([])
  const [selectedRestaurant, setSelectedRestaurant] = useState('')
  const [orders, setOrders] = useState<Order[]>([])
  const [availableCouriers, setAvailableCouriers] = useState<
    Array<{ id: string; displayName: string | null }>
  >([])
  const [courierProfileIdByOrderId, setCourierProfileIdByOrderId] = useState<
    Record<string, string>
  >({})
  const [source, setSource] = useState<'api' | 'fallback' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadOrders = useCallback(
    async (silent = false, signal?: AbortSignal) => {
      if (!silent) {
        setLoading(true)
      }
      setError(null)
      try {
        const [response, managed] = await Promise.all([
          getOrdersRestaurant(selectedRestaurant || undefined),
          getManagedRestaurants(),
        ])
        if (signal?.aborted) return
        setManagedRestaurants(managed)
        setOrders(response.data)
        setSource(response.source)
        try {
          const couriers = await getAvailableCouriers()
          if (signal?.aborted) return
          setAvailableCouriers(
            couriers.map((item) => ({
              id: item.id,
              displayName: item.displayName,
            })),
          )
        } catch {
          if (signal?.aborted) return
          setAvailableCouriers([])
        }
      } catch (loadError) {
        if (signal?.aborted) return
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Не вдалося завантажити замовлення ресторану.',
        )
      } finally {
        if (!signal?.aborted && !silent) {
          setLoading(false)
        }
      }
    },
    [selectedRestaurant],
  )

  useEffect(() => {
    const controller = new AbortController()
    void loadOrders(false, controller.signal)
    const intervalId = window.setInterval(() => {
      const activeTag = document.activeElement?.tagName?.toUpperCase() ?? ''
      if (
        activeTag === 'INPUT' ||
        activeTag === 'SELECT' ||
        activeTag === 'TEXTAREA' ||
        activeTag === 'BUTTON'
      ) {
        return
      }
      void loadOrders(true, controller.signal)
    }, 10000)

    return () => {
      controller.abort()
      window.clearInterval(intervalId)
    }
  }, [loadOrders])

  const activeOrders = orders.filter(
    (order) =>
      !['DELIVERED', 'CANCELLED', 'REJECTED_BY_RESTAURANT'].includes(
        order.status,
      ),
  )
  const historyOrders = orders.filter((order) =>
    ['DELIVERED', 'CANCELLED', 'REJECTED_BY_RESTAURANT', 'PROBLEM'].includes(
      order.status,
    ),
  )
  const revenue = orders.reduce((sum, order) => sum + order.total, 0)
  const avgCheck = orders.length ? Math.round(revenue / orders.length) : 0
  const peakHour = (() => {
    const counts = orders.reduce<Record<string, number>>((acc, order) => {
      const date = new Date(order.createdAt)
      const hour = Number.isFinite(date.getTime()) ? date.getHours() : 18
      const label = `${String(hour).padStart(2, '0')}:00`
      acc[label] = (acc[label] ?? 0) + 1
      return acc
    }, {})
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]
    return top?.[0] ?? '18:00'
  })()
  const popularDishesLabel = (() => {
    const counts = orders
      .flatMap((order) => order.items)
      .reduce<Record<string, number>>((acc, item) => {
        const key = item.name.trim()
        if (!key) return acc
        acc[key] = (acc[key] ?? 0) + item.qty
        return acc
      }, {})
    const top = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name]) => name)

    if (top.length > 0) return top.join(', ')
    return (
      activeOrders[0]?.restaurantName ??
      orders[0]?.restaurantName ??
      'Немає даних'
    )
  })()
  const productivityLabel =
    activeOrders.length <= 2
      ? 'В межах KPI'
      : activeOrders.length <= 5
        ? 'Високе навантаження'
        : 'Пікове навантаження'

  const nextStatus = (status: OrderStatus): OrderStatus => {
    if (status === 'CREATED') return 'ACCEPTED_BY_RESTAURANT'
    if (status === 'ACCEPTED_BY_RESTAURANT') return 'PREPARING'
    if (status === 'PREPARING') return 'READY_FOR_PICKUP'
    return status
  }

  const promote = async (order: Order) => {
    const status = nextStatus(order.status)
    if (status === order.status) return

    try {
      await updateOrderStatus(order.id, { status })
      await loadOrders()
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : 'Не вдалося змінити статус.',
      )
    }
  }

  const assignToCourier = async (orderId: string) => {
    const courierProfileId = courierProfileIdByOrderId[orderId]?.trim()
    if (!courierProfileId) {
      setError("Вкажіть ID профілю кур'єра.")
      return
    }

    try {
      await assignCourier(orderId, courierProfileId)
      await loadOrders()
    } catch (assignError) {
      setError(
        assignError instanceof Error
          ? assignError.message
          : "Не вдалося призначити кур'єра.",
      )
    }
  }

  return (
    <main className="page container">
      <div className="section-head">
        <div>
          <h2>Кабінет менеджера ресторану</h2>
          <p>Прийом і обробка замовлень ресторану.</p>
        </div>
        {source ? <SourceBadge source={source} /> : null}
      </div>

      <label>
        Ресторан
        <select
          className="field"
          value={selectedRestaurant}
          onChange={(event) => setSelectedRestaurant(event.target.value)}
        >
          <option value="">Усі ресторани</option>
          {managedRestaurants.map((restaurant) => (
            <option key={restaurant.id} value={restaurant.id}>
              {restaurant.name}
            </option>
          ))}
        </select>
      </label>
      {loading ? (
        <LoadingBox text="Завантажуємо замовлення ресторану..." />
      ) : null}
      {error ? <ErrorBox text={error} /> : null}

      {!loading ? (
        <>
          <section className="stats-grid stats-grid-three">
            <StatCard title="Всього замовлень" value={String(orders.length)} />
            <StatCard title="Дохід" value={`${revenue} грн`} />
            <StatCard title="Середній чек" value={`${avgCheck} грн`} />
          </section>

          <section className="dashboard-grid">
            <div className="panel">
              <h3>Активні замовлення</h3>
              <div className="order-history">
                {activeOrders.map((order) => (
                  <article key={order.id} className="order-card">
                    <div className="order-row">
                      <div>
                        <strong>#{order.publicCode}</strong>
                        <p>
                          {order.customerName} · {formatMoney(order.total)} грн
                        </p>
                      </div>
                      <div className="actions-row">
                        <span className="tag">
                          {orderStatusLabel[order.status]}
                        </span>
                        {order.status === 'CREATED' ? (
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => {
                              void updateOrderStatus(order.id, {
                                status: 'REJECTED_BY_RESTAURANT',
                              })
                                .then(() => loadOrders())
                                .catch((error) => setError(String(error)))
                            }}
                          >
                            Відхилити
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => void promote(order)}
                          disabled={order.status === 'READY_FOR_PICKUP'}
                        >
                          Наступний статус
                        </button>
                      </div>
                    </div>
                    {order.status === 'READY_FOR_PICKUP' ? (
                      <div
                        className="actions-row"
                        style={{
                          marginTop: '10px',
                          justifyContent: 'flex-start',
                        }}
                      >
                        <select
                          className="field"
                          style={{ maxWidth: '330px' }}
                          value={courierProfileIdByOrderId[order.id] ?? ''}
                          onChange={(event) =>
                            setCourierProfileIdByOrderId((prev) => ({
                              ...prev,
                              [order.id]: event.target.value,
                            }))
                          }
                        >
                          <option value="">Оберіть кур'єра</option>
                          {availableCouriers.map((courier) => (
                            <option key={courier.id} value={courier.id}>
                              {courier.displayName
                                ? `${courier.displayName} (${courier.id.slice(0, 8)})`
                                : courier.id}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => void assignToCourier(order.id)}
                        >
                          Призначити кур'єра
                        </button>
                      </div>
                    ) : null}
                  </article>
                ))}
                {activeOrders.length === 0 ? (
                  <EmptyBox text="Немає активних замовлень." />
                ) : null}
              </div>
            </div>

            <div className="panel">
              <h3>Історія замовлень</h3>
              <div className="order-history">
                {historyOrders.map((order) => (
                  <article key={order.id} className="order-card">
                    <div className="order-row">
                      <div>
                        <strong>#{order.publicCode}</strong>
                        <p>
                          {order.customerName} · {formatMoney(order.total)} грн
                        </p>
                      </div>
                      <span className="tag">
                        {orderStatusLabel[order.status]}
                      </span>
                    </div>
                  </article>
                ))}
                {historyOrders.length === 0 ? (
                  <EmptyBox text="Історія поки порожня." />
                ) : null}
              </div>
            </div>

            <div className="panel">
              <h3>Аналітика</h3>
              <div className="summary-row">
                <span>Пікова година</span>
                <strong>{peakHour}</strong>
              </div>
              <div className="summary-row">
                <span>Популярні страви</span>
                <strong>{popularDishesLabel}</strong>
              </div>
              <div className="summary-row">
                <span>Продуктивність</span>
                <strong>{productivityLabel}</strong>
              </div>
            </div>
          </section>
        </>
      ) : null}
    </main>
  )
}

function CourierDashboardPage() {
  const { user } = useApp()
  const isAdminViewer = user?.role === 'ADMIN'
  const [orders, setOrders] = useState<Order[]>([])
  const [availableDeliveries, setAvailableDeliveries] = useState<Order[]>([])
  const [adminCouriersView, setAdminCouriersView] = useState<
    AdminCourierSummary[]
  >([])
  const [courierReviewsByOrderId, setCourierReviewsByOrderId] = useState<
    Record<string, AppReview[]>
  >({})
  const [courierReviews, setCourierReviews] = useState<AppReview[]>([])
  const [courierProfileId, setCourierProfileId] = useState<string>('')
  const [source, setSource] = useState<'api' | 'fallback' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [locationUpdatingOrderId, setLocationUpdatingOrderId] = useState<
    string | null
  >(null)

  const loadOrders = async (silent = false) => {
    if (!silent) {
      setLoading(true)
    }
    setError(null)
    try {
      if (isAdminViewer) {
        const couriersResponse = await getAdminCouriers()
        setAdminCouriersView(couriersResponse.data)
        setOrders([])
        setAvailableDeliveries([])
        setCourierProfileId('')
        setCourierReviews([])
        setCourierReviewsByOrderId({})
        setSource(couriersResponse.source)
        return
      }

      const response = await getOrdersCourier()
      setOrders(response.data)
      setAvailableDeliveries(await getAvailableDeliveries())
      setSource(response.source)

      try {
        const profile = await getMyCourierProfile()
        setCourierProfileId(profile.id)
        if (profile.id) {
          const reviewsResponse = await getCourierReviews(profile.id)
          const filteredReviews = reviewsResponse.data.filter(
            (item) => item.target === 'COURIER',
          )
          setCourierReviews(filteredReviews)
          const reviewMap = reviewsResponse.data
            .filter((item) => item.target === 'COURIER')
            .reduce<Record<string, AppReview[]>>((acc, item) => {
              const list = acc[item.orderId] ?? []
              list.push(item)
              acc[item.orderId] = list
              return acc
            }, {})
          setCourierReviewsByOrderId(reviewMap)
        } else {
          setCourierProfileId('')
          setCourierReviews([])
          setCourierReviewsByOrderId({})
        }
      } catch {
        setCourierProfileId('')
        setCourierReviews([])
        setCourierReviewsByOrderId({})
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Не вдалося завантажити замовлення кур'єра.",
      )
    } finally {
      if (!silent) {
        setLoading(false)
      }
    }
  }

  useEffect(() => {
    void loadOrders()
    const intervalId = window.setInterval(() => {
      const activeTag = document.activeElement?.tagName?.toUpperCase() ?? ''
      if (
        activeTag === 'INPUT' ||
        activeTag === 'SELECT' ||
        activeTag === 'TEXTAREA' ||
        activeTag === 'BUTTON'
      ) {
        return
      }
      void loadOrders(true)
    }, 10000)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [isAdminViewer])

  const mine = orders.filter((order) =>
    ['ASSIGNED_TO_COURIER', 'PICKED_UP', 'DELIVERING', 'PROBLEM'].includes(
      order.status,
    ),
  )
  const history = orders.filter((order) => order.status === 'DELIVERED')

  const startDeliveryFlow = async (orderId: string) => {
    try {
      await updateOrderStatus(orderId, { status: 'DELIVERING' })
      await loadOrders()
    } catch (flowError) {
      setError(
        flowError instanceof Error
          ? flowError.message
          : 'Не вдалося розпочати доставку.',
      )
    }
  }

  const markDelivered = async (orderId: string) => {
    try {
      await updateOrderStatus(orderId, { status: 'DELIVERED' })
      await loadOrders()
    } catch (deliverError) {
      setError(
        deliverError instanceof Error
          ? deliverError.message
          : 'Не вдалося оновити статус.',
      )
    }
  }

  const updateLocation = async (orderId: string) => {
    if (!navigator.geolocation) {
      setError('Браузер не підтримує геолокацію.')
      return
    }

    setLocationUpdatingOrderId(orderId)
    setError(null)

    const position = await new Promise<GeolocationPosition>(
      (resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 8000,
        })
      },
    ).catch(() => null)

    if (!position) {
      setLocationUpdatingOrderId(null)
      setError(
        'Не вдалося отримати геолокацію. Дозвольте доступ до локації у браузері.',
      )
      return
    }

    try {
      await updateCourierDeliveryLocation(orderId, {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      })
    } catch (locationError) {
      setError(
        locationError instanceof Error
          ? locationError.message
          : 'Не вдалося оновити локацію.',
      )
    } finally {
      setLocationUpdatingOrderId(null)
    }
  }

  return (
    <main className="page container">
      <div className="section-head">
        <div>
          <h2>Кабінет кур'єра</h2>
          <p>Доступні замовлення і контроль доставки.</p>
        </div>
        {source ? <SourceBadge source={source} /> : null}
      </div>

      {loading ? <LoadingBox text="Завантажуємо замовлення..." /> : null}
      {error ? <ErrorBox text={error} /> : null}

      {!loading && !error ? (
        isAdminViewer ? (
          <section className="dashboard-grid">
            <div className="panel">
              <h3>Кур'єри (перегляд для адміна)</h3>
              <p style={{ marginBottom: '10px' }}>
                У цьому режимі адмін бачить статуси кур'єрів, але не виконує дії
                від імені кур'єра.
              </p>
              <div className="order-history">
                {adminCouriersView.map((courier) => (
                  <article key={courier.id} className="order-card">
                    <div className="order-row">
                      <div>
                        <strong>{courier.displayName ?? courier.id}</strong>
                        <p>
                          Доставок виконано: {courier.completedDeliveriesCount}
                        </p>
                      </div>
                      <div className="actions-row">
                        <span className="tag">
                          {courier.verificationStatus}
                        </span>
                        <span className="tag">{courier.profileStatus}</span>
                        <span className="tag">
                          {courier.availabilityStatus}
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
                {adminCouriersView.length === 0 ? (
                  <EmptyBox text="Кур'єрів не знайдено." />
                ) : null}
              </div>
            </div>
          </section>
        ) : (
          <section className="dashboard-grid">
            <div className="panel">
              <h3>Доступні доставки</h3>
              {availableDeliveries.map((order) => (
                <article className="order-card" key={order.id}>
                  <strong>#{order.publicCode}</strong>
                  <p>
                    {order.restaurantName} ·{' '}
                    {order.contactsRedacted
                      ? 'Контакти й адреса доступні після призначення'
                      : order.address}
                  </p>
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => {
                      void claimDelivery(order.id)
                        .then(() => loadOrders())
                        .catch((error) => setError(String(error)))
                    }}
                  >
                    Прийняти доставку
                  </button>
                </article>
              ))}
              <h3>Мої активні доставки</h3>
              {courierProfileId ? (
                <p style={{ marginBottom: '10px' }}>
                  ID профілю кур'єра: {courierProfileId}
                </p>
              ) : null}
              <div className="order-history">
                {mine.map((order) => (
                  <article key={order.id} className="order-card">
                    <div className="order-row">
                      <div>
                        <strong>#{order.publicCode}</strong>
                        <p>
                          {order.restaurantName} {'>'}{' '}
                          {order.contactsRedacted
                            ? 'Контакти й адреса приховані після завершення доставки'
                            : order.address}
                        </p>
                      </div>
                      <div className="actions-row">
                        <span className="tag">
                          {orderStatusLabel[order.status]}
                        </span>
                        {order.status === 'ASSIGNED_TO_COURIER' ? (
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => {
                              void declineDelivery(order.id)
                                .then(() => loadOrders())
                                .catch((error) => setError(String(error)))
                            }}
                          >
                            Відмовитися
                          </button>
                        ) : null}
                        {order.status === 'ASSIGNED_TO_COURIER' ||
                        order.status === 'PICKED_UP' ? (
                          <button
                            type="button"
                            className="primary-button compact"
                            onClick={() => void startDeliveryFlow(order.id)}
                          >
                            Почати доставку
                          </button>
                        ) : null}
                        {order.status === 'DELIVERING' ? (
                          <>
                            <button
                              type="button"
                              className="secondary-button"
                              onClick={() => void updateLocation(order.id)}
                              disabled={locationUpdatingOrderId === order.id}
                            >
                              {locationUpdatingOrderId === order.id
                                ? 'Оновлення...'
                                : 'Оновити локацію'}
                            </button>
                            <button
                              type="button"
                              className="secondary-button"
                              onClick={() => void markDelivered(order.id)}
                            >
                              Доставлено
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </article>
                ))}
                {mine.length === 0 ? (
                  <EmptyBox text="Немає активних доставок." />
                ) : null}
              </div>
            </div>

            <div className="panel">
              <h3>Історія доставок</h3>
              <div className="order-history">
                {history.map((order) => (
                  <article key={order.id} className="order-card">
                    <div className="order-row">
                      <div>
                        <strong>#{order.publicCode}</strong>
                        <p>
                          {order.restaurantName} {'>'}{' '}
                          {order.contactsRedacted
                            ? 'Контакти й адреса приховані після завершення доставки'
                            : order.address}
                        </p>
                        {courierReviewsByOrderId[order.id]?.length ? (
                          <p style={{ marginTop: '6px' }}>
                            Відгук клієнта:{' '}
                            {courierReviewsByOrderId[order.id][0].rating}/5
                            {courierReviewsByOrderId[order.id][0].comment
                              ? ` — ${courierReviewsByOrderId[order.id][0].comment}`
                              : ''}
                          </p>
                        ) : null}
                      </div>
                      <span className="tag">Доставлено</span>
                    </div>
                  </article>
                ))}
                {history.length === 0 ? (
                  <EmptyBox text="Історія доставок порожня." />
                ) : null}
              </div>
            </div>

            <div className="panel">
              <h3>Відгуки клієнтів про вас</h3>
              <div className="order-history">
                {courierReviews.map((review) => (
                  <article key={review.id} className="order-card">
                    <div className="order-row">
                      <div>
                        <strong>Оцінка: {review.rating}/5</strong>
                        <p>{review.comment ?? 'Без коментаря'}</p>
                      </div>
                      <span className="tag">#{review.orderId.slice(0, 8)}</span>
                    </div>
                  </article>
                ))}
                {courierReviews.length === 0 ? (
                  <EmptyBox text="Поки що немає відгуків від клієнтів." />
                ) : null}
              </div>
            </div>
          </section>
        )
      ) : null}
    </main>
  )
}

function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null)
  const [problems, setProblems] = useState<AdminDeliveryProblem[]>([])
  const [users, setUsers] = useState<AdminUserSummary[]>([])
  const [restaurants, setRestaurants] = useState<AdminRestaurantSummary[]>([])
  const [couriers, setCouriers] = useState<AdminCourierSummary[]>([])
  const [selectedUserId, setSelectedUserId] = useState<string>('')
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>('')
  const [source, setSource] = useState<'api' | 'fallback' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [pendingResolveId, setPendingResolveId] = useState<string | null>(null)
  const [pendingGrantRole, setPendingGrantRole] = useState(false)
  const [pendingAssignManager, setPendingAssignManager] = useState(false)
  const [pendingRemoveManager, setPendingRemoveManager] = useState(false)
  const [autoRefresh, setAutoRefresh] = useState(false)
  const managerAssignableUsers = users.filter(
    (user) => user.role !== 'ADMIN' && user.role !== 'COURIER',
  )

  const load = async (silent = false) => {
    if (!silent) {
      setLoading(true)
    }
    setError(null)
    try {
      const [
        dashboardResponse,
        problemsResponse,
        ordersResponse,
        usersResponse,
        restaurantsResponse,
        couriersResponse,
      ] = await Promise.all([
        getAdminDashboard(),
        getAdminDeliveryProblems(),
        getAdminOrdersMetrics(),
        getAdminUsers(),
        getAdminRestaurants(),
        getAdminCouriers(),
      ])

      const calculatedRevenue = ordersResponse.data.reduce(
        (sum, item) => sum + item.totalPrice,
        0,
      )
      const calculatedTotalOrders = ordersResponse.data.length

      setStats({
        ...dashboardResponse.data,
        totalOrders:
          calculatedTotalOrders || dashboardResponse.data.totalOrders,
        totalRevenue: calculatedRevenue || dashboardResponse.data.totalRevenue,
      })
      setProblems(problemsResponse.data)
      setUsers(usersResponse.data)
      setRestaurants(restaurantsResponse.data)
      setCouriers(couriersResponse.data)
      if (!selectedUserId && usersResponse.data.length > 0) {
        setSelectedUserId(usersResponse.data[0].id)
      }
      if (!selectedRestaurantId && restaurantsResponse.data.length > 0) {
        setSelectedRestaurantId(restaurantsResponse.data[0].id)
      }
      setSource(
        dashboardResponse.source === 'api' &&
          problemsResponse.source === 'api' &&
          ordersResponse.source === 'api' &&
          usersResponse.source === 'api' &&
          restaurantsResponse.source === 'api' &&
          couriersResponse.source === 'api'
          ? 'api'
          : 'fallback',
      )
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Не вдалося завантажити аналітику.',
      )
    } finally {
      if (!silent) {
        setLoading(false)
      }
    }
  }

  useEffect(() => {
    void load()
    if (!autoRefresh) {
      return
    }

    const intervalId = window.setInterval(() => {
      const hasPendingAction =
        pendingGrantRole ||
        pendingAssignManager ||
        pendingRemoveManager ||
        pendingResolveId !== null
      if (hasPendingAction) {
        return
      }

      const activeTag = document.activeElement?.tagName?.toUpperCase() ?? ''
      if (
        activeTag === 'INPUT' ||
        activeTag === 'SELECT' ||
        activeTag === 'TEXTAREA' ||
        activeTag === 'BUTTON'
      ) {
        return
      }

      void load(true)
    }, 15000)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [
    autoRefresh,
    pendingAssignManager,
    pendingGrantRole,
    pendingRemoveManager,
    pendingResolveId,
  ])

  const resolveProblem = async (problemId: string) => {
    setPendingResolveId(problemId)
    setError(null)
    try {
      await resolveDeliveryProblem(problemId)
      await load()
    } catch (resolveError) {
      setError(
        resolveError instanceof Error
          ? resolveError.message
          : 'Не вдалося закрити звернення.',
      )
    } finally {
      setPendingResolveId(null)
    }
  }

  const grantManagerRole = async () => {
    if (!selectedUserId) {
      setError('Оберіть користувача для зміни ролі.')
      return
    }

    setPendingGrantRole(true)
    setError(null)
    setSuccess(null)
    try {
      await changeAdminUserRole(selectedUserId, 'RESTAURANT_MANAGER')
      setSuccess('Роль RESTAURANT_MANAGER успішно видано.')
      await load(true)
    } catch (roleError) {
      setError(
        roleError instanceof Error
          ? roleError.message
          : 'Не вдалося змінити роль користувача.',
      )
    } finally {
      setPendingGrantRole(false)
    }
  }

  const assignManagerToRestaurant = async () => {
    if (!selectedUserId) {
      setError('Оберіть користувача.')
      return
    }

    if (!selectedRestaurantId) {
      setError('Оберіть ресторан.')
      return
    }

    setPendingAssignManager(true)
    setError(null)
    setSuccess(null)
    try {
      await assignRestaurantManager(selectedRestaurantId, selectedUserId)
      setSuccess('Менеджера успішно призначено до ресторану.')
      await load(true)
    } catch (assignError) {
      setError(
        assignError instanceof Error
          ? assignError.message
          : 'Не вдалося призначити менеджера.',
      )
    } finally {
      setPendingAssignManager(false)
    }
  }

  const removeManagerFromRestaurant = async () => {
    if (!selectedUserId) {
      setError('Оберіть користувача.')
      return
    }

    if (!selectedRestaurantId) {
      setError('Оберіть ресторан.')
      return
    }

    setPendingRemoveManager(true)
    setError(null)
    setSuccess(null)
    try {
      await removeRestaurantManager(selectedRestaurantId, selectedUserId)
      setSuccess('Менеджера успішно видалено з ресторану.')
      await load(true)
    } catch (removeError) {
      setError(
        removeError instanceof Error
          ? removeError.message
          : 'Не вдалося видалити менеджера з ресторану.',
      )
    } finally {
      setPendingRemoveManager(false)
    }
  }

  return (
    <main className="page container">
      <AdminDeliveryReassignmentPanel />
      <AdminAuditJournalPanel />
      <div className="section-head">
        <div>
          <h2>Адмін-панель</h2>
          <p>Моніторинг, скарги, огляд ключових метрик системи.</p>
        </div>
        <div className="actions-row">
          <button
            type="button"
            className="secondary-button"
            onClick={() => setAutoRefresh((value) => !value)}
          >
            {autoRefresh
              ? 'Автооновлення: Увімкнено'
              : 'Автооновлення: Вимкнено'}
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={() => void load(true)}
          >
            Оновити зараз
          </button>
          {source ? <SourceBadge source={source} /> : null}
        </div>
      </div>

      {loading ? <LoadingBox text="Завантажуємо аналітику..." /> : null}
      {error ? <ErrorBox text={error} /> : null}
      {success ? <InlineSuccess text={success} /> : null}

      {!loading && !error ? (
        <>
          <section className="stats-grid">
            <StatCard
              title="Користувачів"
              value={String(stats?.totalUsers ?? 0)}
            />
            <StatCard
              title="Замовлень"
              value={String(stats?.totalOrders ?? 0)}
            />
            <StatCard
              title="Виручка"
              value={`${Math.round(stats?.totalRevenue ?? 0)} грн`}
            />
            <StatCard
              title="Проблем доставки"
              value={String(stats?.openDeliveryProblems ?? 0)}
            />
            <StatCard title="Безпека" value="Захист акаунтів" />
          </section>

          <section className="dashboard-grid">
            <div className="panel">
              <h3>Проблеми доставки</h3>
              <div className="order-history">
                {problems.map((problem) => (
                  <article key={problem.id} className="order-card">
                    <div className="order-row">
                      <div>
                        <strong>
                          Замовлення #{problem.orderId.slice(0, 8)}
                        </strong>
                        <p>{problem.description}</p>
                      </div>
                      <div className="actions-row">
                        <span className="tag">{problem.status}</span>
                        {problem.status !== 'RESOLVED' ? (
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => void resolveProblem(problem.id)}
                            disabled={pendingResolveId === problem.id}
                          >
                            {pendingResolveId === problem.id
                              ? 'Оновлюємо...'
                              : 'Позначити вирішеним'}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </article>
                ))}
                {problems.length === 0 ? (
                  <EmptyBox text="Відкритих проблем доставки немає." />
                ) : null}
              </div>
            </div>

            <div className="panel">
              <h3>Менеджери ресторанів</h3>
              <div className="form-grid">
                <label className="form-group">
                  <span>Користувач</span>
                  <select
                    className="field"
                    value={selectedUserId}
                    onChange={(event) => setSelectedUserId(event.target.value)}
                  >
                    <option value="">Оберіть користувача</option>
                    {managerAssignableUsers.map((user) => (
                      <option key={user.id} value={user.id}>
                        {user.email ?? user.phone ?? user.id} - {user.role} -{' '}
                        {user.status}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="form-group">
                  <span>Ресторан</span>
                  <select
                    className="field"
                    value={selectedRestaurantId}
                    onChange={(event) =>
                      setSelectedRestaurantId(event.target.value)
                    }
                  >
                    <option value="">Оберіть ресторан</option>
                    {restaurants.map((restaurant) => (
                      <option key={restaurant.id} value={restaurant.id}>
                        {restaurant.name} ({restaurant.city}) -{' '}
                        {restaurant.verificationStatus}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="actions-row" style={{ marginTop: '10px' }}>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => void grantManagerRole()}
                  disabled={pendingGrantRole}
                >
                  {pendingGrantRole ? 'Оновлюємо...' : 'Видати роль менеджера'}
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => void assignManagerToRestaurant()}
                  disabled={pendingAssignManager}
                >
                  {pendingAssignManager
                    ? 'Призначаємо...'
                    : 'Призначити до ресторану'}
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => void removeManagerFromRestaurant()}
                  disabled={pendingRemoveManager}
                >
                  {pendingRemoveManager
                    ? 'Видаляємо...'
                    : 'Видалити з ресторану'}
                </button>
              </div>
              <p style={{ marginTop: '10px' }}>
                Послідовність: 1) видати роль менеджера 2) призначити до
                конкретного ресторану 3) за потреби видалити.
              </p>
            </div>

            <div className="panel">
              <h3>Кур'єри в системі</h3>
              <div className="order-history">
                {couriers.slice(0, 10).map((courier) => (
                  <article key={courier.id} className="order-card">
                    <div className="order-row">
                      <div>
                        <strong>{courier.displayName ?? courier.userId}</strong>
                        <p>
                          {courier.verificationStatus} · {courier.profileStatus}{' '}
                          · {courier.availabilityStatus}
                        </p>
                      </div>
                      <span className="tag">
                        Доставок: {courier.completedDeliveriesCount}
                      </span>
                    </div>
                  </article>
                ))}
                {couriers.length === 0 ? (
                  <EmptyBox text="Кур'єрів поки немає." />
                ) : null}
              </div>
            </div>

            <div className="panel">
              <h3>Системні параметри</h3>
              <div className="summary-row">
                <span>Ресторанів</span>
                <strong>{stats?.totalRestaurants ?? 0}</strong>
              </div>
              <div className="summary-row">
                <span>Кур'єрів</span>
                <strong>{stats?.totalCouriers ?? 0}</strong>
              </div>
              <div className="summary-row">
                <span>Верифікації</span>
                <strong>
                  R:{stats?.pendingRestaurantVerifications ?? 0} · C:
                  {stats?.pendingCourierVerifications ?? 0}
                </strong>
              </div>
              <div className="summary-row">
                <span>Стан сервісу</span>
                <strong>Активний</strong>
              </div>
            </div>
          </section>
        </>
      ) : null}
    </main>
  )
}

function StatCard({ title, value }: { title: string; value: string }) {
  return (
    <article className="panel stat-card">
      <p>{title}</p>
      <strong>{value}</strong>
    </article>
  )
}

function SourceBadge({ source }: { source: 'api' | 'fallback' }) {
  return source === 'fallback' ? (
    <span className="tag">Демонстраційні дані</span>
  ) : null
}

function LoadingBox({ text }: { text: string }) {
  return <div className="empty-note">{text}</div>
}

function ErrorBox({ text }: { text: string }) {
  return <div className="empty-note error-note">{text}</div>
}

function InlineError({ text }: { text: string }) {
  return <div className="empty-note error-note inline-error">{text}</div>
}

function InlineSuccess({ text }: { text: string }) {
  return <div className="empty-note success-note inline-error">{text}</div>
}

function EmptyBox({ text }: { text: string }) {
  return <div className="empty-note">{text}</div>
}

function RootRouter() {
  const { authStatus } = useApp()

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/auth" element={<AuthPage />} />
        <Route
          path="*"
          element={
            authStatus === 'authenticated' ? (
              <AppShell />
            ) : (
              <Navigate to="/auth" replace />
            )
          }
        />
      </Routes>
    </BrowserRouter>
  )
}

export default function App() {
  return <RootRouter />
}
