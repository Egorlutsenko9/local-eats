# LocalEats Frontend

Frontend (React + TypeScript + Vite) для сервісу онлайн-замовлення їжі.

## Запуск
```bash
npm install
npm run dev
```

Frontend відкривається на `http://localhost:5173`.

## Важливо
- Для повної роботи потрібен запущений backend на `http://localhost:5000`.
- Якщо в системі немає ресторанів/меню, виконай у backend:

```bash
cd ../local-eats-backend
npm run prisma:seed
```

## Тест 4 ролей
Щоб автоматично створити демо-акаунти для 4 ролей:

```bash
cd ../local-eats-backend
npm run prisma:seed
```

Після запуску доступні логіни:
- `customer@localeats.test`
- `manager@localeats.test`
- `courier@localeats.test`
- `admin@localeats.test`

Пароль для цих тестових акаунтів: `Password123!`

## Якщо тестуєш на іншому пристрої
Потрібно зробити ті ж кроки інфраструктури (Docker + backend + frontend), а потім ще раз запустити:

```bash
cd local-eats-backend
npm run prisma:seed
```

Чому: ці тестові акаунти зберігаються у локальній БД конкретного пристрою/середовища.

## Build
```bash
npm run build
```
