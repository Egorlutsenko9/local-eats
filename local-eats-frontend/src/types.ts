export type FrontRole = 'customer' | 'manager' | 'courier' | 'admin'

export type BackendRole =
  | 'CUSTOMER'
  | 'PROVIDER'
  | 'COURIER'
  | 'RESTAURANT_MANAGER'
  | 'ADMIN'

export type BackendUserStatus = 'ACTIVE' | 'BLOCKED' | 'DELETED'

export interface AuthUser {
  id: string
  email: string | null
  phone: string | null
  role: BackendRole
  status: BackendUserStatus
}

export interface AuthTokens {
  accessToken: string
  refreshToken: string
}

export interface AuthPayload extends AuthTokens {
  user: AuthUser
}

export interface LoginRequest {
  identifier: string
  password: string
  deviceName?: string
}

export interface RegisterRequest {
  email?: string
  phone?: string
  password: string
}

export interface RequestPasswordResetPayload {
  identifier: string
}

export interface ConfirmPasswordResetPayload {
  token: string
  newPassword: string
}

export interface CustomerProfile {
  id: string
  userId: string
  displayName: string | null
  avatarUrl: string | null
  createdAt: string
  updatedAt: string
}

export interface CustomerAddress {
  id: string
  customerId: string
  label: string | null
  city: string
  street: string
  building: string
  apartment: string | null
  entrance: string | null
  floor: string | null
  comment: string | null
  isDefault: boolean
  createdAt: string
  updatedAt: string
}

export interface AddCustomerAddressRequest {
  label?: string | null
  city: string
  street: string
  building: string
  apartment?: string | null
  entrance?: string | null
  floor?: string | null
  comment?: string | null
  isDefault?: boolean
}

export interface UpdateCustomerAddressRequest {
  label?: string | null
  city?: string
  street?: string
  building?: string
  apartment?: string | null
  entrance?: string | null
  floor?: string | null
  comment?: string | null
}

export interface UpdateCustomerProfileRequest {
  displayName?: string | null
  avatarUrl?: string | null
}

export type PriceTier = '$' | '$$' | '$$$'

export interface Restaurant {
  minOrderAmount?: number
  id: string
  name: string
  cuisine: string
  rating: number
  priceTier: PriceTier
  deliveryTime: string
  deliveryFee: number
  serviceFee: number
  workingHours: string
  image: string
  tags: string[]
}

export interface Dish {
  catalogVersion?: number
  status?: 'AVAILABLE' | 'UNAVAILABLE' | 'HIDDEN'
  id: string
  restaurantId: string
  restaurantServiceFee?: number
  name: string
  category: string
  description: string
  price: number
  image: string
}

export interface CartItem extends Dish {
  qty: number
}

export type OrderStatus =
  | 'CREATED'
  | 'ACCEPTED_BY_RESTAURANT'
  | 'REJECTED_BY_RESTAURANT'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'ASSIGNED_TO_COURIER'
  | 'PICKED_UP'
  | 'DELIVERING'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'PROBLEM'

export type PaymentMethod = 'CASH_ON_DELIVERY' | 'CARD_ONLINE'

export interface OrderItem {
  dishId: string
  name: string
  price: number
  qty: number
}

export interface Order {
  contactsRedacted?: boolean
  version?: number
  paymentStatus?: string
  restaurantDecisionDeadlineAt?: string
  id: string
  publicCode: string
  restaurantId: string
  restaurantName: string
  customerName: string
  customerPhone: string
  address: string
  paymentMethod: PaymentMethod
  status: OrderStatus
  items: OrderItem[]
  subtotal: number
  deliveryFee: number
  serviceFee: number
  total: number
  createdAt: string
  courierName?: string
  courierLocation?: {
    latitude: number
    longitude: number
  } | null
}

export interface CreateOrderRequest {
  catalogVersion: number
  expectedTotal: number
  checkoutKey: string
  recipientName: string
  recipientPhone: string
  restaurantId: string
  paymentMethod: PaymentMethod
  customerAddressId?: string
  deliveryAddressText: string
  customerComment?: string
  items: Array<{
    menuItemId: string
    quantity: number
    comment?: string
  }>
}

export interface UpdateOrderStatusRequest {
  status: OrderStatus
}

export interface Complaint {
  id: number
  title: string
  status: 'new' | 'in_review' | 'resolved'
}

export interface AsyncState<T> {
  data: T
  loading: boolean
  error: string | null
}

export interface AdminDashboardStats {
  totalUsers: number
  totalRestaurants: number
  totalCouriers: number
  totalOrders: number
  totalRevenue: number
  openDeliveryProblems: number
  pendingRestaurantVerifications: number
  pendingCourierVerifications: number
}

export interface AdminDeliveryProblem {
  id: string
  orderId: string
  type: string
  status: string
  description: string
  createdAt: string
}

export interface AdminUserSummary {
  id: string
  email: string | null
  phone: string | null
  role: BackendRole
  status: BackendUserStatus
  createdAt: string
}

export interface AdminRestaurantSummary {
  id: string
  name: string
  city: string
  status: string
  verificationStatus: string
}

export interface AdminCourierSummary {
  id: string
  userId: string
  displayName: string | null
  verificationStatus: string
  profileStatus: string
  availabilityStatus: string
  completedDeliveriesCount: number
}

export interface AppNotification {
  id: string
  userId: string
  type: string
  title: string
  body: string
  data: Record<string, unknown> | null
  readAt: string | null
  createdAt: string
}

export interface AppReview {
  id: string
  orderId: string
  reviewerUserId: string
  customerId: string
  target: 'RESTAURANT' | 'COURIER'
  restaurantId: string | null
  courierId: string | null
  rating: number
  comment: string | null
  createdAt: string
  updatedAt: string
}

export interface ConversationParticipant {
  id: string
  userId: string
  role: string
  createdAt: string
}

export interface Conversation {
  id: string
  orderId: string
  type: string
  participants: ConversationParticipant[]
  createdAt: string
  updatedAt: string
}

export interface ConversationMessage {
  id: string
  conversationId: string
  senderUserId: string
  type: string
  body: string
  createdAt: string
}

export interface PaymentInfo {
  attempts?: Array<{
    id: string
    status: string
    providerPaymentId: string | null
    amount: number
    currency: string
    expiresAt: string
    createdAt: string
    refundPending: boolean
    reconciliationRequired?: boolean
  }>
  id: string
  orderId: string
  provider: string
  status: string
  amount: number
  currency: string
  providerPaymentId: string | null
  failureReason: string | null
  paidAt: string | null
  refundedAt: string | null
  createdAt: string
  updatedAt: string
}
