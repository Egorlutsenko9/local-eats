const formatter = new Intl.NumberFormat('uk-UA', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
export const minorUnits = (amount: number): number => Math.round(amount * 100)
export const formatMoney = (amount: number): string => formatter.format(amount)

export function getCartSubtotal(
  cart: ReadonlyArray<{ price: number; qty: number }>,
): number {
  return (
    cart.reduce(
      (sum, item) => sum + Math.round(item.price * 100) * item.qty,
      0,
    ) / 100
  )
}
