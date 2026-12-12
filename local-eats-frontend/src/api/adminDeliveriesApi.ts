import { httpRequest } from './http'
export interface AssignedAdminDelivery {
  orderId: string
  publicCode: string
  version: number
  courierId: string
  restaurantName?: string
  deliveryAddressText: string
}
export const getAssignedAdminDeliveries = () =>
  httpRequest<AssignedAdminDelivery[]>('/admin/deliveries/assigned-orders')
export const reassignAdminDelivery = (
  orderId: string,
  input: { courierProfileId: string; expectedVersion: number; reason: string },
) =>
  httpRequest<AssignedAdminDelivery>(
    `/admin/deliveries/orders/${orderId}/reassign`,
    { method: 'PATCH', body: JSON.stringify(input) },
  )
