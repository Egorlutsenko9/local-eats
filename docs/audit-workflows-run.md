# Running the remediated workflows

## Catalog revision and administrative journal (architecture follow-up)

Public/manager catalog responses now include `catalogVersion`. Every supported category/item write advances that restaurant's persisted revision in the same UnitOfWork as the menu change and its Outbox event. Snapshot readers, writes and checkout share a PostgreSQL transaction advisory lock per restaurant. An absent revision for a newly created restaurant means version0; the first committed mutation creates version1. The additive migration imports existing restaurants at0 and leaves historical Order.catalogVersion null rather than inventing a historical snapshot.

POST/orders requires the displayed `catalogVersion` in addition to expectedTotal. The version is included in checkout identity and stored on the new Order. A stale version returns409/CATALOG_CHANGED with the current valid quote and version, even when the price is unchanged. The UI presents current items and asks for explicit confirmation. Missing/mixed-version legacy carts are refreshed and confirmed before sending an order. An uncertain retry preserves its old version/key; a completed same-key request is returned before checking later catalog changes. Redis may still serve an older coherent snapshot until the registered consumer invalidates it; checkout always validates authoritative committed data under the same database lock.

IAudit is the read-only `AUDIT_JOURNAL_READER` projection of committed Outbox facts. GET/admin/audit-events requires a current ADMIN session, returns `{items,nextCursor}`, defaults to25 entries and accepts at most100. Filters: exact eventType and inclusive persisted `from`/`to` timestamps; the cursor is an event UUID. Entries expose fixed identifiers/timestamps/processing state only, never raw payloads, token/password/contact fields or raw infrastructure errors. The admin dashboard includes a read-only journal panel with filters, refresh and pagination. No append/update/delete journal HTTP capability is exposed. Unsupported historical actor references remain explicitly unknown; system actors are distinguished from users.

Run all migrations before starting this frontend/backend pair: the checkout HTTP contract now requires catalogVersion. `test/audit-architecture.spec.ts` verifies version conflict/confirmation identity, rollback, independent-transaction menu/checkout ordering, admin-only safe journal projection/filtering/pagination and commit visibility. The existing seven-menu-mutations regression also verifies each committed operation advances its catalog revision exactly once.

Use Node24+, the locked backend/frontend dependencies, PostgreSQL16 with PostGIS, and Redis. Copy backend `.env.example` to a private `.env`, set independent JWT secrets and DATABASE_URL, then use `npm ci`, `npm run prisma:generate`, `npm run prisma:migrate`, and `npm run build`. The migration command is for a database you explicitly choose; this remediation only exercised a new disposable local test database. Existing invalid duplicate active courier assignments must be resolved explicitly before the new capacity index can be applied; migrations do not silently discard orders.

## Workers and transaction ownership

The ordinary Nest startup (`npm run start:dev` / compiled start) starts the Outbox, payment-operation and restaurant-deadline workers through OnApplicationBootstrap. All intervals are1s, work is bounded, DB leases permit recovery after crashes, and shutdown stops new claims and awaits current work. Redis is advisory for assignment locking; PostgreSQL CAS/capacity constraints are authoritative. Per-handler Outbox receipts commit with handler DB effects, so retry after a crash does not duplicate notifications. Cache invalidation handlers are idempotent. Unknown persisted consumer identities remain retryable with an error, rather than being silently dropped.

`ORDER_DECISION_TIMEOUT_SECONDS` defaults to600 because source documents give a deadline without a duration. A decision is accepted only before its persisted deadline. Unpaid online orders remain unavailable for restaurant decisions. Timeout/cancel/reject persists terminal order history and coordinates pending payment cancellation or durable refund compensation.

## Authentication and recovery

Google/Apple authentication is removed. Existing JWTs without access type/session ID are rejected; users log in again to obtain session-bound tokens. Logout, blocked/deleted accounts and changed roles are checked on every protected request.

For local recovery set `RECOVERY_TRANSPORT=file` and an explicitly local `RECOVERY_DIRECTORY` (default `.dev-messages`, gitignored). A request has the same generic external success response for known/unknown accounts and unavailable transport. Local JSON files contain the destination and one-time token; this is a development mailbox, not real email delivery. Confirm with `{token,newPassword}`; tokens expire after15min, are stored hashed, and consumption/password/session revocation commit together. File recovery is unavailable in production; a real delivery adapter/account is not supplied.

