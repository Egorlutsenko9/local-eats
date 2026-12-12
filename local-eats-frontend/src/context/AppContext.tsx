import { getCartSubtotal } from '../utils/money'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
  type ReactNode,
} from 'react'
import {
  getCurrentAccount,
  loginWithPassword,
  logoutWithRefreshToken,
  registerAccount,
} from '../api/authApi'
import { ApiError } from '../api/http'
import {
  clearStoredTokens,
  getStoredTokens,
  storeTokens,
} from '../api/tokenStorage'
import type {
  AuthPayload,
  CartItem,
  FrontRole,
  LoginRequest,
  RegisterRequest,
} from '../types'

const CART_KEY = 'localeats-cart'
const ROLE_KEY = 'localeats-active-front-role'

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

interface AppContextValue {
  authStatus: AuthStatus
  user: AuthPayload['user'] | null
  isGuest: boolean
  allowedFrontRoles: FrontRole[]
  activeFrontRole: FrontRole
  authError: string | null
  cart: CartItem[]
  cartCount: number
  cartSubtotal: number
  setActiveFrontRole: (role: FrontRole) => void
  login: (payload: LoginRequest) => Promise<void>
  register: (payload: RegisterRequest) => Promise<void>
  continueAsGuest: () => void
  logout: () => Promise<void>
  clearAuthError: () => void
  addToCart: (item: Omit<CartItem, 'qty'>) => void
  changeCartQty: (dishId: string, delta: number) => void
  removeFromCart: (dishId: string) => void
  clearCart: () => void
  removeRestaurantFromCart: (restaurantId: string) => void
}

type CartAction =
  | { type: 'ADD'; payload: Omit<CartItem, 'qty'> }
  | { type: 'CHANGE_QTY'; payload: { dishId: string; delta: number } }
  | { type: 'REMOVE'; payload: { dishId: string } }
  | { type: 'CLEAR' }
  | { type: 'REMOVE_RESTAURANT'; restaurantId: string }

function cartReducer(state: CartItem[], action: CartAction): CartItem[] {
  switch (action.type) {
    case 'ADD': {
      const existing = state.find((item) => item.id === action.payload.id)
      if (existing) {
        return state.map((item) =>
          item.id === action.payload.id ? { ...item, qty: item.qty + 1 } : item,
        )
      }
      return [...state, { ...action.payload, qty: 1 }]
    }
    case 'CHANGE_QTY': {
      return state
        .map((item) =>
          item.id === action.payload.dishId
            ? { ...item, qty: Math.max(0, item.qty + action.payload.delta) }
            : item,
        )
        .filter((item) => item.qty > 0)
    }
    case 'REMOVE': {
      return state.filter((item) => item.id !== action.payload.dishId)
    }
    case 'REMOVE_RESTAURANT':
      return state.filter((item) => item.restaurantId !== action.restaurantId)
    case 'CLEAR':
      return []
    default:
      return state
  }
}

function mapBackendRoleToFrontRoles(role: string): FrontRole[] {
  switch (role) {
    case 'ADMIN':
      return ['admin', 'manager', 'courier', 'customer']
    case 'RESTAURANT_MANAGER':
      return ['manager']
    case 'COURIER':
      return ['courier']
    case 'PROVIDER':
      return ['manager']
    case 'CUSTOMER':
    default:
      return ['customer']
  }
}

