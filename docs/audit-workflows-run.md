# Running the remediated workflows

Use Node24+, the locked backend/frontend dependencies, PostgreSQL16 with PostGIS, and Redis. Copy backend `.env.example` to a private `.env`, set independent JWT secrets and DATABASE_URL, then use `npm ci`, `npm run prisma:generate`, `npm run prisma:migrate`, and `npm run build`. The migration command is for a database you explicitly choose; this remediation only exercised a new disposable local test database. Existing invalid duplicate active courier assignments must be resolved explicitly before the new capacity index can be applied; migrations do not silently discard orders.

## Workers and transaction ownership

The ordinary Nest startup (`npm run start:dev` / compiled start) starts the Outbox, payment-operation and restaurant-deadline workers through OnApplicationBootstrap. All intervals are1s, work is bounded, DB leases permit recovery after crashes, and shutdown stops new claims and awaits current work. Redis is advisory for assignment locking; PostgreSQL CAS/capacity constraints are authoritative. Per-handler Outbox receipts commit with handler DB effects, so retry after a crash does not duplicate notifications. Cache invalidation handlers are idempotent. Unknown persisted consumer identities remain retryable with an error, rather than being silently dropped.

`ORDER_DECISION_TIMEOUT_SECONDS` defaults to600 because source documents give a deadline without a duration. A decision is accepted only before its persisted deadline. Unpaid online orders remain unavailable for restaurant decisions. Timeout/cancel/reject persists terminal order history and coordinates pending payment cancellation or durable refund compensation.

## Authentication and recovery

Google/Apple authentication is removed. Existing JWTs without access type/session ID are rejected; users log in again to obtain session-bound tokens. Logout, blocked/deleted accounts and changed roles are checked on every protected request.

For local recovery set `RECOVERY_TRANSPORT=file` and an explicitly local `RECOVERY_DIRECTORY` (default `.dev-messages`, gitignored). A request has the same generic external success response for known/unknown accounts and unavailable transport. Local JSON files contain the destination and one-time token; this is a development mailbox, not real email delivery. Confirm with `{token,newPassword}`; tokens expire after15min, are stored hashed, and consumption/password/session revocation commit together. File recovery is unavailable in production; a real delivery adapter/account is not supplied.

## Checkout, attempts and MOCK settlement

POST/orders requires expectedTotal (UAH, two decimal places), a stable per-restaurant checkoutKey, recipientName and recipientPhone, plus the existing address/items/payment method. Repeating the same customer/key/request returns its existing order. Reusing a key with different contents conflicts. A changed quote returns409/QUOTE_CHANGED with `error.details.quote`; the UI asks for explicit confirmation before retry. Successful restaurant groups leave the cart immediately, and uncertain outcomes reuse their persisted local key.

For explicit development online payments set `MOCK_PAYMENTS_ENABLED=true` and generate a private `MOCK_PAYMENT_WEBHOOK_SECRET` of at least32 characters. Do not commit it. Attempt identity, amount, currency and provider reference are available in payment details. The CREATE worker idempotently creates a local MOCK transaction by attempt ID. A callback payload contains eventId, paymentId, attemptId, providerPaymentId, status (PAID/FAILED), amount, currency, optional failureReason, and signature. Signature is HMAC-SHA256 over JSON of those eight fields in that exact order, with absent fields represented by null; use the exported mockCallbackSignature helper in the MOCK adapter. Unsigned callbacks and cross-provider references are rejected. This adapter does not move money.

A failed/cancelled payment can be retried with a new idempotencyKey; uncertain retry repeats the same key. Administrative status paths synchronize attempts too. Refund commands enqueue durable work and show refundPending; REFUNDED is set only after adapter confirmation. Late settlement of a cancelled order/payment triggers compensation without reopening fulfilment. Provider failures retain retryable operations and their errors.

## Courier and complaints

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