## Checkout, attempts and MOCK settlement

POST/orders requires expectedTotal (UAH, two decimal places), a stable per-restaurant checkoutKey, recipientName and recipientPhone, plus the existing address/items/payment method. Repeating the same customer/key/request returns its existing order. Reusing a key with different contents conflicts. A changed quote returns409/QUOTE_CHANGED with `error.details.quote`; the UI asks for explicit confirmation before retry. Successful restaurant groups leave the cart immediately. Once both order creation and online payment initialization are known to have succeeded, that exact logical group retires its key so a later identical purchase gets a new identity. Uncertain outcomes/reloads reuse the persisted key; payment retry identities are independent.

For explicit development online payments set `MOCK_PAYMENTS_ENABLED=true` and generate a private `MOCK_PAYMENT_WEBHOOK_SECRET` of at least32 characters. Do not commit it. Attempt identity, amount, currency and provider reference are available in payment details. The CREATE worker idempotently creates a local MOCK transaction by attempt ID. A callback payload contains eventId, paymentId, attemptId, providerPaymentId, status (PAID/FAILED), amount, currency, optional failureReason, and signature. Signature is HMAC-SHA256 over JSON of those eight fields in that exact order, with absent fields represented by null; use the exported mockCallbackSignature helper in the MOCK adapter. Unsigned callbacks and cross-provider references are rejected. This adapter does not move money.

A failed/cancelled payment can be retried with a new idempotencyKey; uncertain retry repeats the same key. Administrative status paths synchronize attempts too. Refund commands enqueue durable work and show refundPending; REFUNDED is set only after adapter confirmation. Late settlement of a cancelled order/payment triggers compensation without reopening fulfilment. Provider failures retain retryable operations and their errors.

## Courier and complaints

Admins use GET/admin/deliveries/assigned-orders and PATCH/admin/deliveries/orders/:orderId/reassign with `{courierProfileId,expectedVersion,reason}`. The admin panel exposes this flow. Transfer is allowed only while ASSIGNED_TO_COURIER before pickup. Capacity, current actor/target eligibility, history, durable assignment event and old/new assignee changes commit together; the old courier loses order chat access. Stale version, unavailable target or pickup races return409; other roles403.

Couriers use GET/courier/deliveries/available, PATCH/:orderId/claim, persisted GET/history, pickup/start/delivered and reject. Current courier ownership, version and one-active-delivery capacity are authoritative. A partial PICKED_UP/start failure resumes from PICKED_UP. PROBLEM reporting and canonical admin resolution preserve state history.

All signed-in role panels expose /complaints. Owners register their own order complaint with registrationKey. Admin starts review, optionally requests a restaurant response, then resolves/rejects with a reason. Actual restaurant staff responds only while WAITING_RESTAURANT. Every action sends expectedVersion and a stable commandKey. Repeated identical commands return their stored result; stale/different concurrent actions conflict.

## Verification

Use only disposable local *_test databases and an isolated Redis instance. Set explicit environment variables; the audit/e2e helpers reject missing or nonlocal database targets.

```powershell
$env:AUDIT_DATABASE_URL='postgresql://test:test@127.0.0.1:5432/localeats_test'
$env:DATABASE_URL_TEST=$env:AUDIT_DATABASE_URL
$env:DATABASE_URL=$env:AUDIT_DATABASE_URL
$env:AUDIT_REDIS_PORT='6379'
npm run prisma:validate # or npx --no-install prisma validate
npm run prisma:generate
npm run build
npm test -- --runInBand
npm run lab3:test
npm run test:audit
npm run test:e2e
```

Frontend: `npm ci`, `npm test`, `npm run build`, then `npx react-doctor@latest --verbose --scope changed`. Existing e2e fixtures are now prepared locally per suite and do not depend on obsolete demo seed names. No test helper migrates or resets an external database.

## Legacy payment upgrades (correction round1)

