import { submitCheckoutGroups } from './utils/checkout'
import { describe, expect, it } from 'vitest'
import { toRestaurant, toDish } from './api/foodApi'
import { getCartSubtotal } from './utils/money'
describe('Audited customer data regressions', () => {
  it('preserves a real zero rating instead of inventing a score', () => {
    expect(
      toRestaurant({ id: 'r', name: 'Green Bowl', ratingAvg: 0 }).rating,
    ).toBe(0)
  })
  it('preserves availability and actual minimum order conditions', () => {
    expect(
      toDish({ id: 'd', name: 'Soup', price: 10, status: 'UNAVAILABLE' }, 'r'),
    ).toHaveProperty('status', 'UNAVAILABLE')
    expect(
      toRestaurant({ id: 'r', name: 'Cafe', minOrderAmount: 220 }),
    ).toHaveProperty('minOrderAmount', 220)
  })
  it('adds money in integer minor units for 0.10 times 3', () => {
    expect(getCartSubtotal([{ price: 0.1, qty: 3 }])).toBe(0.3)
  })
  it('removes a successful restaurant group even if a later group fails', async () => {
    const completed: string[] = []
    await expect(
      submitCheckoutGroups(
        ['r1', 'r2'],
        async (group) => {
          if (group === 'r2') throw new Error('offline')
        },
        (group) => completed.push(group),
      ),
    ).rejects.toThrow('offline')
    expect(completed).toEqual(['r1'])
  })
})
