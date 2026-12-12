import type { CartItem, Dish } from '../types'
import { DELIVERY_FEE_UAH, getRestaurantServiceFee } from './pricing'

export interface CheckoutQuote {
  catalogVersion: number
  totalPrice: number
  items: Array<{
    menuItemId: string
    name: string
    price: number
    quantity: number
  }>
}
export function cartCatalogVersion(items: CartItem[]): number | null {
  const versions = items.map((item) => item.catalogVersion)
  const first = versions[0]
  return typeof first === 'number' &&
    Number.isSafeInteger(first) &&
    first >= 0 &&
    versions.every((version) => version === first)
    ? first
    : null
}
export function quoteCurrentMenu(
  restaurantId: string,
  items: CartItem[],
  menu: { data: Dish[]; catalogVersion: number | null },
): CheckoutQuote {
  if (
    menu.catalogVersion === null ||
    !Number.isSafeInteger(menu.catalogVersion)
  )
    throw new Error(
      'Не вдалося перевірити актуальне меню. Оновіть його перед оформленням.',
    )
  const current = items.map((item) => {
    const dish = menu.data.find((entry) => entry.id === item.id)
    if (!dish || dish.status === 'UNAVAILABLE' || dish.status === 'HIDDEN')
      throw new Error(`Страва «${item.name}» недоступна. Перевірте кошик.`)
    return {
      menuItemId: dish.id,
      name: dish.name,
      price: dish.price,
      quantity: item.qty,
    }
  })
  const cents = current.reduce(
    (sum, item) => sum + Math.round(item.price * 100) * item.quantity,
    0,
  )
  return {
    catalogVersion: menu.catalogVersion,
    items: current,
    totalPrice:
      (cents +
        DELIVERY_FEE_UAH * 100 +
        getRestaurantServiceFee(restaurantId) * 100) /
      100,
  }
}
