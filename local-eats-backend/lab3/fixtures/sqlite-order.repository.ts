import type { Order } from "../../src/modules/orders/domain/entities/order.entity";
import type { UUID } from "../../src/shared/domain/value-objects/uuid.vo";
import type {
  OrderRepository,
  OrderListFilters,
  OrderStatusHistoryInput,
} from "../../src/modules/orders/application/ports/order.repository.port";
import { DatabaseSync } from "node:sqlite";
import { OrderPrismaMapper } from "../../src/modules/orders/infrastructure/persistence/mappers/order-prisma.mapper";
import { OrderItemPrismaMapper } from "../../src/modules/orders/infrastructure/persistence/mappers/order-item-prisma.mapper";

type PayloadRow = { payload: string };

// Test adapter for the EXISTING application port, not a production DB replacement.
export class SqliteOrderRepository implements OrderRepository {
  private readonly db = new DatabaseSync(":memory:");
  private closed = false;

  constructor() {
    this.db.exec(`PRAGMA foreign_keys=ON;
      CREATE TABLE orders (
        id TEXT PRIMARY KEY, public_code TEXT NOT NULL UNIQUE,
        customer_id TEXT NOT NULL, restaurant_id TEXT NOT NULL,
        status TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL
      ) STRICT;
      CREATE TABLE history (
        order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        status TEXT NOT NULL, actor TEXT, comment TEXT
      ) STRICT;`);
  }

  private decode(row: PayloadRow): Order {
    const snapshot = JSON.parse(row.payload, (key, value) =>
      key.endsWith("At") && typeof value === "string" ? new Date(value) : value,
    );
    return OrderPrismaMapper.toDomain(snapshot);
  }

  private payload(order: Order): string {
    return JSON.stringify({
      ...OrderPrismaMapper.toPersistence(order),
      items: order.items.map((item) =>
        OrderItemPrismaMapper.toPersistence(item),
      ),
    });
  }

  private transaction(action: () => void): void {
    this.db.exec("BEGIN");
    try {
      action();
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  private appendHistory(order: Order, history: OrderStatusHistoryInput): void {
    this.db
      .prepare("INSERT INTO history VALUES (?, ?, ?, ?)")
      .run(
        order.id.value,
        history.status,
        history.changedByUserId,
        history.comment,
      );
  }

  async findByCheckoutKey(
    customerId: string,
    key: string,
  ): Promise<Order | null> {
    const rows = this.db
      .prepare("SELECT payload FROM orders WHERE customer_id=?")
      .all(customerId) as PayloadRow[];
    return (
      rows
        .map((row) => this.decode(row))
        .find((order) => order.checkoutKey === key) ?? null
    );
  }
  async findExpiredDecisions(now: Date, limit: number): Promise<Order[]> {
    const rows = this.db
      .prepare("SELECT payload FROM orders WHERE status=?")
      .all("CREATED") as PayloadRow[];
    return rows
      .map((row) => this.decode(row))
      .filter(
        (order) =>
          order.restaurantDecisionDeadlineAt &&
          order.restaurantDecisionDeadlineAt <= now,
      )
      .slice(0, limit);
  }
  async findById(id: UUID): Promise<Order | null> {
    const row = this.db
      .prepare("SELECT payload FROM orders WHERE id=?")
      .get(id.value) as PayloadRow | undefined;
    return row ? this.decode(row) : null;
  }

  async findByPublicCode(code: string): Promise<Order | null> {
    const row = this.db
      .prepare("SELECT payload FROM orders WHERE public_code=?")
      .get(code) as PayloadRow | undefined;
    return row ? this.decode(row) : null;
  }

  async findManyByCustomerId(id: UUID): Promise<Order[]> {
    return (
      this.db
        .prepare(
          "SELECT payload FROM orders WHERE customer_id=? ORDER BY created_at DESC, id ASC",
        )
        .all(id.value) as PayloadRow[]
    ).map((row) => this.decode(row));
  }

  async findManyByRestaurantId(
    id: UUID,
    filters?: OrderListFilters,
  ): Promise<Order[]> {
    const rows =
      filters?.status === undefined
        ? this.db
            .prepare(
              "SELECT payload FROM orders WHERE restaurant_id=? ORDER BY created_at DESC, id ASC",
            )
            .all(id.value)
        : this.db
            .prepare(
              "SELECT payload FROM orders WHERE restaurant_id=? AND status=? ORDER BY created_at DESC, id ASC",
            )
            .all(id.value, filters.status);
    return (rows as PayloadRow[]).map((row) => this.decode(row));
  }

  async createWithItems(
    order: Order,
    history: OrderStatusHistoryInput,
  ): Promise<void> {
    this.transaction(() => {
      this.db
        .prepare("INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(
          order.id.value,
          order.publicCode,
          order.customerId.value,
          order.restaurantId.value,
          order.status,
          order.createdAt.toISOString(),
          this.payload(order),
        );
      this.appendHistory(order, history);
    });
  }

  async saveWithHistory(
    order: Order,
    history: OrderStatusHistoryInput,
  ): Promise<void> {
    this.transaction(() => {
      const result = this.db
        .prepare("UPDATE orders SET status=?, payload=? WHERE id=?")
        .run(order.status, this.payload(order), order.id.value);
      if (result.changes === 0) throw new Error("Order not found");
      this.appendHistory(order, history);
    });
  }

  // Lab-only cleanup and period-query capabilities, not added to the production port.
  async delete(id: UUID): Promise<void> {
    this.db.prepare("DELETE FROM orders WHERE id=?").run(id.value);
  }

  async findByPeriod(from: string, to: string): Promise<Order[]> {
    return (
      this.db
        .prepare(
          "SELECT payload FROM orders WHERE created_at>=? AND created_at<=? ORDER BY created_at ASC, id ASC",
        )
        .all(from, to) as PayloadRow[]
    ).map((row) => this.decode(row));
  }

  historyCount(id: UUID): number {
    return Number(
      (
        this.db
          .prepare("SELECT count(*) AS n FROM history WHERE order_id=?")
          .get(id.value) as { n: number }
      ).n,
    );
  }

  close(): void {
    if (!this.closed) {
      this.db.close();
      this.closed = true;
    }
  }
}
