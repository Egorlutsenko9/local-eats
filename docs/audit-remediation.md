# Audit remediation ledger

## Architecture-contract follow-up after b859624

User requested implementation first and only then an updated Word architecture diagram. The earlier three-role pipeline is complete; this follow-up is implemented and verified in the parent chat, without additional agents or remote writes.

- Catalog revision: `CATALOG_REVISION` / `PrismaCatalogRevision` provide the shared per-restaurant transaction lock and persisted revision. All category/item repository writes advance it inside the caller's mandatory UnitOfWork. Public/manager snapshots carry catalogVersion; checkout validates it under the same lock, stores it on Order and returns409/CATALOG_CHANGED with a current quote on mismatch. Inactive categories are unavailable to checkout as well as public menu browsing. Old ambiguous request keys keep their version; completed retries still return their existing order after later menu updates. Old/mixed-version carts require explicit refresh/confirmation in actual React checkout.
- IAudit: `AUDIT_JOURNAL_READER` / `PrismaAuditJournalReader` expose a read-only safe projection of committed Outbox facts. The admin controller/usecase/DTO graph provides ADMIN-only cursor pagination and type/date filters; the real admin dashboard includes a journal panel. Raw payloads, credentials, recipient contacts and infrastructure error strings are excluded. Known system actors are represented separately from unknown historic attribution. Indexed chronological/type access is added without changing earlier migration checksums.
- New schema changes are additive: catalog_revisions and nullable historical orders.catalog_version, plus audit read indexes. Historical orders retain null, existing restaurants start their newly introduced revision at0; no fabricated historical versions or settlements.
- Permanent verification: `test/audit-architecture.spec.ts` covers real HTTP/DB version conflicts at unchanged price, accepted-version persistence, completed-key replay after later edits, invalid versions, inactive categories, atomic rollback/context guard, separate-transaction menu-vs-checkout ordering, journal roles/privacy/pagination/period/cursor/no-write/commit visibility. `audit-review.spec.ts` now verifies each of the seven menu mutations increments the version once. `audit-upgrade.spec.ts` verifies original legacy orders retain null and imported restaurant revisions start at0. Frontend actual-component/API tests cover explicit confirmation, old carts, unchanged ambiguous retry keys, safe fallback behavior and journal pagination/error recovery.
- Validation before report editing: existing backend132 suites/670 tests, Lab3 7/81, e2e7/68 +4 pre-existing TODO and frontend7files/23tests passed. Full audit including the expanded architecture contract and unchanged guards is run on owned disposable PostGIS/Redis; exact final totals are recorded in the task report. Frontend lint remains58 pre-existing errors/3warnings, with no increased file/rule group and all new files clean. External bank/email constraints remain unchanged.

The report update must reflect the thirteen functional modules, UnitOfWork + PostgreSQL Outbox/receipts/IAudit, actual payment/deadline workers, catalog version and self-claim/reassignment. Rating recalculation remains atomic with review persistence; no separate asynchronous rating-repair consumer is claimed.

Base: 2063d9933408036c7527ce25c1d2182bbde464b6. Branch: codex/localeats-audit-fixes.
User method: exactly coder -> tester -> reviewer in this chat; same agents reused for fix loops.

## Preflight

| Tasks | Shared interface/files | Ruling |
|---|---|---|
| 1 / 2 | IAM schema and transactions | Separate account/session token state from shared outbox tables; one migration chain; coder owns both sequentially. |
| 2 / 3 | Payment/order status, Outbox | Task2 provides transaction/event capability; task3 uses it, no second event store. |
| 2 / 4 | Order version/status/history, Outbox | Deadline/claim/complaint transitions use same transaction and conflict model. |
| 3 / 4 | Late payment and timeout compensation | Persist refund/reconcile request; no fulfilment resurrection. |
| 1 / 5 | Frontend auth/recovery | OAuth deletion and token-based recovery contract are authoritative; no UUID recovery UI remains. |
| 3 / 5 | Checkout request contract | Expected totals, contact data and idempotent/resumable groups added end-to-end. |
| 4 / 5 | Courier/manager/admin panels | Existing role routing retained; add typed action APIs and recoverable intermediate states. |
| Tasks1–5 | Own test/code deliverables | Each has failing-test then implementation then focused verification; broad checks after integration. |
| 6 / 7 | Frozen diff and test evidence | Tester cannot fix production code; reviewer read-only; fixes route back to coder. |

