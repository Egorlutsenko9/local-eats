import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  getAdminAuditEvents,
  type AuditEntry,
  type AuditQuery,
} from '../api/auditApi'

const actions: Record<string, string> = {
  OrderCreatedEvent: 'Створено замовлення',
  OrderStatusChangedEvent: 'Змінено стан замовлення',
  PaymentPaidEvent: 'Підтверджено оплату',
  PaymentFailedEvent: 'Оплата не пройшла',
  PaymentRefundedEvent: 'Підтверджено повернення коштів',
  ComplaintChangedEvent: 'Змінено скаргу',
  DeliveryAssignedEvent: 'Призначено кур’єра',
  DeliveryProblemReportedEvent: 'Зареєстровано проблему доставки',
  MenuItemCreatedEvent: 'Додано страву',
  MenuItemUpdatedEvent: 'Оновлено страву',
  MenuItemStatusChangedEvent: 'Змінено доступність страви',
  MenuItemDeletedEvent: 'Прибрано страву',
  MenuCategoryCreatedEvent: 'Додано категорію меню',
  MenuCategoryUpdatedEvent: 'Оновлено категорію меню',
  MenuCategoryDeletedEvent: 'Прибрано категорію меню',
  RestaurantRatingUpdatedEvent: 'Оновлено рейтинг ресторану',
  CourierRatingUpdatedEvent: 'Оновлено рейтинг кур’єра',
}
const subjects: Record<string, string> = {
  order: 'Замовлення',
  payment: 'Платіж',
  complaint: 'Скарга',
  review: 'Відгук',
  menuItem: 'Страва',
  category: 'Категорія',
  restaurant: 'Ресторан',
  courier: 'Кур’єр',
  user: 'Користувач',
  conversation: 'Розмова',
  message: 'Повідомлення',
}
export default function AdminAuditJournalPanel() {
  const [items, setItems] = useState<AuditEntry[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [eventType, setEventType] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [query, setQuery] = useState<AuditQuery>({ limit: 25 })
  const [pending, setPending] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(true)
  useEffect(() => {
    let active = true
    void getAdminAuditEvents({ limit: 25 })
      .then((page) => {
        if (active) {
          setItems(page.items)
          setCursor(page.nextCursor)
        }
      })
      .catch(() => {
        if (active)
          setError('Не вдалося завантажити журнал. Спробуйте оновити.')
      })
      .finally(() => {
        if (active) {
          busy.current = false
          setPending(false)
        }
      })
    return () => {
      active = false
    }
  }, [])
  const load = async (nextQuery: AuditQuery, append = false) => {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError(null)
    try {
      const page = await getAdminAuditEvents(nextQuery)
      setItems((old) =>
        append
          ? Array.from(
              new Map(
                [...old, ...page.items].map((entry) => [entry.id, entry]),
              ).values(),
            )
          : page.items,
      )
      setCursor(page.nextCursor)
      setQuery({ ...nextQuery, cursor: undefined })
    } catch {
      setError(
        'Не вдалося оновити журнал. Попередній список збережено; повторіть запит.',
      )
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  const apply = (event: FormEvent) => {
    event.preventDefault()
    if (from && to && new Date(from) > new Date(to)) {
      setError('Початок періоду має передувати його завершенню.')
      return
    }
    void load({
      limit: 25,
      eventType: eventType || undefined,
      from: from ? new Date(from).toISOString() : undefined,
      to: to ? new Date(to).toISOString() : undefined,
    })
  }
  return (
    <section className="panel" aria-label="Журнал подій">
      <h2>Журнал подій</h2>
      <p>
        Зафіксовані дії та зміни системи. Журнал доступний лише для перегляду.
      </p>
      <form className="form-grid" onSubmit={apply}>
        <label>
          Тип події
          <select
            className="field"
            value={eventType}
            onChange={(event) => setEventType(event.target.value)}
            disabled={pending}
          >
            <option value="">Усі події</option>
            {Object.entries(actions).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Записано від
          <input
            className="field"
            type="datetime-local"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            disabled={pending}
          />
        </label>
        <label>
          Записано до
          <input
            className="field"
            type="datetime-local"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            disabled={pending}
          />
        </label>
        <div className="actions-row">
          <button className="secondary-button" type="submit" disabled={pending}>
            Оновити журнал
          </button>
          <button
            className="secondary-button"
            type="button"
            disabled={pending}
            onClick={() => {
              setEventType('')
              setFrom('')
              setTo('')
              void load({ limit: 25 })
            }}
          >
            Скинути фільтри
          </button>
        </div>
      </form>
      {error ? <p role="alert">{error}</p> : null}
      {pending ? <p role="status">Завантажуємо події…</p> : null}
      {!pending && items.length === 0 && !error ? (
        <p>За цими умовами подій немає.</p>
      ) : null}
      <div className="order-history">
        {items.map((entry) => (
          <article key={entry.id} className="panel">
            <strong>{actions[entry.eventType] ?? 'Подія системи'}</strong>
            <p>
              Записано: {new Date(entry.recordedAt).toLocaleString('uk-UA')}
            </p>
            {entry.subject ? (
              <p>
                {subjects[entry.subject.type] ?? 'Об’єкт'}:{' '}
                <span title={entry.subject.id}>{entry.subject.id}</span>
              </p>
            ) : null}
            <p>
              Ініціатор:{' '}
              {entry.actorType === 'SYSTEM'
                ? 'Система'
                : (entry.actorUserId ?? 'Не зафіксовано у події')}
            </p>
            <small>Запис: {entry.id}</small>
          </article>
        ))}
      </div>
      {cursor ? (
        <button
          className="secondary-button"
          type="button"
          disabled={pending}
          onClick={() => {
            void load({ ...query, cursor }, true)
          }}
        >
          Показати попередні події
        </button>
      ) : null}
    </section>
  )
}
