# Простежуваність Lab 3

| Історія | Кейси | Автотести відносно local-eats-backend | Результат |
|---|---|---|---|
| LOC-28 | TC-07..08 | lab3/tests/existing-domain.spec.ts | Пройшли |
| LOC-28 | TC-26..33 | lab3/tests/sqlite-order.spec.ts | Пройшли |
| LOC-27 | TC-09..11, TC-23..24, TC-34 | lab3/tests/existing-domain.spec.ts; profile-acceptance.spec.ts | Пройшли |
| LOC-29 | TC-12..13, TC-25 | lab3/tests/status-notification.spec.ts | Пройшли |
| LAB3-DELIVERY (локальна) | TC-01..06 | lab3/tests/delivery-offer.spec.ts | Пройшли |
| LAB3-DELIVERY (локальна) | TC-14..17 | lab3/tests/delivery-offer-service.spec.ts | Пройшли |
| LAB3-DELIVERY (локальна) | TC-18..22 | lab3/tests/sqlite-delivery-offer.spec.ts | Пройшли |

Разом 34 тест-кейси, 81 виконана автоматизована перевірка у 7 наборах. Реальний Jira-ключ нової історії ще потрібен. Нове правило імені й негативний сценарій незмінного статусу перевіряються. SQLite реалізує наявний порт замовлень; перевірки не є production PostgreSQL e2e.