Ruling: all 39 confirmed findings are in scope; the user's two annotations override earlier simplified architecture decisions.
Ruling: retain CASH/MOCK adapters with secure explicit dev callbacks; no unsupported claim of real bank/email integration. External providers require later credentials/config, while local workflows and their durable lifecycle are implemented.
Ruling: source documents with no concrete timeout use a configurable documented default, not an invented historical requirement.

## Execution

- [x] Fetched current GitHub main and created/attached isolated worktree.
- [x] Read original audit results, relevant MAPZ constraints and representative production transport/use case/repository/schema paths.
- [x] Coder implementation and finding-by-finding mapping (candidate pending independent tester/reviewer).
- [ ] Tester independent verification.
- [ ] Reviewer complete diff review.
- [ ] Fix/retest/review loop complete.

## Finding mapping

Coder: add all entries A1-01…A1-13, A2-01…A2-17, A3-01…A3-14, deduplicating checkout/rating/profile entries and separating incomplete requirements; mark only with code/test evidence, no blanket 'all fixed'.

## Coder checkpoint 1 (auth + transactional foundation)

- Red: `npm test -- --runInBand --silent jwt-auth.guard.spec reset-password.use-case.spec login-with-password.use-case.spec` -> 5 expected security failures (UUID-only reset accepted, expired JWT not 401, account-state enumeration).
- Green: `npm test -- --runInBand --silent modules/iam modules/communication` -> 32 suites, 141 tests.
- Real PostgreSQL Red: `npx jest --config test/jest-audit.json --runInBand` -> stale manager decision overwrote cancellation.
- Real PostgreSQL Green: same command -> 8 tests (stale decision, cross-repository state/outbox rollback, native repository rollback, outbox restart/dedup/Date, failed handler rollback, concurrent recovery consumption, blocked recovery, concurrent refresh rotation).
- `npm run build` passed after mandatory UoW constructor adaptation; `npm test -- --runInBand --silent modules/catalog modules/orders modules/payments` -> 26 suites, 154 tests before payment workflow expansion.
- Additive migration `20261212110000_durable_workflows` applied only to disposable local PostGIS16 DB; no external DB mutation.

| Finding | Implementation evidence | Regression evidence / state |
|---|---|---|
| A2-01 | IAM `PrismaRecovery`, token DTO/command, atomic token consumption/password/session revocation | recovery tests + real PostgreSQL race/blocking cases; token-only UI contract |
| A2-02 | OAuth routes, commands/usecases, DI and DTOs removed; UI future-support note | AuthController production graph and IAM suite |
| A2-03, A2-05 | JwtAuthGuard validates current Account and active session ID; signature errors ->401 | guard tests including current role and revoked session |
| A2-04, A2-08 | order manager IDs checked; conversation repository filters current resource membership, unread counts use same scope | communication membership unit suite + real former-courier membership/unread revocation test |
| A2-14 | refresh conditional rotation requires exactly one updated row | real concurrent rotation regression |
| A2-15, A2-16 | password login calls canLogin and returns uniform invalid credentials | login suite; expired temporary block follows domain policy |
| A1-01 | persisted Order version and conditional write + history transaction | real stale cancellation/decision regression |
| A1-03 | persisted Payment version and conditional write | conditional-write coverage plus concurrent callback and rollback integration checks |
| Original Outbox | application UoW binds all repositories; durable event rows, stable handler IDs, receipt+handler effects atomic, lease/retry lifecycle wired | actual DB rollback/restart/failure tests |
| A2-10, A2-17 | review/rating orchestration uses same UoW; unique insert maps to ReviewAlreadyExistsError | existing review suite; real concurrent review AVG/count, rollback and unique-conflict integration checks |

## Coder checkpoint 2 (payment)

- Red: `npm test -- --runInBand --silent handle-payment-webhook.use-case.spec` -> 2 expected failures: cross-provider CASH mutation, repeated PAID callback conflict.
- Additive `20261212120000_payment_attempts` applied only to disposable local DB; client generation and backend build passed.
- Payment-specific legacy fixtures are aligned to provider-bound, duplicate-acknowledgement and asynchronous-refund contracts; no test exclusion added.

## Complete confirmed-finding mapping

