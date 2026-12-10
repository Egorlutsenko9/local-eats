# Лабораторна 3: автоматизоване тестування LocalEats

Базовий коміт: 877016c. Робоча гілка: codex/lab3-automated-testing.
Версії: Node 24.21.0 Windows / Node 24.14.0 Linux, npm 11, TypeScript 5.9.3, Jest 30.3.0, ts-jest 29.4.9.

## Windows PowerShell
Із кореня репозиторію:
```powershell
cd local-eats-backend
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd run lab3:test
npm.cmd run lab3:coverage
npm.cmd run lab3:verify
```
## Linux / macOS
```sh
cd local-eats-backend
npm ci --ignore-scripts --no-audit --no-fund
npm run lab3:test
npm run lab3:coverage
npm run lab3:verify
```
Після встановлення залежностей `npm run lab3:verify` — одна команда для мутацій, відновлення оригіналу і повного лабораторного набору з покриттям. Немає зовнішньої БД, мережі, портів або служб під час виконання тестів. Node може показати попередження про експериментальний node:sqlite; SQLite реально використовується, це не mock.

## Перевірений Linux-контейнер
Із local-eats-backend, після клонування:
```sh
docker build -f lab3/Dockerfile -t localeats-lab3 . && docker run --rm localeats-lab3
```
У PowerShell 7 команда така сама; в Windows PowerShell 5 запускайте дві частини окремо. Dockerfile встановлює залежності за lock-файлом. Linux-тести фактично виконані. GitHub Actions запущено 10.12.2026: Windows та Ubuntu успішні, macOS на момент оновлення в черзі (коміт e33fcc8, запуск 48576305157).

## Наявний повний бекенд
```sh
npm run prisma:generate
npm test -- --runInBand
npm run build
```
Для prisma:generate потрібна DATABASE_URL у середовищі згідно з конфігурацією проєкту. Генерація не виконує міграцій. Саме лабораторний набір Prisma не потребує.

## Незалежний запуск
```sh
npm run lab3:test -- --runTestsByPath lab3/tests/existing-domain.spec.ts -t TC-10
```

## Докази й межі
- lab3/evidence: реальні журнали TDD, повного бекенду, Windows/Linux, мутацій і незалежного запуску.
- lab3/coverage/index.html: HTML-покриття восьми явно обраних файлів; не всього монорепозиторію.
- src/modules/orders/domain/policies/delivery-offer.ts: нова чиста функція, усі суми в цілих копійках, поріг 50000 включно, доставка 4900.
- DeliveryOfferService: callable preview-сервіс. Він НЕ підключений до production checkout або HTTP. Повторний preview може повторно сповістити; це не платіж і не гарантія exactly-once.
- lab3/fixtures/SqliteDeliveryOfferRepository: навчальний адаптер для історії пропозицій, не заміна production Prisma/PostgreSQL і не доказ сумісності SQL цих СУБД.
- Після помилки notifier збережена пропозиція залишається в БД; автоматичного retry/видалення немає. Після помилки save notifier не викликається.
- Jira: нова історія LOC-44, навчальний баг LOC-45. LAB3-DELIVERY — попереднє позначення в історичних доказах; відповідність TDD-комітів наведено у docs/traceability.md.
- Командні ролі: виконання та самоперевірку автоматизовано за дорученням Назарія Козинця. Участь інших учасників і ротація ролей не підтверджені.

## Результат
81/81 лабораторних тестів, 7/7 наборів; Windows і Linux. Покриття: рядки 100%, гілки 97.91%, функції 100%, оператори 100%. Непокрита гілка — згенерований decorator metadata fallback рядка 17 OnOrderStatusChangedHandler, не пропущений рядок бізнес-логіки. Повний бекенд: 133/133 набори, 666/666 тестів; nest build успішний. HTTP e2e із production PostgreSQL/Redis у цій роботі не запускали.

## Ретроспектива
1. Межові тести виявили ризик помилки на рівності 500 грн, обидві мутації виявлено.
2. Фікстури та окрема SQLite :memory: БД для кожного тесту забезпечили незалежність.
3. Перша перевірка виявила незгенерований Prisma Client і застарілі очікування тарифу доставки; їх виправлено без зміни production тарифів.
4. Однаковий набір реально пройшов на Windows та Linux без звернення до зовнішніх сервісів.
5. Jira-задачі LOC-44–LOC-49 створено й призначено 10.12.2026. Для завершення командної частини потрібні незалежне рев’ю учасників і фактичний протокол ротації.


## Доповнення 07.12.2026
- LOC-27: нові/змінені імена з цифрами відхиляються через DomainError з HTTP 400. Нові тести перевіряють, що старі дані профілю не змінюються й не зберігаються після помилки.
- Старі збережені імена з цифрами читаються через restore; користувач може замінити їх коректним ім’ям.
- LOC-29: однаковий попередній і новий статус не викликає ані сповіщення, ані читання замовлення.
- SqliteOrderRepository реалізує наявний порт OrderRepository і використовує наявні мапери Order. Перевірено реальний CreateOrderUseCase, CRUD, період, історію та rollback. Production Prisma/PostgreSQL не підмінено.
- Фінальні журнали: acceptance-final.txt, backend-20261207.txt, build-20261207.txt, linux-20261207.txt. Старі журнали з 43 тестами — історичні, не поточний результат.
- Для Jira й фактичної командної частини див. docs/next-steps.md.

## Публікація 10.12.2026
Код: https://github.com/NazarKozynets/local-eats/tree/codex/lab3-automated-testing.
Pull request: https://github.com/Egorlutsenko9/local-eats/pull/1.
