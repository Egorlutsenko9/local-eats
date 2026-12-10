import { OrderItem } from '../../src/modules/orders/domain/entities/order-item.entity';
import { CustomerDisplayName } from '../../src/modules/customers/domain/value-objects/customer-display-name.vo';
import { UUID } from '../../src/shared/domain/value-objects/uuid.vo';
import { DomainError } from '../../src/shared/domain/errors/domain.error';
import { DomainExceptionMapper } from '../../src/shared/infrastructure/http/mappers/domain-exception.mapper';

const id = UUID.create('00000000-0000-4000-8000-000000000001');

describe('existing LocalEats pure behavior', () => {
  test.each([[14.99, 2, 29.98], [0.1, 3, 0.3], [254, 2, 508]])(
    'TC-07..08: price %f x quantity %i = %f', (price, quantity, expected) => {
      const item = OrderItem.create({ id, orderId: id, menuItemId: id, nameSnapshot: 'Боул', priceSnapshot: price, quantity, comment: null });
      expect(item.totalPriceSnapshot).toBe(expected);
      expect(item.id).toEqual(id);
      expect(item.orderId).toEqual(id);
      expect(item.menuItemId).toEqual(id);
      expect(item.nameSnapshot).toBe('Боул');
      expect(item.priceSnapshot).toBe(price);
      expect(item.quantity).toBe(quantity);
      expect(item.comment).toBeNull();
    },
  );

  test('restores a persisted order item snapshot without recalculating it', () => {
    const createdAt = new Date('2026-12-05T10:00:00.000Z');
    const item = OrderItem.restore({ id, orderId: id, menuItemId: null, nameSnapshot: 'Боул', priceSnapshot: 12, quantity: 2, comment: 'Без солі', totalPriceSnapshot: 24, createdAt });
    expect(item.createdAt).toEqual(createdAt);
    expect(item.totalPriceSnapshot).toBe(24);
    expect(item.comment).toBe('Без солі');
    expect(item.menuItemId).toBeNull();
  });

  test('TC-09: trims surrounding whitespace in the display name', () => {
    expect(CustomerDisplayName.create('  Олена  ').value).toBe('Олена');
  });

  test.each([1, 99, 100])('TC-11: accepts display name length %i', length => {
    expect(CustomerDisplayName.create('Я'.repeat(length)).value).toHaveLength(length);
  });

  test('TC-10: rejects an empty display name', () => {
    expect(() => CustomerDisplayName.create('   ')).toThrow('must not be empty');
  });

  test('TC-11: rejects a 101-character display name', () => {
    expect(() => CustomerDisplayName.create('Я'.repeat(101))).toThrow('must not exceed 100');
  });

  test.each(['123', 'Олена2', 'Марія٣', 'Іван４'])('TC-23: rejects digits in display name %s', name => {
    expect(() => CustomerDisplayName.create(name)).toThrow('must not contain digits');
  });

  test.each(['Олена Коваль', 'Марія-Анна', "Лук’ян", "О’Коннор"])(
    'accepts a valid name with spaces, hyphens or apostrophes: %s', name => {
      expect(CustomerDisplayName.create(name).value).toBe(name);
    },
  );

  test('TC-24: rejecting an invalid edit preserves the saved name', () => {
    const savedName = CustomerDisplayName.create('Олена Петренко');
    expect(() => CustomerDisplayName.create('123')).toThrow('must not contain digits');
    expect(savedName.value).toBe('Олена Петренко');
  });

  test('invalid names produce a client validation error instead of HTTP 500', () => {
    try {
      CustomerDisplayName.create('Олена2');
      throw new Error('Expected a validation error');
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError);
      const response = new DomainExceptionMapper().map(error as DomainError);
      expect(response.statusCode).toBe(400);
      expect(response.code).toBe('INVALID_CUSTOMER_DISPLAY_NAME');
    }
  });
});
