# Простежуваність Lab 3

| Історія | Кейси | Автотести відносно local-eats-backend | Результат |
|---|---|---|---|
| LOC-28 | TC-07..08 | lab3/tests/existing-domain.spec.ts | Пройшли |
| LOC-28 | TC-26..33 | lab3/tests/sqlite-order.spec.ts | Пройшли |
| LOC-27 | TC-09..11, TC-23..24, TC-34 | lab3/tests/existing-domain.spec.ts; profile-acceptance.spec.ts | Пройшли |
| LOC-29 | TC-12..13, TC-25 | lab3/tests/status-notification.spec.ts | Пройшли |
| [LOC-44](https://vu-team-n3k4wp1l.atlassian.net/browse/LOC-44) | TC-01..06 | lab3/tests/delivery-offer.spec.ts | Пройшли |
| LOC-44 | TC-14..17 | lab3/tests/delivery-offer-service.spec.ts | Пройшли |
| LOC-44 | TC-18..22 | lab3/tests/sqlite-delivery-offer.spec.ts | Пройшли |

Разом 34 тест-кейси, 81 виконана автоматизована перевірка у 7 наборах. Історію LOC-44 і навчальний баг [LOC-45](https://vu-team-n3k4wp1l.atlassian.net/browse/LOC-45) створено 10.12.2026. Попереднє локальне позначення LAB3-DELIVERY збережене в історичних доказах. Нове правило імені й негативний сценарій незмінного статусу перевіряються. SQLite реалізує наявний порт замовлень; перевірки не є production PostgreSQL e2e.

## Фактична історія TDD для LOC-44

| Цикл | Red | Green | Refactor |
|---|---|---|---|
| 1 | e16455f | d3b425c | 5b3678c |
| 2 | 394e6f5 | fde81cb | 1db866c |

Ці коміти створені раніше за Jira-історію; їхні повідомлення та дати не переписувалися. Ця таблиця пов’язує наявні докази з реальним ключем, але не стверджує, що ключ був у повідомленнях початкових комітів.

Незалежні перевірки команди: LOC-46 — Валерія, LOC-47 — Єгор, LOC-48 — Владислав. Протокол ротації: LOC-49 — Назарій. Створення й призначення задач не підтверджує їх виконання.
