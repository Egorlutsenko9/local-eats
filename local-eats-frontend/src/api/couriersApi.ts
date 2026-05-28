import { httpRequest } from './http'

export interface MyCourierProfile {
  id: string
  userId: string
}

export interface AvailableCourier {
  id: string
  userId: string
  displayName: string | null
}

export async function getMyCourierProfile(): Promise<MyCourierProfile> {
  const response = await httpRequest<any>('/couriers/me/profile')
  return {
    id: String(response?.id ?? ''),
    userId: String(response?.userId ?? ''),
  }
}

export async function getAvailableCouriers(): Promise<AvailableCourier[]> {
  const response = await httpRequest<any[]>('/couriers/available')
  return response.map((item) => ({
    id: String(item?.id ?? ''),
    userId: String(item?.userId ?? ''),
    displayName: item?.displayName ? String(item.displayName) : null,
  }))
}
