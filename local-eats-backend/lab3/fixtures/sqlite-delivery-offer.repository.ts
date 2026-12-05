import type { DeliveryOfferRecord, DeliveryOfferRepository } from '../../src/modules/orders/application/ports/delivery-offer.port';
import { DatabaseSync } from 'node:sqlite';

type QuoteRow = {
  id: string;
  customer_id: string;
  created_at: string;
  subtotal_cents: number;
  delivery_fee_cents: number;
  remaining_cents: number;
  total_cents: number;
};

function toRecord(row: QuoteRow): DeliveryOfferRecord {
  return {
    id: row.id, customerId: row.customer_id, createdAt: row.created_at,
    subtotalCents: row.subtotal_cents, deliveryFeeCents: row.delivery_fee_cents,
    remainingCents: row.remaining_cents, totalCents: row.total_cents,
  };
}

// Lab-only adapter; deliberately not registered in the production Nest module.
export class SqliteDeliveryOfferRepository implements DeliveryOfferRepository {
  private readonly db = new DatabaseSync(':memory:');
  private closed = false;

  constructor() {
    this.db.exec(`CREATE TABLE offers (
      id TEXT PRIMARY KEY, customer_id TEXT NOT NULL, created_at TEXT NOT NULL,
      subtotal_cents INTEGER NOT NULL, delivery_fee_cents INTEGER NOT NULL,
      remaining_cents INTEGER NOT NULL, total_cents INTEGER NOT NULL
    ) STRICT`);
  }

  async save(record: DeliveryOfferRecord): Promise<void> {
    this.db.prepare(`INSERT INTO offers VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET customer_id=excluded.customer_id,
      created_at=excluded.created_at, subtotal_cents=excluded.subtotal_cents,
      delivery_fee_cents=excluded.delivery_fee_cents, remaining_cents=excluded.remaining_cents,
      total_cents=excluded.total_cents`).run(
      record.id, record.customerId, record.createdAt, record.subtotalCents,
      record.deliveryFeeCents, record.remainingCents, record.totalCents,
    );
  }

  async findById(id: string): Promise<DeliveryOfferRecord | null> {
    const row = this.db.prepare('SELECT * FROM offers WHERE id = ?').get(id) as QuoteRow | undefined;
    return row ? toRecord(row) : null;
  }

  async delete(id: string): Promise<void> {
    this.db.prepare('DELETE FROM offers WHERE id = ?').run(id);
  }

  async findByPeriod(from: string, to: string): Promise<DeliveryOfferRecord[]> {
    const rows = this.db.prepare(`SELECT * FROM offers WHERE created_at >= ? AND created_at <= ?
      ORDER BY created_at ASC, id ASC`).all(from, to) as QuoteRow[];
    return rows.map(toRecord);
  }

  close(): void {
    if (!this.closed) {
      this.db.close();
      this.closed = true;
    }
  }
}