There are **39 distinct confirmed defects**: A1-01…11 + A2-01…17 + A3-01…14, minus three duplicate reports (A3-01=A1-11, A3-04=A2-12, A3-08=A1-10). A1-12/13 were incomplete requirements and are tracked separately below. File references are relative to backend `src/` or frontend `src/` unless stated otherwise. All entries name the actual production caller/boundary, rather than an unused helper.

| ID | Production correction | Verification evidence |
|---|---|---|
| A1-01 | `orders/domain/entities/order.entity.ts` version snapshot; `PrismaOrderRepository.saveWithHistory` CAS+history transaction; payment writer increments Order version | `test/audit-integration.spec.ts`: stale acceptance after cancellation rejects, history remains singular |
| A1-02 | `MockCardPaymentProvider` verifies configured HMAC over event/payment/attempt/provider reference/amount/currency/status; `HandlePaymentWebhookUseCase.executeVerified` checks actual provider | real unsigned/amount mismatch/CASH spoof regression; `audit-http.spec.ts` unsigned webhook400 |
| A1-03 | `PrismaPaymentRepository.update` checks persisted expected version, increments it and returns409 on stale write | real concurrent settlement and atomic projection rollback regressions; payment unit suites |
| A1-04 | payment/admin use cases run mandatory `UnitOfWork`; shared Prisma transaction binds payment, attempt, order projection and outbox | real Order-writer failure rolls Payment/callback receipt back; retry then succeeds |
| A1-05 | durable callback event IDs and attempt outcome comparison acknowledge duplicates; duplicate create/administrative repeats return recorded result | concurrent duplicate callback produces one callback receipt/paid event; payment e2e duplicate creation succeeds |
| A1-06 | `OrderPaymentCancellationService` synchronizes pending payment during order cancellation/rejection/timeout; ledger/worker persist reconciliation/refund; verified late settlement requests compensation | real late cancelled-order success/refund failure/retry preserves terminal order; persisted deadline test |
| A1-07 | required `expectedTotal` DTO -> CreateOrder command -> quote comparison; mismatch returns409/`details.quote`; checkout explicitly confirms changed amount | failing quote mismatch regression -> green; existing HTTP order e2e runs with confirmed integer-cent quotes |
| A1-08 | `foodApi.toDish` retains status; actual menu add button is disabled for unavailable/hidden items | frontend data regression and server unavailable-item e2e |
| A1-09 | public catalog query returns real `minOrderAmount`; frontend model and restaurant information use it | frontend adapter regression (220); actual public-catalog HTTP shape test |
| A1-10 | normalization preserves a real zero, with no name-based fabricated rating | frontend zero Green Bowl regression |
| A1-11 | persisted per-customer checkout key/fingerprint; frontend stable key journal + completion/removal after each successful group; payment initialization is resumable | frontend partial-group regression; backend order quote and persistence checks |
| A2-01 | token-only recovery command/DTO; random32-byte token stored as SHA256 with15min expiry; atomic active-account/token/password/session update; development file transport | UUID bypass Red->Green; actual HTTP UUID request400; concurrent consumption/session revoke and blocked-token tests |
| A2-02 | Google/Apple use cases/commands/DTOs/routes/DI removed; UI renders only future-support notice | full AppModule HTTP OAuth404; actual React guest/auth notice test |
| A2-03 | JWT includes access token type and session ID; narrow `CurrentSessionReader` verifies current account and unrevoked session, returns current role | guard role/revocation tests; real password session logout immediately invalidates access |
| A2-04 | conversation creation checks actual restaurant manager membership IDs, including before persisting a new participant | explicit foreign-manager negative unit test; full communication suite |
| A2-05 | signature/expiry/token-shape failures map to401 in `JwtAuthGuard` | expired-signature unit regression; invalid-JWT HTTP401 |
| A2-06 | failed Redis acquisition is a conflict; writer transaction conditionally reserves an eligible ONLINE courier with no active order; database partial unique index includes PROBLEM | real two-order capacity race, forced stale ONLINE bypass still rejected |
| A2-07 | delivery writer rechecks current courier/actor and uses expected Order version; completion/courier counter/event share UoW | concurrent completion yields one DELIVERED history row and one completed count |
| A2-08 | conversation reads/list/unread count apply current order-customer/staff/current-active-courier resource scope | real former-courier reassignment removes participant/read/list/unread access |
| A2-09 | delivery writer persists standard OrderStatusChanged events for pickup/start/completion; existing notification handler is registered in durable registry | full delivery HTTP lifecycle + notification delivery e2e; durable handler retry tests |
| A2-10 | review insert/update/delete and rating projection share UoW; target NO KEY UPDATE lock serializes AVG/count across different orders | real forced rating failure rolls review back; two concurrent reviews yield count2/AVG3 |
| A2-11 | empty/whitespace strings survive command normalization and explicit-null usecase branching, then reach CustomerDisplayName validation; explicit null remains distinct | round1 actual PATCH /customers/me rejects empty/whitespace400 and preserves saved name; explicit null204; profile/VO and Lab3 suites |
| A2-12 | profile dirty ref guards polling assignments; saving disables editing until the request resolves | actual React UnsavedNewName remains after5s polling |
| A2-13 | client reads current delivery before acting; ASSIGNED pickup and PICKED_UP start are separate recoverable steps; completion button only for DELIVERING | delivery HTTP lifecycle and frontend compiled typed flow |
| A2-14 | refresh rotation requires exactly one active, unexpired row updated; zero changes reject before returning tokens | real concurrent refresh rotation has one success |
| A2-15 | unknown/password-disabled/blocked/deleted/wrong-password return uniform InvalidCredentials | initial3 enumeration regressions -> green; auth HTTP unknown/wrong password tests |
| A2-16 | password login calls the domain canLogin policy, honoring expired temporary blocks | password/auth suites and current-session policy |
| A2-17 | Prisma review unique violations map to ReviewAlreadyExistsError/409 | real concurrent duplicate review: one succeeds, one409; existing duplicate review HTTP tests |
| A3-01 | duplicate of A1-11 | same partial-checkout regression and persisted key flow |
| A3-02 | App imports the exact tracked `./App.css` filename | frontend TypeScript/Vite production build |
| A3-03 | AuthPage excludes guest authentication from redirect; header guest login navigates without logout/cart clearing | actual React guest remains on/auth; context cart untouched by navigation |
| A3-04 | duplicate of A2-12 | actual dirty-profile polling regression |
| A3-05 | phone change handler captures the DOM input before scheduling cursor work | production event handler inspection + frontend build |
| A3-06 | checkout recipientName/recipientPhone travel through request DTO/command/domain/Prisma/read DTOs; courier views expose saved contacts | typed frontend/backend builds and real order HTTP contract |
| A3-07 | cart adds integer minor units; checkout confirmed total also adds fees in minor units; visible money uses Ukrainian2-decimal formatter | 0.10×3 regression; HTTP decimal-quote validation found and corrected during e2e |
| A3-08 | duplicate of A1-10 | actual-zero normalization regression |
| A3-09 | Order repository includes actual restaurant relation name; detail/list/delivery DTOs expose it; manager query also maps explicit membership names | actual DTO graph/build and real order detail HTTP tests |
| A3-10 | active selection excludes REJECTED_BY_RESTAURANT consistently in both customer status paths | production status selection + frontend build |
| A3-11 | all managed restaurants are queried; manager selector filters explicitly rather than taking index0 | typed `getManagedRestaurants`/`getOrdersRestaurant` and manager panel build |
| A3-12 | courier history is queried from persisted DELIVERED orders and displayed after reload | backend persisted history route + real delivery lifecycle; frontend read flow |
| A3-13 | AuthPage catches recovery errors into visible localError while preserving inputs | actual React Network unavailable recovery test |
| A3-14 | review form remains mounted on submission error, with comment maxlength and editable values | actual React server-error/corrected-comment regression |

