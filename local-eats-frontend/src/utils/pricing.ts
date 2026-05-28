const SERVICE_FEE_VARIANTS = [15, 16, 18, 20] as const
export const DELIVERY_FEE_UAH = 49

function hashString(value: string): number {
  let hash = 0
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index)
    hash |= 0
  }
  return Math.abs(hash)
}

export function getRestaurantServiceFee(restaurantId: string): number {
  if (!restaurantId) return 19
  return SERVICE_FEE_VARIANTS[hashString(restaurantId) % SERVICE_FEE_VARIANTS.length]
}
