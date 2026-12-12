export async function submitCheckoutGroups<T>(
  groups: T[],
  create: (group: T) => Promise<void>,
  complete: (group: T) => void,
): Promise<void> {
  // Deliberately sequential: remove each committed restaurant group before sending the next; stop at the first failure.
  for (const group of groups) {
    await create(group)
    complete(group)
  }
}

export function checkoutKey(
  fingerprint: string,
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): string {
  const name = 'localeats-checkout-keys-v1'
  let keys: Record<string, string> = {}
  try {
    keys = JSON.parse(storage.getItem(name) ?? '{}') as Record<string, string>
  } catch {
    keys = {}
  }
  const prior = keys[fingerprint]
  if (typeof prior === 'string') return prior
  const key = crypto.randomUUID()
  keys[fingerprint] = key
  storage.setItem(name, JSON.stringify(keys))
  return key
}