## Original requirements and additional UI acceptance

| Requirement | Implemented production path | Evidence |
|---|---|---|
| Transactional Outbox (D11) | mandatory application UoW; shared Prisma ALS transaction, native array transaction preserved outside UoW; OutboxEvent + stable handler IDs + OutboxReceipt; bootstrap worker leasing/retry/backoff and graceful shutdown | real state/event rollback, direct repository rollback, Date revival, handler rollback and restart/dedup tests; full AppModule boot |
| Payment attempts/reconciliation/refund (D09/D11) | PaymentAttempt/Callback/Operation tables and relational ownership; partial unique pending attempt; wired CREATE/RECONCILE/REFUND worker; attempt-ID idempotent CASH/MOCK adapters; typed attempt/refund progress in payment UI; failed/cancelled retry keys | real secure callback/concurrency/late compensation/provider-failure tests; all payment unit/e2e suites |
| Online order confirmation (D09/D11) | unpaid online orders are hidden from restaurant lists and cannot be accepted/rejected by domain transitions; checkout starts the durable payment workflow | domain guards, production query, full module compilation |
| A1-12 restaurant deadline | persisted deadline with10min configurable default, decision guards, injected-clock expiry worker with CAS/history/payment compensation | real fake-clock repeated timeout and payment cancellation test |
| A1-13 cuisine (also A3 incomplete requirement) | persisted cuisine property across create/update/query; existing/demo seed Green Bowl=Здорова їжа; no city-string substitution | public query DTO + frontend cuisine filters/build |
| Full complaints (D07/D11) | registration -> review -> optional waiting/restaurant response -> review -> final reason/date; strict versions; concurrent duplicate command serialization and stored result; owner/staff/admin authorization; `/complaints` typed role UI |5 lifecycle domain tests; real idempotent/concurrent/stale/access/history regression; full graph HTTP boot |
| Self-claim/release/history (D09/D11) | courier available/claim/history routes + actual identity/capacity checks; decline safely releases assignment; manager/admin assignment remains; PROBLEM state and resolution use canonical application path for both admin routes | real claim/completion races; full delivery e2e and compiled courier action controls |
| Profile history -> details -> review | native modal dialog reads actual order details, delivered order links to review with selected orderId | typed UI flow/build; existing review creation e2e |
| Customer cancel / manager reject / courier decline | owner details cancellation, manager reject control, assigned courier decline control wired to real APIs | existing cancellation/delivery e2e and builds |
| Filters reset /4.9 threshold | explicit4.9 option and reset action clears query/cuisine/rating together | frontend compiled filter path |

