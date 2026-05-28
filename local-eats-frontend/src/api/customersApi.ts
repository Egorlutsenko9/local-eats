import type {
  AddCustomerAddressRequest,
  CustomerAddress,
  CustomerProfile,
  UpdateCustomerAddressRequest,
  UpdateCustomerProfileRequest,
} from '../types'
import { httpRequest } from './http'

export async function createCustomerProfile(): Promise<void> {
  await httpRequest<void>('/customers/me', {
    method: 'POST',
  })
}

export async function getCustomerProfile(): Promise<CustomerProfile> {
  return httpRequest<CustomerProfile>('/customers/me')
}

export async function updateCustomerProfile(payload: UpdateCustomerProfileRequest): Promise<void> {
  await httpRequest<void>('/customers/me', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function getCustomerAddresses(): Promise<CustomerAddress[]> {
  return httpRequest<CustomerAddress[]>('/customers/me/addresses')
}

export async function addCustomerAddress(payload: AddCustomerAddressRequest): Promise<void> {
  await httpRequest<void>('/customers/me/addresses', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateCustomerAddress(addressId: string, payload: UpdateCustomerAddressRequest): Promise<void> {
  await httpRequest<void>(`/customers/me/addresses/${addressId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function deleteCustomerAddress(addressId: string): Promise<void> {
  await httpRequest<void>(`/customers/me/addresses/${addressId}`, {
    method: 'DELETE',
  })
}

export async function setDefaultCustomerAddress(addressId: string): Promise<void> {
  await httpRequest<void>(`/customers/me/addresses/${addressId}/default`, {
    method: 'PATCH',
  })
}
