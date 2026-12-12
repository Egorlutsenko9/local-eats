# LocalEats — Сервіс онлайн-замовлення їжі

Цей проєкт для демонстрації курсової роботи: клієнт замовляє їжу, ресторан обробляє замовлення, курʼєр доставляє, адміністратор модерує систему.

## Що в проєкті
- `local-eats-frontend` — React + TypeScript (UI для 4 ролей).
- `local-eats-backend` — NestJS + Prisma + PostgreSQL + Redis (API).
- `run-fullstack.bat` — запуск усього стеку на Windows одним кліком.

## Для кого ця інструкція
- для викладача/тестувальника, який хоче швидко перевірити роботу;
- для запуску на поточному або новому пристрої.

## Вимоги
- Node.js 20+ (рекомендовано LTS).
- Docker Desktop (запущений).

## Швидкий старт (Windows)
1. Відкрити папку `практика`.
2. Запустити `run-fullstack.bat`.
3. Після запуску відкрити:
   - `http://localhost:5173` — frontend
   - `http://localhost:5000` — backend

## Важлива команда для демо-даних
Виконай в терміналі:
```bash
cd local-eats-backend
npm run prisma:seed
```

Для чого це потрібно:
- створюються тестові акаунти 4 ролей;
- створюється демо-ресторан `Seed Bistro` з меню;
- створюється готовий до роботи курʼєрський профіль.

Дані зберігаються у локальній БД Docker і не зникають після звичайного перезапуску проєкту.

## Запуск вручну (без батника)
```bash
cd local-eats-backend
docker compose up -d
npm install
npx prisma generate
npm run start:dev
```

В іншому терміналі:
```bash
cd local-eats-frontend
npm install
npm run dev
```

Потім разово:
```bash
cd local-eats-backend
npm run prisma:seed
```

## Swagger (API документація)
- `http://localhost:5000/iam/docs`
- `http://localhost:5000/customer/docs`
- `http://localhost:5000/restaurants/docs`
- `http://localhost:5000/catalog/docs`
- `http://localhost:5000/orders/docs`
- `http://localhost:5000/couriers/docs`
- `http://localhost:5000/notifications/docs`
- `http://localhost:5000/reviews/docs`
- `http://localhost:5000/communication/docs`
- `http://localhost:5000/payments/docs`

## Перевірка перед захистом
```bash
cd local-eats-backend
npm run test:e2e
```
Мінімум для перевірки потоку доставки:
```bash
cd local-eats-backend
npm run test:e2e -- --testPathPattern delivery
```

## Якщо запуск на новому пристрої
Нічого в коді міняти не треба, якщо:
- встановлено Node.js + Docker Desktop;
- вільні порти `5000` і `5173`;
- виконано seed-команду для демо-даних.

## Корисні файли
- [RUN.md](./RUN.md)
- [DEMO_FLOW.md](./DEMO_FLOW.md)


## Лабораторна робота №3

Автоматизовані тести, TDD, SQLite та докази запуску: [інструкції](docs/LAB3-README.md).


Audit remediation workflow/API/config and verification notes: [docs/audit-workflows-run.md](docs/audit-workflows-run.md). Finding-by-finding evidence: [docs/audit-remediation.md](docs/audit-remediation.md).