## Latest verification and candid limits

- Backend full unit run: **132 suites /668 passed** before the final additional foreign-manager unit regression; final exact rerun recorded below.
- Lab3: **7 suites /81 passed**. The original Windows glob failed to discover tests under the `.codex` path; portable testRegex corrected discovery without excluding cases.
- Existing HTTP e2e: **7 suites /68 passed /4 pre-existing TODO**, with isolated self-contained fixtures and approved quote/idempotency contracts. The four TODO labels remain historical duplicates; the actual delivery-flow suite exercises those transitions.
- Audit persistence/full-Nest HTTP: **2 suites /23 passed** using disposable PostGIS16 + Redis7.4. Includes native repository rollback, cross-module rollback, restart/retry, races, resource access, actual OAuth404 and actual login/logout.
- Frontend: **2 files /8 passed**, TypeScript + Vite build passed. React Doctor changed scan initially reported6 new diagnostics; after targeted fixes it reported **no issues**, score58 (previous56). Final scan after staging new files follows below.
- PostgreSQL adapter emits a pg deprecation warning about overlapping client queries in some Prisma transaction internals; tests pass. This is recorded rather than hidden.
- CASH/MOCK are explicit local/dev adapters; there is **no claim of real bank settlement or external email delivery**. Recovery file transport is disabled in NODE_ENV=production. No external database was migrated, no remote service changed, no push/merge/deploy.
- All original PDF/Word reports, original checkout and audit snapshot remain untouched. Source run/config notes below explain the new contracts rather than rewriting historical evidence.

## Coder final verification (formatted candidate)

- `npm run prisma:validate` -> valid schema.
- `npm run prisma:generate` -> Prisma7.8.0 generated only inside this worktree.
- `npm run build` (backend) -> passed.
- `npm test -- --runInBand --silent` -> **132 suites /669 tests passed**.
- `npm run lab3:test` -> **7 suites /81 tests passed**.
- `npm run test:audit` with explicit disposable local AUDIT_DATABASE_URL/AUDIT_REDIS_PORT -> **2 suites /23 tests passed** (includes full AppModule HTTP boot, concurrent checkout key/contact persistence and administrative settlement/cancel compensation).
- `npm run test:e2e` with explicit disposable DATABASE_URL_TEST/AUDIT_REDIS_PORT -> **7 suites /68 passed /4 existing TODO**, no omitted suite.
- `npx --no-install tsc --noEmit --pretty false` -> passed; checks backend tests too; obsolete test fixtures were given their required current-user fields rather than excluding them.
- Frontend `npm test -- --reporter=dot` -> **2 files /8 tests passed**; `npm run build` -> passed.
- Final staged-file React Doctor scan includes the new complaint component and reports existing large components in App.tsx plus the deliberately sequential checkout-group loop. These are reviewed maintainability/ordering observations, not suppressed. The actual new missing submit-button type was fixed. Initial changed scan score56; final staged-file scan score**57**, with5 large-component maintainability warnings and1 deliberate sequential-loop observation. A sequential group loop is intentional: commit/remove one group before attempting the next and stop on failure; its regression checks the partial-failure behavior.
- Read `docs/audit-workflows-run.md` for exact worker startup, transport settings, API contract and isolated test instructions. The only deployed transport implementations remain explicit CASH/MOCK and development recovery files.

