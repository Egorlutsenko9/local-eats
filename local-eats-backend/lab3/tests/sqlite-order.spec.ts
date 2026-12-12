import { SqliteOrderRepository } from "../fixtures/sqlite-order.repository";
import {
  buildOrder,
  TEST_CUSTOMER_ID,
  TEST_RESTAURANT_ID,
  TEST_USER_ID,
  TEST_ADDRESS_ID,
  TEST_ITEM_ID,
} from "../../src/modules/orders/__tests__/_helpers/builders";
import {
  createMockCustomerOrderReader,
  createMockCatalogOrderReader,
  createMockRestaurantOrderReader,
  createMockRestaurantAccessReader,
  createMockOrderPublicCodeGenerator,
  createMockEventPublisher,
} from "../../src/modules/orders/__tests__/_helpers/mocks";
import { CreateOrderUseCase } from "../../src/modules/orders/application/use-cases/create-order/create-order.use-case";
import { CreateOrderCommand } from "../../src/modules/orders/application/use-cases/create-order/create-order.command";
import { OrderStatus } from "../../src/modules/orders/domain/enums/order-status.enum";
import { PaymentMethod } from "../../src/modules/orders/domain/enums/payment-method.enum";
import { UUID } from "../../src/shared/domain/value-objects/uuid.vo";

