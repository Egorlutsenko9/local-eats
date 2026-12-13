# LocalEats audit remediation implementation plan

> For agentic workers: use the user's specified pipeline coder -> tester -> reviewer; exactly three agents in the current chat. Reuse those agents for fix/retest/review loops.

**Goal:** correct all 39 audit defects and implement the original MAPZ mechanisms reaffirmed by the user, removing OAuth sign-in.
**Architecture:** extend existing NestJS use cases/ports/Prisma adapters and React consumers, with authoritative transactional state, durable events and explicit workflow transitions.
**Tech Stack:** NestJS 11, Prisma 7/PostgreSQL, Redis, React/TypeScript; existing Jest/Lab3 suites.
**Spec:** `docs/superpowers/specs/2026-12-12-audit-remediation-design.md`.

## Global constraints

- Work only in branch `codex/localeats-audit-fixes`; base SHA 2063d9933408036c7527ce25c1d2182bbde464b6.
- No remote writes, deployment or external database mutation. Do not modify the original review snapshot or original LocalEats-Lab3 directory.
- Historical PDFs/Word remain unchanged. Source docs may be updated truthfully.
- All 39 findings have mapping in `docs/audit-remediation.md`; approved OAuth removal supersedes implementing OAuth security.
- Baseline failure is distinguished from new failure. Do not hide failures with test exclusions or weakened invariants.

## Review focus

- Concurrent state transitions, assignment and duplicate callback must have one authoritative outcome.
- Crash after state commit/before publication and after handler work/before ack must recover without loss/duplicate effects.
- Expired/reused tokens, role changes and old courier memberships must not grant access.
- Late payment after timeout/cancel must not resurrect fulfilment; compensation must be durable.
- Partial checkout/delivery network failure must resume without duplicate purchases or a stuck UI.

### Task 1: Authentication and access
Files: IAM controllers/use cases/ports/guards/repositories/module/schema/tests; frontend auth API/context/page; Communication membership checks.
- [x] Establish baseline and write failing authorization/recovery/OAuth-removal tests.
- [x] Remove OAuth end to end; add future-support copy.
- [x] Implement token/session/role/login/refresh fixes with typed DTOs and additive schema/migration.
- [x] Fix communication resource membership/current courier access; run focused tests.

### Task 2: Transactional state and durable events
Files: shared event ports/publishers/infrastructure, Prisma schema/migrations, Order/Payment/Delivery/Review repositories and use cases.
- [x] Add failing stale-write, rollback, duplicate-processing and retry/restart tests.
- [x] Implement transaction ownership and expected version/state across affected writes.
- [x] Implement Outbox, worker claim/lease/retry and per-handler deduplication; wire handlers and persistence boundaries.
- [x] Make review/rating and all status/history/event updates recoverable; run focused integration tests.

### Task 3: Payment workflow
Files: Payments entities/ports/use cases/providers/repos/controllers/DTOs/schema/migrations/tests; Order payment state and frontend checkout/payment UI.
- [x] Write tests for cross-provider spoof, duplicate callbacks, attempts, atomic Payment/Order, late settlement and refund failure/retry.
- [x] Implement durable attempt/idempotency/reconciliation/refund flow, secure MOCK callback and online-order fulfilment guard.
- [x] Align client quote confirmation, recipient contacts and partial-checkout recovery with backend; run tests.

### Task 4: Deadlines, courier workflow and complaints
Files: Orders deadline state/worker; Deliveries claim/release/status/problem use cases and DTOs; Complaints domain/application/persistence/controllers; schema/migrations; frontend role panels/API.
- [x] Write fake-clock deadline/decision race tests, claim capacity race, duplicate completion and complaint transition/version/access tests.
- [x] Implement restaurant timeout worker and compensation connection.
- [x] Implement self-claim and safe reassignment/release, resumable pick-up/start, PROBLEM resolution and persisted history.
- [x] Implement full complaint lifecycle and owner/staff/admin UI with reasons, timestamps and version contracts.
- [x] Wire pick-up/start notification events; run focused checks.

### Task 5: Catalog, profile and remaining UI corrections
Files: public restaurant/menu DTOs/mappers/schema; frontend api/foodApi.ts, context/AppContext.tsx, App.tsx and extracted small helpers/components/tests as useful.
- [x] Pin audited cases with focused failing tests, including 0.1*3 money, dirty-name polling, guest redirect and review error recovery.
- [x] Preserve real zero rating/availability/minimum/cuisine; filter reset/4.9; real restaurant name and selector for manager restaurants.
- [x] Fix CSS casing, phone callback, recovery errors, recipient data, current delivery selection, details/review and action controls.
- [x] Build/typecheck frontend and backend; update run instructions/config/migration notes.

### Task 6: Independent tester
- [ ] Freeze coder implementation; tester executes independent regression checks plus all existing suites/Prisma/builds.
- [ ] Tester adds meaningful missing tests if needed, records exact commands/results and gaps; no production fixes.
- [ ] Any failures go back to coder; tester retests actual corrected result.

### Task 7: Independent reviewer
- [ ] Reviewer applies `review-agent` to full diff against base, including migrations, wiring, tests, untracked files and production call paths.
- [ ] Findings return to coder, then tester and reviewer recheck sequentially.
- [ ] Deliver only after all scope is mapped and no unresolved actionable findings remain; report genuine environmental limitations.