## Independent tester correction round1

The first candidate1231807 was rejected by the tester. Its passing unit/build gates did not prove checkout key retirement, genuine old-schema payment upgrades, superseded-attempt refund progress, HTTP profile whitespace, or administrative reassignment. The following corrections supersede the earlier evidence for those paths. All39 original finding mappings above remain applicable; this table adds the tester's seven concrete findings and their permanent boundary regressions.

| Finding | Production correction | Permanent verification |
|---|---|---|
| T1 (A1-11/A3-01) | `utils/checkout.ts` reads a validated local journal and conditionally retires only the completed fingerprint/key; `App.tsx` retires after known order/payment initialization and group removal. Ambiguous checkout and payment-page retry identities remain persisted. | `src/checkout-lifecycle.test.tsx`: actual App fresh identical purchase gets new key; uncertain checkout retains key; new observed failed attempt changes payment key; uncertain payment request retains key. Initial1 failure/3 passes ->4 passes. |
| T2 (original payment compatibility) | NEW additive `20261212180000_legacy_payment_attempts` imports a stable attempt only for summaries with no attempt, preserving IDs, status, amount, currency, refs and timestamps. Only explicit local MOCK facts with unique recorded refs are reconstructed. All legacy CREATE counts are0, including missing-ref PENDING MOCK; known-ref PENDING reconciles. Missing/ambiguous/real-provider evidence requires explicit409; typed `reconciliationRequired` is visible in payment UI. Runtime missing-attempt or contradictory refund state cannot acknowledge success. | `test/audit-upgrade.spec.ts`: real migration-engine original2 -> insert legacy data ->9 -> insert additional legacy/verified-callback data ->10, then repeated deploy; all status shapes CASH/MOCK, EUR/USD minor amounts, missing/colliding refs, unsupported STRIPE, eventual adapter-confirmed refund, post-upgrade missing-attempt409, no duplicate CREATE and explicit pending initialization409. Separate fresh10-migration database completes CASH collection/refund. Initial attempts0/refund failure ->4 tests pass. React payment page shows reconciliation without creating a charge. |
| T3 (original late-settlement compensation) | Verified MOCK callback validates simulator identity/money and persists settlement before branching to older-attempt compensation. REFUNDED is terminal before older/latest routing. Adapter refund validates exact identity/money and acknowledges settlement; the current attempt's projection remains unchanged. Migration repairs earlier contradictory local simulator facts only when a durable verified PAID callback exists. | `test/audit-integration.spec.ts`: FAILED A -> B PENDING and B PAID -> signed late A PAID; forced provider refund failure, new worker retry -> A/simulator REFUNDED, B unchanged; old/new-event callback repeats remain final. Initial2 failures ->2 passes. |
| T4 (A2-11) | `UpdateCustomerProfileUseCase` distinguishes explicit null from empty string instead of testing truthiness. Empty/whitespace reaches domain validation; legacy restoration stays unchanged. | `test/audit-http.spec.ts`: actual register/login/profile PATCH,400 for empty/whitespace with persisted SavedName unchanged, explicit-null204 and null GET. Initial204 instead of400 ->pass. |
| T5 (original administrative reassignment) | `AdminDeliveryReassignment` port + Prisma adapter and `ReassignCourierUseCase`; guarded ADMIN GET assigned-orders/PATCH reassign; validated target/version/reason. One UoW locks order and sorted courier rows, checks active target user/profile/capacity, CAS-swaps pre-pickup assignment, saves actor/old/new/reason history and durable assignment event, clears new location and safely releases old capacity. Typed API + admin panel selects current assignment/new courier/reason. | Actual HTTP regression: missing endpoint404 ->ADMIN200; unauthenticated401 and other roles403; stale/concurrent reassignments, unavailable-target rollback, forced event failure rollback, old/new chat access, blocked old courier releaseOFFLINE, pickup race and after-pickup409, active capacity<=1. Actual React admin form submits displayed version, target and reason then refreshes. |
| T6 | Checkout journal uses a returning parser and const keys, removing overwritten initialization without lint suppression. | Targeted ESLint0 errors; actual checkout lifecycle tests. |
| T7 | Complaint initial effect awaits a pure fetch and applies results only in guarded promise callbacks; event refresh reuses fetching without synchronous effect state reset. | Targeted ESLint0 errors; frontend build and full React suite. |