describe("LOC-28 existing order port + SQLite", () => {
  let repository: SqliteOrderRepository;
  const history = {
    status: OrderStatus.CREATED,
    changedByUserId: TEST_USER_ID,
    comment: null,
  };
  beforeEach(() => {
    repository = new SqliteOrderRepository();
  });
  afterEach(() => {
    repository.close();
  });

  test("TC-26: persists existing Order with items and reads by id/code", async () => {
    const order = buildOrder();
    await repository.createWithItems(order, history);
    const restored = await repository.findById(order.id);
    expect(restored?.totalPrice).toBe(order.totalPrice);
    expect(restored?.items[0].nameSnapshot).toBe(order.items[0].nameSnapshot);
    expect(restored?.items[0].createdAt).toEqual(order.items[0].createdAt);
    expect((await repository.findByPublicCode(order.publicCode))?.id).toEqual(
      order.id,
    );
    expect(repository.historyCount(order.id)).toBe(1);
  });

  test("TC-27: updates an order status and appends history atomically", async () => {
    const order = buildOrder();
    await repository.createWithItems(order, history);
    order.acceptByRestaurant();
    await repository.saveWithHistory(order, {
      ...history,
      status: order.status,
    });
    expect((await repository.findById(order.id))?.status).toBe(
      OrderStatus.ACCEPTED_BY_RESTAURANT,
    );
    expect(repository.historyCount(order.id)).toBe(2);
  });

  test("TC-28: deleting an order removes its history", async () => {
    const order = buildOrder();
    await repository.createWithItems(order, history);
    await repository.delete(order.id);
    expect(await repository.findById(order.id)).toBeNull();
    expect(await repository.findByPublicCode(order.publicCode)).toBeNull();
    expect(repository.historyCount(order.id)).toBe(0);
  });

  test("TC-29: period query includes both boundaries and sorts by date/id", async () => {
    const first = buildOrder({
      createdAt: new Date("2026-12-01T00:00:00.000Z"),
    });
    const last = buildOrder({
      id: UUID.create("00000000-0000-4000-8000-000000000002"),
      publicCode: "LAST",
      createdAt: new Date("2026-12-02T00:00:00.000Z"),
    });
    const outside = buildOrder({
      id: UUID.create("00000000-0000-4000-8000-000000000003"),
      publicCode: "OUT",
      createdAt: new Date("2026-12-03T00:00:00.000Z"),
    });
    for (const order of [outside, last, first])
      await repository.createWithItems(order, history);
    expect(
      (
        await repository.findByPeriod(
          first.createdAt.toISOString(),
          last.createdAt.toISOString(),
        )
      ).map((x) => x.id.value),
    ).toEqual([first.id.value, last.id.value]);
  });

  test("repository implements customer and restaurant queries with status filters", async () => {
    const order = buildOrder();
    await repository.createWithItems(order, history);
    expect(
      await repository.findManyByCustomerId(order.customerId),
    ).toHaveLength(1);
    expect(
      await repository.findManyByRestaurantId(order.restaurantId),
    ).toHaveLength(1);
    expect(
      await repository.findManyByRestaurantId(order.restaurantId, {
        status: OrderStatus.CREATED,
      }),
    ).toHaveLength(1);
    expect(
      await repository.findManyByRestaurantId(order.restaurantId, {
        status: OrderStatus.DELIVERED,
      }),
    ).toHaveLength(0);
  });

  test("TC-30: history write failure rolls back the created order", async () => {
    const order = buildOrder();
    await expect(
      repository.createWithItems(order, {
        ...history,
        status: null as unknown as OrderStatus,
      }),
    ).rejects.toThrow();
    expect(await repository.findById(order.id)).toBeNull();
    expect(repository.historyCount(order.id)).toBe(0);
  });

  test("history failure rolls back a status update", async () => {
    const order = buildOrder();
    await repository.createWithItems(order, history);
    order.acceptByRestaurant();
    await expect(
      repository.saveWithHistory(order, {
        ...history,
        status: null as unknown as OrderStatus,
      }),
    ).rejects.toThrow();
    expect((await repository.findById(order.id))?.status).toBe(
      OrderStatus.CREATED,
    );
    expect(repository.historyCount(order.id)).toBe(1);
  });

  test("updating a missing order fails and close is idempotent", async () => {
    await expect(
      repository.saveWithHistory(buildOrder(), history),
    ).rejects.toThrow("Order not found");
    repository.close();
    expect(() => repository.close()).not.toThrow();
  });

  function setupUseCase() {
    const customer = createMockCustomerOrderReader();
    customer.getProfileByUserId.mockResolvedValue({
      id: TEST_CUSTOMER_ID,
      userId: TEST_USER_ID,
    });
    customer.getAddress.mockResolvedValue({
      id: TEST_ADDRESS_ID,
      customerId: TEST_CUSTOMER_ID,
      label: null,
      city: "Черкаси",
      street: "Хрещатик",
      building: "1",
      apartment: null,
      entrance: null,
      floor: null,
      comment: null,
    });
    const catalog = createMockCatalogOrderReader();
    catalog.getItemsByIds.mockResolvedValue([
      {
        id: TEST_ITEM_ID,
        restaurantId: TEST_RESTAURANT_ID,
        name: "Боул",
        price: 14.99,
        status: "AVAILABLE",
      },
    ]);
    const restaurant = createMockRestaurantOrderReader();
    restaurant.getDeliverySettings.mockResolvedValue({
      deliveryFee: 49,
      minOrderAmount: 0,
    });
    const access = createMockRestaurantAccessReader();
    access.existsActiveRestaurant.mockResolvedValue(true);
    const events = createMockEventPublisher();
    events.publishAll.mockResolvedValue(undefined);
    const useCase = new CreateOrderUseCase(
      repository,
      customer,
      catalog,
      restaurant,
      access,
      createMockOrderPublicCodeGenerator(),
      events,
      { run: async (work) => work() },
      { get: () => undefined } as never,
    );
    const command = (quantity = 2) =>
      CreateOrderCommand.create({
        catalogVersion: 0,
        currentUserId: TEST_USER_ID,
        restaurantId: TEST_RESTAURANT_ID,
        customerAddressId: TEST_ADDRESS_ID,
        paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
        items: [{ menuItemId: TEST_ITEM_ID, quantity }],
      });
    return { useCase, command, events };
  }

  test("TC-31: existing CreateOrderUseCase -> OrderRepository -> real SQLite", async () => {
    const { useCase, command, events } = setupUseCase();
    const result = await useCase.execute(command());
    const order = await repository.findById(UUID.create(result.orderId));
    expect(order?.subtotalPrice).toBe(29.98);
    expect(order?.totalPrice).toBe(98.98);
    expect(order?.items).toHaveLength(1);
    expect(repository.historyCount(UUID.create(result.orderId))).toBe(1);
    expect(events.publishAll).toHaveBeenCalledTimes(1);
  });

  test("TC-32: empty basket creates no order or status event", async () => {
    const { useCase, command, events } = setupUseCase();
    const empty = CreateOrderCommand.create({ ...command(), items: [] });
    await expect(useCase.execute(empty)).rejects.toThrow();
    expect(
      await repository.findManyByCustomerId(UUID.create(TEST_CUSTOMER_ID)),
    ).toHaveLength(0);
    expect(events.publishAll).not.toHaveBeenCalled();
  });

  test.each([0, -1, 1.5, NaN, Infinity])(
    "TC-33: invalid quantity %s never persists",
    async (quantity) => {
      const { useCase, command, events } = setupUseCase();
      await expect(useCase.execute(command(quantity))).rejects.toThrow();
      expect(
        await repository.findManyByCustomerId(UUID.create(TEST_CUSTOMER_ID)),
      ).toHaveLength(0);
      expect(events.publishAll).not.toHaveBeenCalled();
    },
  );
});
