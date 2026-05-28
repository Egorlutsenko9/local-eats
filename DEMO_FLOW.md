# DEMO FLOW (4 ролі)

Сценарій захисту курсової на 5-7 хвилин.

## 0) Підготовка ролей
Перед демо наповни систему закладами:
```bash
cd local-eats-backend
npm run prisma:seed
```

Після seed вже готові 4 акаунти:
- `customer@localeats.test` → CUSTOMER
- `manager@localeats.test` → RESTAURANT_MANAGER
- `courier@localeats.test` → COURIER
- `admin@localeats.test` → ADMIN

Пароль для всіх: `Password123!`.

## 1) Customer
1. Увійти як CUSTOMER.
2. Відкрити ресторани, додати страви в кошик.
3. Через зелену кнопку `Кошик` перейти в кошик.
4. Оформити замовлення.
5. Перевірити `Статус`, `Профіль`, `Повідомлення`, `Чат`, `Платежі`, `Відгуки`.

## 2) Manager
1. Увійти як RESTAURANT_MANAGER.
2. Відкрити кабінет менеджера.
3. Знайти нове замовлення customer.
4. Провести статуси: `Створено` → `Прийнято` → `Готується` → `Готове до видачі`.

## 3) Courier
1. Увійти як COURIER.
2. Відкрити кабінет курʼєра.
3. Взяти замовлення.
4. Оновити доставку до `Доставлено`.

## 4) Admin
1. Увійти як ADMIN.
2. Відкрити адмін-панель.
3. Показати метрики, проблеми доставки, закриття проблеми.

## 5) Фінал
1. Повернутись у CUSTOMER.
2. Показати фінальний статус замовлення.
3. Показати замовлення в історії профілю.

## Перед захистом (чек)
1. Backend e2e (delivery flow):
```bash
cd local-eats-backend
npm run test:e2e -- --testPathPattern delivery
```
Очікування: усі тести у `delivery-flow.e2e-spec.ts` проходять.

2. Збірка фронта:
```bash
cd local-eats-frontend
npm run build
```

3. Збірка бека:
```bash
cd local-eats-backend
npm run build
```
