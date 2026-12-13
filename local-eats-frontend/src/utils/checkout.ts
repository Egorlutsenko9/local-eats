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

const journalName = 'localeats-checkout-keys-v1'
type JournalStorage = Pick<Storage, 'getItem' | 'setItem'>
function readKeys(storage: JournalStorage): Record<string, string> {
  try {
    const value: unknown = JSON.parse(storage.getItem(journalName) ?? '{}')
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, string>)
      : {}
  } catch {
    return {}
  }
}
export function checkoutKey(
  fingerprint: string,
  storage: JournalStorage = localStorage,
): string {
  const keys = readKeys(storage)
  const prior = keys[fingerprint]
  if (typeof prior === 'string') return prior
  const key = crypto.randomUUID()
  keys[fingerprint] = key
  storage.setItem(journalName, JSON.stringify(keys))
  return key
}
// Only the known completed purchase owns this entry. Other retry journals remain intact.
export function retireCheckoutKey(
  fingerprint: string,
  expectedKey: string,
  storage: JournalStorage = localStorage,
): void {
  const keys = readKeys(storage)
  if (keys[fingerprint] !== expectedKey) return
  delete keys[fingerprint]
  storage.setItem(journalName, JSON.stringify(keys))
}
