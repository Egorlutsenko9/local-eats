# LocalEats запуск (швидко)

## 1) Інфраструктура (1 команда)
```bash
cd local-eats-backend
docker compose up -d
```

## 2) Backend (2 команди)
```bash
cd local-eats-backend
npm run start:dev
```

## 3) Frontend (2 команди)
```bash
cd local-eats-frontend
npm run dev
```

## 4) Демо-дані ресторанів і меню (рекомендовано)
```bash
cd local-eats-backend
npm run prisma:seed
```
Це створить:
- 4 тестові акаунти (`admin/customer/manager/courier`) з паролем `Password123!`;
- демо-ресторан `Seed Bistro` і меню;
- курʼєра у стані `VERIFIED + ACTIVE + ONLINE`.

## Windows батники
- `run-fullstack.bat` — піднімає Docker, запускає backend і frontend.
- `run-frontend.bat` — запускає тільки frontend.

## Адреси
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000`
- Swagger:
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
