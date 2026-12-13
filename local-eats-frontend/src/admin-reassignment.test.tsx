// @vitest-environment jsdom
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { vi, it, expect } from 'vitest'
import AdminDeliveryReassignmentPanel from './components/AdminDeliveryReassignmentPanel'
const api = vi.hoisted(() => ({
  getAssignedAdminDeliveries: vi.fn(),
  reassignAdminDelivery: vi.fn(),
  getAvailableCouriers: vi.fn(),
}))
vi.mock('./api/adminDeliveriesApi', () => api)
vi.mock('./api/couriersApi', () => api)
it('submits the selected courier, reason and displayed expected version then refreshes the admin queue', async () => {
  const row = {
    orderId: 'order-1',
    publicCode: 'LE-1',
    version: 7,
    courierId: 'old-courier',
    restaurantName: 'Test',
    deliveryAddressText: 'Kyiv',
  }
  api.getAssignedAdminDeliveries
    .mockResolvedValueOnce([row])
    .mockResolvedValue([])
  api.getAvailableCouriers.mockResolvedValue([
    { id: 'new-courier', userId: 'new-user', displayName: 'New Courier' },
  ])
  api.reassignAdminDelivery.mockResolvedValue({
    ...row,
    courierId: 'new-courier',
    version: 8,
  })
  render(<AdminDeliveryReassignmentPanel />)
  const target = await screen.findByLabelText('Новий кур’єр')
  fireEvent.change(target, { target: { value: 'new-courier' } })
  fireEvent.change(screen.getByLabelText('Причина'), {
    target: { value: 'Vehicle unavailable' },
  })
  fireEvent.submit(
    screen.getByRole('button', { name: 'Перепризначити' }).closest('form')!,
  )
  await waitFor(() =>
    expect(api.reassignAdminDelivery).toHaveBeenCalledWith('order-1', {
      courierProfileId: 'new-courier',
      expectedVersion: 7,
      reason: 'Vehicle unavailable',
    }),
  )
  await screen.findByText('Немає призначень, які можна змінити.')
  expect(api.getAssignedAdminDeliveries).toHaveBeenCalledTimes(2)
})
