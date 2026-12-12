# LocalEats audit remediation

User instruction: implement the audit corrections, remove Google/Apple authentication entirely and show a future-support note in the UI. Original MAPZ designs for transactional Outbox, payment attempts, deadlines, complaint lifecycle and courier self-acceptance remain requirements. Execute with exactly three agents in this chat, sequentially coder -> tester -> reviewer.

## Authority and scope

- Base: current GitHub main `2063d9933408036c7527ce25c1d2182bbde464b6`, fetched 2026-12-12.
- Audit inputs: `D:/4 курс/tmp/localeats-audit-2026-12-12/audit-1.md`, `audit-2.md`, `audit-3.md`; remove three duplicate findings. Address all 39 distinct implementation findings, plus original MAPZ mechanisms explicitly reaffirmed by user.
- Documentation manifest: `D:/4 курс/tmp/localeats-audit-2026-12-12/documentation/manifest.json`. D11 (MAPZ team sprint2), D07 (Nazarii sprint2), D09 (Yehor sprint2) define original workflows; D01 defines Lab3's independent DeliveryOffer pricing policy, not a courier assignment offer. Treat these distinctions explicitly.
- Preserve current NestJS modular-monolith, Prisma/PostgreSQL, Redis and React/TypeScript architecture and normal user workflows. Do not edit historical PDF/Word reports or fabricate test/history evidence.

## Chosen approach

Repair existing modules and ports, extend persistence with additive migrations, wire required workers and UI flows through existing application boundaries. This keeps business ownership coherent. Do not build a parallel application or replace production guarantees with in-memory maps. Real bank credentials and external message/email provider accounts are not supplied; retain typed adapters and explicit development transports, with no false claim of real external settlement or email delivery.

## Behavior

1. Remove OAuth controller routes, DI registrations, login use cases and frontend API/context functions. Present noninteractive Ukrainian future-support copy, e.g. `Вхід через Google та Apple додамо в майбутньому.` No email-only bypass remains.
2. Recovery uses hashed expiring single-use token, transactional consume/password-update/session revocation, uniform request response and explicit configurable delivery transport. Invalid/expired/reused/racing tokens do not change passwords. Active JWT authorization validates current account, current role and live session/revocation; expired or invalid tokens produce 401. Refresh rotation is compare-and-swap and returns no unusable token. Uniform login failures and consistent temporary-block expiry.
3. All order/payment/delivery state writes use authoritative expected version/state and explicit conflict errors. Order+items+history+outbox persist in one transaction. Delivery assignment protects both order and courier capacity; failure to acquire a lock never grants access. Duplicate delivery completion does not double-count.
4. Persistent transactional Outbox owns event IDs, per-handler deduplication, retry/backoff and worker leasing/recovery. Persist event alongside authoritative state; publish after commit, acknowledge each handler only after success. Preserve cache/notification handlers. No separate precommit enqueue followed by unprotected state write. No fake globally atomic process-memory solution.
5. Payments support attempt identity/idempotency, only one active/final settlement per business operation, provider ownership/signature validation for callbacks, idempotent duplicates, atomic Payment/Order projection, cancellation/refund compensation and reconciliation. Keep CASH/MOCK adapters explicit; development MOCK callback must be authenticated/signed and cannot mutate CASH. Late payment of cancelled/rejected/timed-out order records settlement and triggers compensating refund workflow. Provider failures remain retryable and do not falsely mark a refund settled. Online orders are not restaurant-actionable before confirmed payment.
6. Restaurant decision deadline is persisted, checked at acceptance/rejection, resolved by a wired worker with version/state guard, and routes paid cancellation/timeout to compensation. Duration configurable; use a conservative documented default only if source documents give no duration. Clock injection/fake time tests.
7. Courier can list eligible ready orders, atomically claim one, pick up, start and finish, resume partial failure, decline/release safely; admin reassignment remains explicit. PROBLEM reporting/resolution changes order state with correct return path and event history. Distinguish this from Lab3 pricing DeliveryOffer.
8. Complaints have REGISTERED -> IN_REVIEW, optional WAITING_RESTAURANT -> IN_REVIEW, final RESOLVED/REJECTED with reason/date, expectedVersion conflicts and idempotent retries; resource-owner/staff/admin access checks, typed DTOs, persistence, routes and usable UI.
9. Communication checks actual restaurant membership and current assigned courier, removes/rejects former-courier access. Emit delivery status notifications for pick-up/start and deduplicate repeated events. Review+rating reliability uses transaction or durable outbox with retries; duplicate uniqueness maps to 409. Profile whitespace cannot bypass display-name validation.
10. Fix all audited frontend paths: case-correct CSS; guest-to-login preserves cart; protected dirty profile input; safe phone event handling; transmitted recipient contacts; money rounding/display; real rating/minimum/cuisine/availability; real restaurant names; exclude terminal rejected orders; manager restaurant selection; durable courier history; visible recovery errors; editable review form after validation failure; order details -> review; client cancel/manager reject/courier decline controls; filter reset and documented 4.9 threshold.

## Boundaries and data compatibility

Keep controllers thin and add application ports for required transactions/persistence. Existing repository/mapper patterns remain. Add nullable/defaulted fields and migration/backfill rather than destructive resets. Preserve data; no deploy or migration against an existing external database, no push/merge. Update source API docs and local run/config instructions for new fields, workers and development-only transports. Do not weaken checks to preserve obsolete tests: update them to the authorized contracts while retaining equivalent coverage.

## Acceptance and delivery

Every finding gets an entry with implementation/test evidence in remediation ledger. New regressions require Red -> Green evidence; real persistence/concurrency tests for atomicity where local infrastructure permits, with limitations recorded honestly. Backend unit + Lab3 + relevant e2e, frontend typecheck/build, Prisma validate/generate and migration compatibility. Tester independently verifies the coder output; reviewer uses review-agent on complete base-to-result diff and uncommitted/untracked files. Reuse the same three agents for fix loops. No push or publish without a further user request.
