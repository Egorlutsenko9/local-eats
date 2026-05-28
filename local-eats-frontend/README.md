# LocalEats Frontend

Frontend (React + TypeScript + Vite) для сервісу онлайн-замовлення їжі.

## Швидкий старт (локально)
```bash
cd ../local-eats-backend
docker compose up -d
npm install
npm run start:dev
```

В іншому терміналі:
```bash
cd ../local-eats-frontend
npm install
npm run dev
```

Адреси:
- Frontend: `http://localhost:5173`
- Backend: `http://localhost:5000`

## Повний reset для "чистого тесту з нуля"
Це повністю очищає історію, старі замовлення, старі акаунти, і заново створює демо-дані:

```bash
cd ../local-eats-backend
npx prisma migrate reset --force
npm run prisma:seed
```

Для PowerShell, якщо блокується `npx`/`npm`, використовуй:
```bash
npx.cmd prisma migrate reset --force
npm.cmd run prisma:seed
```

## Акаунти після reset/seed
Пароль для всіх: `Password123!`

Адмін:
- `admin@localeats.test`

Кастомер:
- `customer@localeats.test`

Кур'єри:
- `courier@localeats.test`
- `courier2@localeats.test`
- `courier3@localeats.test`

Менеджери (1 ресторан = 1 менеджер):
- `manager.green-bowl@localeats.test`
- `manager.pizza-misto@localeats.test`
- `manager.sushi-lane@localeats.test`
- `manager.burger-port@localeats.test`
- `manager.wok-republic@localeats.test`
- `manager.khinkali-house@localeats.test`
- `manager.taco-norte@localeats.test`
- `manager.sweet-cloud@localeats.test`

## Оновлення проєкту (git + залежності)
Backend:
```bash
cd ../local-eats-backend
git pull
npm install
npm run build
```

Frontend:
```bash
cd ../local-eats-frontend
git pull
npm install
npm run build
```

## Перенесення на ноутбук
1. Встановити `Node.js 20+` і `Docker Desktop`.
2. Розпакувати проєкт.
3. Запустити backend + frontend (див. "Швидкий старт").
4. Зробити reset/seed (див. "Повний reset..."), щоб створити ті ж демо-акаунти.

Примітка: акаунти і замовлення зберігаються в локальній БД конкретного пристрою, тому без reset/seed на ноуті старі дані не з'являться.
