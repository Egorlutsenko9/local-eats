import { useEffect, useState, type FormEvent } from 'react'
import {
  getAssignedAdminDeliveries,
  reassignAdminDelivery,
  type AssignedAdminDelivery,
} from '../api/adminDeliveriesApi'
import { getAvailableCouriers, type AvailableCourier } from '../api/couriersApi'
async function fetchPanel() {
  return {
    orders: await getAssignedAdminDeliveries(),
    couriers: await getAvailableCouriers(),
  }
}
export default function AdminDeliveryReassignmentPanel() {
  const [data, setData] = useState<{
    orders: AssignedAdminDelivery[]
    couriers: AvailableCourier[]
  }>({ orders: [], couriers: [] })
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  useEffect(() => {
    let active = true
    void fetchPanel()
      .then((result) => {
        if (active) setData(result)
      })
      .catch((error) => {
        if (active) setError(String(error))
      })
    return () => {
      active = false
    }
  }, [])
  const refresh = async () => {
    try {
      setData(await fetchPanel())
    } catch (error) {
      setError(String(error))
    }
  }
  const submit = async (
    event: FormEvent<HTMLFormElement>,
    order: AssignedAdminDelivery,
  ) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError(null)
    try {
      await reassignAdminDelivery(order.orderId, {
        courierProfileId: String(form.get('courier')),
        expectedVersion: order.version,
        reason: String(form.get('reason')),
      })
      await refresh()
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Не вдалося змінити кур’єра. Оновіть список перед повтором.',
      )
      await refresh()
    } finally {
      setPending(false)
    }
  }
  return (
    <section className="panel">
      <div className="section-head">
        <h3>Перепризначення кур’єра до отримання замовлення</h3>
        <button
          type="button"
          className="secondary-button"
          disabled={pending}
          onClick={() => {
            void refresh()
          }}
        >
          Оновити призначення
        </button>
      </div>
      {error ? <p role="alert">{error}</p> : null}
      {data.orders.length === 0 ? (
        <p>Немає призначень, які можна змінити.</p>
      ) : (
        data.orders.map((order) => (
          <form
            className="form-grid"
            key={`${order.orderId}-${order.version}`}
            onSubmit={(event) => {
              void submit(event, order)
            }}
          >
            <h4>
              #{order.publicCode} · {order.restaurantName}
            </h4>
            <p>
              {order.deliveryAddressText} · поточний кур’єр {order.courierId}
            </p>
            <label>
              Новий кур’єр
              <select name="courier" className="field" required defaultValue="">
                <option value="">Оберіть доступного кур’єра</option>
                {data.couriers
                  .filter((courier) => courier.id !== order.courierId)
                  .map((courier) => (
                    <option value={courier.id} key={courier.id}>
                      {courier.displayName ?? courier.id}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Причина
              <textarea
                name="reason"
                className="field"
                required
                minLength={1}
                maxLength={1000}
              />
            </label>
            <button
              type="submit"
              className="primary-button"
              disabled={pending || !data.couriers.length}
            >
              Перепризначити
            </button>
          </form>
        ))
      )}
    </section>
  )
}