### Round1 gates

- Backend `npm test -- --runInBand --silent`:132 suites/669 tests passed in the final rerun.
- `npm run test:audit`:3 suites/31 tests passed on a newly created disposable local database, including full Nest HTTP boot, both upgrade/fresh migration paths and concurrency/rollback regressions.
- `npm run build`, `npx --no-install tsc --noEmit`, Prisma validate/generate: passed. Prisma client generated only in this worktree.
- Existing `npm run test:e2e`:7 suites/68 passed/4 pre-existing TODO; `npm run lab3:test`:7 suites/81 passed. These broader checks preceded the final conservative missing-reference refinement; affected audit/create-payment tests were rerun afterwards.
- Frontend `npm test -- --reporter=dot`:4 files/14 tests passed; `npm run build`:passed; targeted ESLint on all new/corrected round1 files:0 errors. Full lint remains58 errors/3 warnings, all in pre-existing large App/context/API code (first candidate60/3; original baseline63/3); no suppression or exclusion added.
- React Doctor `--verbose --scope changed --base 1231807 --include-untracked`:score58/no new issues (previous candidate57). Final source scan also reported58/no new issues.
- Before/after Red cases used the actual React lifecycle, actual protected HTTP boundaries and genuine pre-upgrade persisted rows, rather than only helper/VO mocks.

Only explicit CASH/local MOCK adapters are supported. A missing or ambiguous historical external provider record is surfaced for reconciliation; no real bank confirmation, refund or email delivery is fabricated. No tester upgrade fixtures, external database, original source checkout or audit snapshots were changed. No push/merge/deploy.

## Independent reviewer correction round2

Reviewer round1 inspected the complete candidatec54f22b and confirmed four introduced defects; the original39 findings and T1–T7 were otherwise accounted for. The coder correction below preserves those earlier mechanisms and adds real boundary/interleaving regressions. No schema migration is needed; the ten committed migrations are unchanged.

