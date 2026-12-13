import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useApp } from '../context/AppContext'
import { getOrdersMe } from '../api/foodApi'
import {
  actOnComplaint,
  getComplaints,
  registerComplaint,
  type ComplaintAction,
  type ComplaintRecord,
} from '../api/complaintsApi'
import { checkoutKey } from '../utils/checkout'
import type { Order } from '../types'
const labels: Record<ComplaintRecord['status'], string> = {
  REGISTERED: 'Зареєстровано',
  IN_REVIEW: 'На розгляді',
  WAITING_RESTAURANT: 'Очікує відповіді ресторану',
  RESOLVED: 'Вирішено',
  REJECTED: 'Відхилено',
}
export default function ComplaintsPage() {
  const { user } = useApp()
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [orderId, setOrderId] = useState('')
  const [description, setDescription] = useState('')
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const fetchPanel = useCallback(
    async () => ({
      complaints: await getComplaints(),
      orders: user?.role === 'CUSTOMER' ? (await getOrdersMe()).data : [],
    }),
    [user?.role],
  )
  const load = async () => {
    const result = await fetchPanel()
    setComplaints(result.complaints)
    setOrders(result.orders)
  }
  useEffect(() => {
    let active = true
    void fetchPanel()
      .then((result) => {
        if (active) {
          setComplaints(result.complaints)
          setOrders(result.orders)
        }
      })
      .catch((error) => {
        if (active) setError(String(error))
      })
    return () => {
      active = false
    }
  }, [fetchPanel])
  const register = async (event: FormEvent) => {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      await registerComplaint({
        orderId,
        description,
        registrationKey: checkoutKey(
          JSON.stringify({
            complaint: true,
            user: user?.id,
            orderId,
            description,
          }),
        ),
      })
      setDescription('')
      await load()
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Не вдалося зареєструвати скаргу',
      )
    } finally {
      setPending(false)
    }
  }
  const act = async (complaint: ComplaintRecord, action: ComplaintAction) => {
    const reason = reasons[complaint.id] ?? ''
    setPending(true)
    setError(null)
    try {
      await actOnComplaint(complaint.id, {
        action,
        reason,
        expectedVersion: complaint.version,
        commandKey: checkoutKey(
          JSON.stringify({
            id: complaint.id,
            version: complaint.version,
            action,
            reason,
            user: user?.id,
          }),
        ),
      })
      await load()
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Не вдалося змінити стан. Оновіть список перед повтором.',
      )
    } finally {
      setPending(false)
    }
  }
  return (
    <main className="page container">
      <div className="section-head">
        <h2>Скарги</h2>
        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            void load().catch((error) => setError(String(error)))
          }}
        >
          Оновити
        </button>
      </div>
      {error ? (
        <p role="alert" className="empty-note error-note">
          {error}
        </p>
      ) : null}
      {user?.role === 'CUSTOMER' ? (
        <form
          className="panel form-grid"
          onSubmit={(event) => {
            void register(event)
          }}
        >
          <h3>Нова скарга</h3>
          <label>
            Замовлення
            <select
              className="field"
              required
              value={orderId}
              onChange={(event) => setOrderId(event.target.value)}
            >
              <option value="">Оберіть замовлення</option>
              {orders.map((order) => (
                <option value={order.id} key={order.id}>
                  #{order.publicCode} · {order.restaurantName}
                </option>
              ))}
            </select>
          </label>
          <label>
            Опис
            <textarea
              className="field"
              required
              minLength={1}
              maxLength={2000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          <button type="submit" className="primary-button" disabled={pending}>
            Зареєструвати
          </button>
        </form>
      ) : null}
      <section className="order-history">
        {complaints.map((complaint) => (
          <article key={complaint.id} className="panel">
            <h3>Скарга #{complaint.id.slice(0, 8)}</h3>
            <p>{complaint.description}</p>
            <p>
              {labels[complaint.status]} · версія {complaint.version}
            </p>
            {complaint.restaurantResponse ? (
              <p>Відповідь ресторану: {complaint.restaurantResponse}</p>
            ) : null}
            {complaint.resolutionReason ? (
              <p>
                Причина рішення: {complaint.resolutionReason} ·{' '}
                {complaint.resolvedAt
                  ? new Date(complaint.resolvedAt).toLocaleString('uk-UA')
                  : ''}
              </p>
            ) : null}
            {user?.role === 'ADMIN' || user?.role === 'RESTAURANT_MANAGER' ? (
              <>
                <label>
                  Пояснення / відповідь
                  <textarea
                    className="field"
                    maxLength={2000}
                    value={reasons[complaint.id] ?? ''}
                    onChange={(event) =>
                      setReasons((values) => ({
                        ...values,
                        [complaint.id]: event.target.value,
                      }))
                    }
                  />
                </label>
                <div className="actions-row">
                  {user?.role === 'ADMIN' &&
                  complaint.status === 'REGISTERED' ? (
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={pending}
                      onClick={() => {
                        void act(complaint, 'START_REVIEW')
                      }}
                    >
                      Взяти на розгляд
                    </button>
                  ) : null}
                  {user?.role === 'ADMIN' &&
                  complaint.status === 'IN_REVIEW' ? (
                    <>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={pending}
                        onClick={() => {
                          void act(complaint, 'REQUEST_RESTAURANT')
                        }}
                      >
                        Запитати ресторан
                      </button>
                      <button
                        type="button"
                        className="primary-button"
                        disabled={pending}
                        onClick={() => {
                          void act(complaint, 'RESOLVE')
                        }}
                      >
                        Вирішити
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={pending}
                        onClick={() => {
                          void act(complaint, 'REJECT')
                        }}
                      >
                        Відхилити
                      </button>
                    </>
                  ) : null}
                  {user?.role === 'RESTAURANT_MANAGER' &&
                  complaint.status === 'WAITING_RESTAURANT' ? (
                    <button
                      type="button"
                      className="primary-button"
                      disabled={pending}
                      onClick={() => {
                        void act(complaint, 'RESPOND')
                      }}
                    >
                      Надіслати відповідь
                    </button>
                  ) : null}
                </div>
              </>
            ) : null}
          </article>
        ))}
      </section>
      {complaints.length === 0 ? (
        <p className="empty-note">Скарг поки немає.</p>
      ) : null}
    </main>
  )
}
