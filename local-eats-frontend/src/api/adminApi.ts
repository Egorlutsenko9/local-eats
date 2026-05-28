import { ENABLE_FALLBACK_MOCKS } from './config'
import { ApiError, httpRequest } from './http'
import type {
  AdminCourierSummary,
  AdminDashboardStats,
  AdminDeliveryProblem,
  AdminRestaurantSummary,
  AdminUserSummary,
  BackendRole,
} from '../types'

export interface AdminOrderMetrics {
  id: string
  totalPrice: number
  status: string
}

function shouldFallback(error: unknown): boolean {
  if (!ENABLE_FALLBACK_MOCKS) {
    return false
  }
  if (error instanceof ApiError) {
    return [400, 404, 405, 409, 422, 501, 502, 503, 504].includes(error.status)
  }
  return true
}

function toDashboardStats(raw: any): AdminDashboardStats {
  return {
    totalUsers: Number(raw?.totalUsers ?? 0),
    totalRestaurants: Number(raw?.totalRestaurants ?? 0),
    totalCouriers: Number(raw?.totalCouriers ?? 0),
    totalOrders: Number(raw?.totalOrders ?? 0),
    totalRevenue: Number(raw?.totalRevenue ?? 0),
    openDeliveryProblems: Number(raw?.openDeliveryProblems ?? 0),
    pendingRestaurantVerifications: Number(raw?.pendingRestaurantVerifications ?? 0),
    pendingCourierVerifications: Number(raw?.pendingCourierVerifications ?? 0),
  }
}

function toDeliveryProblem(raw: any): AdminDeliveryProblem {
  return {
    id: String(raw?.id ?? ''),
    orderId: String(raw?.orderId ?? ''),
    type: String(raw?.type ?? 'UNKNOWN'),
    status: String(raw?.status ?? 'OPEN'),
    description: String(raw?.description ?? ''),
    createdAt: String(raw?.createdAt ?? new Date().toISOString()),
  }
}

function toAdminUser(raw: any): AdminUserSummary {
  return {
    id: String(raw?.id ?? ''),
    email: raw?.email ? String(raw.email) : null,
    phone: raw?.phone ? String(raw.phone) : null,
    role: String(raw?.role ?? 'CUSTOMER') as BackendRole,
    status: String(raw?.status ?? 'ACTIVE') as AdminUserSummary['status'],
    createdAt: String(raw?.createdAt ?? new Date().toISOString()),
  }
}

function toAdminRestaurant(raw: any): AdminRestaurantSummary {
  return {
    id: String(raw?.id ?? ''),
    name: String(raw?.name ?? 'Ресторан'),
    city: String(raw?.city ?? ''),
    status: String(raw?.status ?? 'UNKNOWN'),
    verificationStatus: String(raw?.verificationStatus ?? 'UNKNOWN'),
  }
}

function toAdminCourier(raw: any): AdminCourierSummary {
  return {
    id: String(raw?.id ?? ''),
    userId: String(raw?.userId ?? ''),
    displayName: raw?.displayName ? String(raw.displayName) : null,
    verificationStatus: String(raw?.verificationStatus ?? 'UNVERIFIED'),
    profileStatus: String(raw?.profileStatus ?? 'INCOMPLETE'),
    availabilityStatus: String(raw?.availabilityStatus ?? 'OFFLINE'),
    completedDeliveriesCount: Number(raw?.completedDeliveriesCount ?? 0),
  }
}

export async function getAdminDashboard(): Promise<{ data: AdminDashboardStats; source: 'api' | 'fallback' }> {
  try {
    const response = await httpRequest<any>('/admin/dashboard')
    return { data: toDashboardStats(response), source: 'api' }
  } catch (error) {
    if (!shouldFallback(error)) {
      throw error
    }
    return {
      data: {
        totalUsers: 0,
        totalRestaurants: 0,
        totalCouriers: 0,
        totalOrders: 0,
        totalRevenue: 0,
        openDeliveryProblems: 0,
        pendingRestaurantVerifications: 0,
        pendingCourierVerifications: 0,
      },
      source: 'fallback',
    }
  }
}

export async function getAdminDeliveryProblems(): Promise<{ data: AdminDeliveryProblem[]; source: 'api' | 'fallback' }> {
  try {
    const response = await httpRequest<any[]>('/admin/delivery-problems')
    return { data: response.map(toDeliveryProblem), source: 'api' }
  } catch (error) {
    if (!shouldFallback(error)) {
      throw error
    }
    return { data: [], source: 'fallback' }
  }
}

export async function resolveDeliveryProblem(problemId: string): Promise<void> {
  await httpRequest<void>(`/admin/delivery-problems/${problemId}/resolve`, {
    method: 'POST',
  })
}

export async function getAdminOrdersMetrics(): Promise<{ data: AdminOrderMetrics[]; source: 'api' | 'fallback' }> {
  try {
    const response = await httpRequest<any[]>('/admin/orders')
    const data = response.map((item) => ({
      id: String(item?.id ?? ''),
      totalPrice: Number(item?.totalPrice ?? 0),
      status: String(item?.status ?? ''),
    }))
    return { data, source: 'api' }
  } catch (error) {
    if (!shouldFallback(error)) {
      throw error
    }
    return { data: [], source: 'fallback' }
  }
}

export async function getAdminUsers(): Promise<{ data: AdminUserSummary[]; source: 'api' | 'fallback' }> {
  try {
    const response = await httpRequest<any[]>('/admin/users')
    return { data: response.map(toAdminUser), source: 'api' }
  } catch (error) {
    if (!shouldFallback(error)) {
      throw error
    }
    return { data: [], source: 'fallback' }
  }
}

export async function getAdminRestaurants(): Promise<{ data: AdminRestaurantSummary[]; source: 'api' | 'fallback' }> {
  try {
    const response = await httpRequest<any[]>('/admin/restaurants')
    return { data: response.map(toAdminRestaurant), source: 'api' }
  } catch (error) {
    if (!shouldFallback(error)) {
      throw error
    }
    return { data: [], source: 'fallback' }
  }
}

export async function getAdminCouriers(): Promise<{ data: AdminCourierSummary[]; source: 'api' | 'fallback' }> {
  try {
    const response = await httpRequest<any[]>('/admin/couriers')
    return { data: response.map(toAdminCourier), source: 'api' }
  } catch (error) {
    if (!shouldFallback(error)) {
      throw error
    }
    return { data: [], source: 'fallback' }
  }
}

export async function changeAdminUserRole(userId: string, role: BackendRole): Promise<void> {
  await httpRequest<void>(`/admin/iam/users/${userId}/role`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  })
}

export async function assignRestaurantManager(restaurantId: string, userId: string): Promise<void> {
  await httpRequest<void>(`/admin/restaurants/${restaurantId}/staff/manager`, {
    method: 'POST',
    body: JSON.stringify({ userId }),
  })
}

export async function removeRestaurantManager(restaurantId: string, userId: string): Promise<void> {
  await httpRequest<void>(`/admin/restaurants/${restaurantId}/staff/manager/${userId}`, {
    method: 'DELETE',
  })
}
