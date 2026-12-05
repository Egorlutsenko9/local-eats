# Перевірка вимог лабораторної 3

| Вимога | Результат |
|---|---|
| Середовище та початковий тест | docs/environment.md, реальні logs |
| 4 історії | LOC-28, LOC-27, LOC-29 та локальна нова LAB3-DELIVERY; її Jira-ключ ще потрібен |
| 15+ кейсів | 22 |
| 2 числові параметри / межі | сума кошика, довжина імені |
| 2 цикли Red/Green/Refactor | шість окремих справжніх комітів і logs |
| 10+ unit / 2 parameterized / 2 exceptions | 22 перевірки чистої логіки, кілька test.each, перевірки винятків |
| Фікстури / незалежність | builders, beforeEach/afterEach, окремий TC-10 |
| DI / 3 mocks / 1 stub | service constructor, send count/args/no-call, save-error stub |
| 4 SQLite CRUD / service-repo-DB | 8 SQLite-тестів; навчальний адаптер |
| >=80% lines/branches | 100% / 96.66% у шести явно обраних файлах |
| 2 мутації | обидві виявлено, оригінал відновлено |
| Bug report | docs/bug-report.md; Jira-публікація відкрита |
| 2 ОС / reproduction | Windows і реальний Linux Docker, 43/43 на обох |
| .gitattributes / UTF8 / paths / time | додано; тести без абсолютних шляхів і реальної дати |
| CI | матрицю GitHub Actions підготовлено, remote run не виконано |
| Traceability / retrospective | docs/traceability.md, docs/LAB3-README.md і звіт |
| Командна ротація / людське review | не підтверджено, потрібно виконати учасникам |
| Native Google Docs | docs/report-link.txt, 17 сторінок, 14 таблиць, 3 ілюстрації |
| Публікація коду | git push dry-run HTTP403; збережено bundle і patch |