function readCartFromStorage(): CartItem[] {
  const raw = localStorage.getItem(CART_KEY)
  if (!raw) {
    return []
  }
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function readRoleFromStorage(): FrontRole | null {
  const raw = localStorage.getItem(ROLE_KEY)
  if (
    raw === 'customer' ||
    raw === 'manager' ||
    raw === 'courier' ||
    raw === 'admin'
  ) {
    return raw
  }
  return null
}

function pickDefaultRole(available: FrontRole[]): FrontRole {
  const stored = readRoleFromStorage()
  if (stored && available.includes(stored)) {
    return stored
  }
  return available[0] ?? 'customer'
}

function mapAuthErrorToMessage(error: unknown): string {
  if (error instanceof TypeError) {
    return 'Не вдалося зʼєднатися з сервером. Перевір, чи запущений бекенд.'
  }

  if (error instanceof ApiError) {
    const payloadMessage =
      typeof error.payload === 'object' &&
      error.payload &&
      'message' in error.payload
        ? (error.payload as { message?: unknown }).message
        : null
    const normalizedMessage = Array.isArray(payloadMessage)
      ? payloadMessage.map(String).join(' ')
      : typeof payloadMessage === 'string'
        ? payloadMessage
        : error.message
    const normalizedLower = normalizedMessage.toLowerCase()

    if (error.status === 401) {
      return 'Неправильний пароль або логін.'
    }
    if (
      error.status === 400 &&
      (normalizedLower.includes('invalid') ||
        normalizedLower.includes('credential') ||
        normalizedLower.includes('unauthorized') ||
        normalizedLower.includes('невір'))
    ) {
      return 'Неправильний пароль або логін.'
    }
    if (error.status === 409) {
      return 'Користувач з таким email або телефоном вже існує.'
    }
    if (error.status === 400) {
      return 'Перевірте коректність введених даних.'
    }
    return error.message || 'Помилка запиту до сервера авторизації.'
  }

  if (error instanceof Error) {
    return error.message
  }

  return 'Сталася помилка авторизації.'
}

const AppContext = createContext<AppContextValue | undefined>(undefined)

export function AppProvider({ children }: { children: ReactNode }) {
  const [authStatus, setAuthStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<AuthPayload['user'] | null>(null)
  const [isGuest, setIsGuest] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [activeFrontRole, setActiveFrontRoleState] =
    useState<FrontRole>('customer')
  const [cart, dispatchCart] = useReducer(cartReducer, [], readCartFromStorage)

  const syncAuthUser = useCallback(async () => {
    const tokens = getStoredTokens()
    if (!tokens) {
      setUser(null)
      setIsGuest(false)
      setAuthStatus('unauthenticated')
      return
    }

    try {
      const me = await getCurrentAccount()
      setUser(me)
      setIsGuest(false)
      setAuthStatus('authenticated')
      const mapped = mapBackendRoleToFrontRoles(me.role)
      setActiveFrontRoleState(pickDefaultRole(mapped))
    } catch {
      clearStoredTokens()
      setUser(null)
      setIsGuest(false)
      setAuthStatus('unauthenticated')
    }
  }, [])

  useEffect(() => {
    void syncAuthUser()
  }, [syncAuthUser])

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(cart))
  }, [cart])

  useEffect(() => {
    localStorage.setItem(ROLE_KEY, activeFrontRole)
  }, [activeFrontRole])

  const allowedFrontRoles = useMemo(() => {
    if (!user || isGuest) {
      return ['customer'] as FrontRole[]
    }
    return mapBackendRoleToFrontRoles(user.role)
  }, [isGuest, user])

  useEffect(() => {
    if (!allowedFrontRoles.includes(activeFrontRole)) {
      setActiveFrontRoleState(pickDefaultRole(allowedFrontRoles))
    }
  }, [activeFrontRole, allowedFrontRoles])

  const setActiveFrontRole = useCallback(
    (role: FrontRole) => {
      if (allowedFrontRoles.includes(role)) {
        setActiveFrontRoleState(role)
      }
    },
    [allowedFrontRoles],
  )

  const clearAuthError = useCallback(() => {
    setAuthError(null)
  }, [])

  const login = useCallback(async (payload: LoginRequest) => {
    setAuthError(null)
    setAuthStatus('loading')
    try {
      const authPayload = await loginWithPassword(payload)
      storeTokens({
        accessToken: authPayload.accessToken,
        refreshToken: authPayload.refreshToken,
      })
      setUser(authPayload.user)
      setIsGuest(false)
      const mapped = mapBackendRoleToFrontRoles(authPayload.user.role)
      setActiveFrontRoleState(pickDefaultRole(mapped))
      setAuthStatus('authenticated')
    } catch (error) {
      clearStoredTokens()
      setUser(null)
      setIsGuest(false)
      setAuthStatus('unauthenticated')
      setAuthError(mapAuthErrorToMessage(error))
      throw error
    }
  }, [])

  const register = useCallback(async (payload: RegisterRequest) => {
    setAuthError(null)
    try {
      await registerAccount(payload)
    } catch (error) {
      setAuthError(mapAuthErrorToMessage(error))
      throw error
    }
  }, [])

  const continueAsGuest = useCallback(() => {
    clearStoredTokens()
    setUser(null)
    setIsGuest(true)
    setAuthError(null)
    setActiveFrontRoleState('customer')
    setAuthStatus('authenticated')
  }, [])

  const logout = useCallback(async () => {
    const tokens = getStoredTokens()
    setAuthError(null)

    if (tokens?.refreshToken) {
      try {
        await logoutWithRefreshToken(tokens.refreshToken)
      } catch {
        // ignore logout server error
      }
    }

    clearStoredTokens()
    setUser(null)
    setIsGuest(false)
    setAuthStatus('unauthenticated')
    setActiveFrontRoleState('customer')
    dispatchCart({ type: 'CLEAR' })
  }, [])

  const value = useMemo<AppContextValue>(() => {
    const cartCount = cart.reduce((sum, item) => sum + item.qty, 0)
    const cartSubtotal = getCartSubtotal(cart)

    return {
      authStatus,
      user,
      isGuest,
      allowedFrontRoles,
      activeFrontRole,
      authError,
      cart,
      cartCount,
      cartSubtotal,
      setActiveFrontRole,
      login,
      register,
      continueAsGuest,
      logout,
      clearAuthError,
      addToCart: (item) => dispatchCart({ type: 'ADD', payload: item }),
      changeCartQty: (dishId, delta) =>
        dispatchCart({ type: 'CHANGE_QTY', payload: { dishId, delta } }),
      removeFromCart: (dishId) =>
        dispatchCart({ type: 'REMOVE', payload: { dishId } }),
      clearCart: () => dispatchCart({ type: 'CLEAR' }),
      removeRestaurantFromCart: (restaurantId) =>
        dispatchCart({ type: 'REMOVE_RESTAURANT', restaurantId }),
    }
  }, [
    activeFrontRole,
    allowedFrontRoles,
    authError,
    authStatus,
    cart,
    continueAsGuest,
    clearAuthError,
    isGuest,
    login,
    logout,
    register,
    setActiveFrontRole,
    user,
  ])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) {
    throw new Error('useApp must be used within AppProvider')
  }
  return context
}