| Finding | Production correction | Permanent Red -> Green evidence |
|---|---|---|
| R1: recipient contacts outside active delivery | `delivery-contact-projection.ts` explicitly redacts recipientName/recipientPhone, precise address and location from unclaimed/history/terminal courier views. Queue service and detail usecase apply actor/context policy, and `DeliveryResponseDto.fromCourierView` guards every courier response, including release and DELIVERED mutation responses. JSON omits redacted contact/address properties. Current active courier keeps contacts; owner/staff/admin retain legitimate general delivery access. Frontend preserves contactsRedacted without recovering alternate stale fields or inventing identity, and shows a privacy notice. | `test/audit-review.spec.ts` serializes actual available/history/both detail aliases, exact recipient/address/geography sentinels and foreign role denial; executes real pickup/start/delivered and checks terminal response too. Initial queue serialized secrets and terminal mutation serialized secrets -> no secrets/recipient fields after correction; current active courier and owner/staff/admin remain usable. `src/delivery-redaction.test.ts` checks alternate stale fields and geo cannot repopulate a redacted order. |
| R2: stale problem reporter can affect new assignee | Report always calls authoritative writer, even for an existing PROBLEM. The writer locks the order, checks the caller's read version and actual current actor/assignment/resource access, then transitions if needed. The order lock stays owned by the application UoW until report/history/outbox commit. | Actual listening-server HTTP tests pause A's first reader snapshot, independently commit admin reassignment to B, resume A ->403/409 and no report/history/problem-event side effects; B can report201. Release/pickup interleavings also reject stale snapshots. Initial A response201 and B order PROBLEM -> rejected with B state intact. |
| R3: multiple/legacy OPEN reports cannot all resolve | Report and resolution share the order row lock. Resolver reloads its report after locking, closes it, counts remaining OPEN reports, and restores from PROBLEM only for the last OPEN report. Restoration chooses ASSIGNED_TO_COURIER before pickup or DELIVERING after pickup. Legacy OPEN reports on non-PROBLEM/terminal orders close without inventing a status/version transition. Duplicate resolution remains409. | Real HTTP sequential and concurrent two-report resolutions, report-insert versus final-resolve under two independent transactions, before/after-pickup restoration, assigned/delivered historical independent rows, other-role403, duplicate409 and forced publication failure rolling state/report/history/outbox back together. Initial first close resumed too early and concurrent second close409 -> every OPEN report closes and exactly one real restoration occurs. |
| R4: precommit cache deletion can cache old menu for60s | All seven category/item create/update/delete/status commands now only persist their existing domain events within UoW. `CatalogModule` registers stable `catalog.invalidatePublicCatalog` consumers for every relevant event; `OnMenuCatalogChangedHandler` deletes the exact public catalog key after commit. Redis delete failure rejects so Outbox cannot acknowledge stale data; get/set remain fail-soft. Existing restaurant-status subscriber remains registered. | Initial exact cached status AVAILABLE after committed UNAVAILABLE and empty handlerIds -> correct UNAVAILABLE cache hit after actual registered drain. Real DB + listening HTTP precommit refill, all seven actual mutation endpoints, rollback without invalidation/event, cache-provider failure leaving no receipt, fresh production Nest graph retry and converged repeated hits. Actual Redis adapter failure regression initially silently resolved -> now rejects. Existing catalog e2e preserves exact price/fresh cache-hit assertions using bounded real-consumer convergence and finally restores fixture. |

The new `test/audit-review.spec.ts` has14 boundary/interleaving cases. Its server listens on an ephemeral localhost port before entering any UoW; this prevents Supertest from creating a server resource inside the test transaction and inheriting AsyncLocalStorage. Concurrent report/reassignment/resolution requests therefore run in distinct database transactions. Cache failure is injected at the cache port while the actual production subscriber registry, durable database operations, receipts and restart are exercised; a separate actual RedisCacheService regression proves failures propagate rather than being swallowed.

### Round2 consistency and compatibility

Catalog invalidation is intentionally asynchronous after commit. A menu mutation204 means the DB/event transaction committed; an old public cache hit may remain until the next Outbox cycle (normal interval1s), or longer while Redis is unavailable and the durable consumer retries. Once the registered consumer succeeds, repeated cache hits reflect the committed menu. The correction does not promise synchronous invalidation inside the write transaction. Rolled-back mutations create no invalidation event and leave the cache unchanged.

Production delete-call tracing found only the new menu consumer and existing OnRestaurantStatusChangedHandler. Both execute as durable after-commit consumers; there is no remaining request-path/noncatalog best-effort delete caller whose outcome becomes a false API failure. Redis get/set behavior and deleteByPattern are unchanged. No independent subscription was removed.

### Round2 verification

- `npm test -- --runInBand --silent`:132 suites/670 tests passed; added real Redis invalidation failure regression, preserved all prior units.
- `npm run test:audit`:4 suites/45 tests passed using explicit disposable local final DB/Redis, including14 new reviewer cases and all previous31 persistence/HTTP/upgrade cases.
- Backend `npm run build` and `npx --no-install tsc --noEmit`:passed. Prisma schema unchanged; `npm run prisma:validate`:passed.
- Existing `npm run test:e2e`:7 suites/68 passed/4 pre-existing TODO after updating the obsolete immediate-cache assertion to actual durable-consumer convergence. No suite or assertion was excluded. `npm run lab3:test`:7 suites/81 passed.
- Frontend `npm test -- --reporter=dot`:5 files/15 tests passed; `npm run build`:passed; full ESLint stays58 errors/3 warnings in existing App/context/API code. No suppression added. React Doctor changed-source scan againstc54f22b:score58/no new issues.
- Expected forced500 publication failures are logged by the production exception filter in rollback tests. The previously documented pg adapter deprecation warning remains; neither is hidden.
- No new migration, published checksum alteration, external database/provider/email change, push/merge/deploy, additional agent/chat or modification of tester-owned upgrade fixtures.