The ten-migration chain includes additive `20261212180000_legacy_payment_attempts`. Never edit checksums of a published/applied migration. It preserves existing payment/order identities, amount/currency, status and provider references, and creates one stable imported attempt only when none exists. PENDING/FAILED/CANCELLED/PAID/REFUNDED local CASH/MOCK are mapped without repeating provider creates. An imported PENDING payment never gets CREATE: a known unique local MOCK reference gets RECONCILE, while missing/ambiguous refs are explicitly reconciliation-required and initializing it returns409. CASH remains manual collection. Missing/ambiguous PAID evidence and unsupported bank providers return409 on refund instead of acknowledging zero work. Existing local MOCK settlement can be restored from persisted local facts; this does not assert a real bank settlement. A verified durable late PAID callback can repair its corresponding earlier local simulator inconsistency; REFUNDED remains terminal.

The payment details API exposes optional `attempts[].reconciliationRequired`; the UI tells the user that provider reconciliation is needed and no new charge was created. Supported legacy PAID CASH/MOCK refunds enqueue durable REFUND, stay PAID until the adapter acknowledges, then finish attempt/summary/order updates. Repeated late callbacks after a confirmed refund cannot reopen the attempt or fulfilment.

`test/audit-upgrade.spec.ts` uses the supplied disposable local server to CREATE/DROP generated scratch *_test databases, so the isolated test role needs CREATEDB. It executes the actual Prisma migration engine against the original schema, inserts legacy rows before later migrations, tests9->10, and separately deploys a fresh complete chain. It never resets the supplied database or touches another container/fixtures. Temporary migration directories and owned databases are removed after the tests. All host/port credentials come from AUDIT_DATABASE_URL; none is hardcoded in the test.

For correction-round verification use the newly created final disposable database rather than an earlier ephemeral draft database. The final delivered SQL was freshly applied as ten migrations; no applied/published migration metadata or checksum was changed. Exact DB credentials are intentionally not committed.

## Delivery contact visibility and problem reports (correction round2)

Courier available/history responses and terminal detail/mutation responses omit recipientName, recipientPhone and precise deliveryAddressText and expose contactsRedacted=true; location is cleared too. The available queue retains public restaurant/order/price information for acceptance. Only the current active courier gets delivery contacts. Customer-owner, authorized restaurant staff and admin retain their legitimate general delivery access; courier-only routes still enforce the courier role. UI notices explain redaction and do not recover alternate stale contact fields.

Creating a delivery problem locks the order, revalidates the reporter's current access/assignment and expected read version, then persists report, transition/history and event in the same transaction. Concurrent reassignment, release or pickup can require a409/reload instead of applying a stale report. Multiple OPEN reports are supported: the delivery stays PROBLEM until the last OPEN report closes. Resolution locks the same order and reloads the report; duplicate resolution is409. The last resolution restores ASSIGNED_TO_COURIER before pickup, DELIVERING after pickup. Historical independent OPEN reports on non-PROBLEM or terminal orders close without changing the order's status/version.

## Menu cache consistency (correction round2)

All seven menu/category create/update/delete/status mutation events have a stable production consumer `catalog.invalidatePublicCatalog`. Mutation204 commits the menu write and durable Outbox event. Public catalog cache invalidation follows after commit on the next normal1s worker cycle; cached reads can remain old until that cycle completes, or while Redis failure is retried. No Redis DELETE is executed inside the menu write transaction. Rollback publishes nothing. Successful invalidation permits subsequent cache hits to reflect committed values; failed invalidation stays unacknowledged and retries across restart.

Redis get/set remain best-effort for catalog reads. delete rejects errors for durable retry. The only production delete consumers are menu invalidation and the existing restaurant-status catalog invalidation; no request-path caller depends on previously swallowed delete errors. Existing independent subscribers remain registered.

`test/audit-review.spec.ts` exercises actual AppModule registration, listening-server HTTP and real local database transactions, controlled stale-snapshot/report-resolution races, rolled-back writes and cache failure/restart. Its cache-port fault injection is paired with an actual RedisCacheService failure regression. The existing catalog-cache e2e waits at most5s while invoking the real registered durable drain, verifies exact updated price and subsequent cache-hit content, and restores the fixture in finally. Tests never clear Redis directly to manufacture convergence.
