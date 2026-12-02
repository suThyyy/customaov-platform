# Phase B local implementation review — 2026-12-01

> Final PO-approved closeout: scoped local commits, cleanup-branch pushes and Draft PRs to dev are now authorized; merges/deployment remain prohibited. Earlier uncommitted/unpublished statements below describe the pre-approval checkpoint. Final corrections update eight legacy API comments and add missing-emailAuth fail-closed coverage without auth runtime changes. Fresh suite: 50 frontend files / 354 tests plus 104 shared tests (458 total). The combined PR tree is the validation unit; intermediate removal commits are review boundaries, not independently releasable builds. Native PostgreSQL/private fixtures remain BLOCKED; hosted E2E is NOT RUN. Exact commit/PR evidence is recorded in the Draft PRs.

## Checkpoints and stop boundary

- Backend Phase A: `570454b313f328420baeb7c797ad4db901d9bb5c`.
- Frontend Phase A: `121c517c8e2fa917c2f61a15f23e20b4c35ea74f`.
- Phase B is uncommitted. No push, PR, merge, branch deletion, Pages disabling, deployment, database inspection/mutation or migration replay.
- Branches remain `chore/post-release-cleanup-be` / `chore/post-release-cleanup-fe`.
- Backend `todo.md`, local env/debug files, historical AGENTS archive and ignored user data remain intact. Git index remains empty.

## Functional outcome

Backend is Supabase source/security/verification; frontend is React + Mock + Supabase SDK. The Fastify service is not moved to Backend. Historical Drizzle files are archived there with original bytes and a separate manifest. Unsupported API transport is gone, while shared contracts/mocks remain.

Detailed architecture/trees: [Frontend separation](ARCHITECTURE_SEPARATION.md); Backend `docs/ARCHITECTURE_SEPARATION.md`.

## Current validation

| Check | Result | Evidence |
| --- | --- | --- |
| Backend Node | PASS | 35 tests |
| Backend PGlite | PASS | Phase 3 BO3/5/7 |
| Backend dependency ownership | PASS | pg and PGlite resolve from Backend node_modules; no Frontend resolver references |
| Native foundation / Room Modes / admin correction / audit | BLOCKED | HUY31_PG_BIN not configured; no complete authorized runtime |
| Native concurrency | BLOCKED | optional embedded-postgres deliberately not installed |
| Live-parity replay | BLOCKED | ROOM_MODES_LIVE_AUDIT private fixture absent; fingerprint fixture also unavailable |
| Frontend typecheck | PASS | tsc -b |
| Root lint/shared typechecks | PASS | zero errors; two existing react-refresh warnings |
| Full root suite | PASS | 353 frontend + 15 team-core + 89 contracts = 457 tests |
| Root build | PASS | existing command unchanged |
| Supabase-mode build | PASS | mode selected explicitly; no hosted mutation |
| Mock-mode build | PASS | mode selected explicitly |
| Role browser | PASS | 84 checks, 390/768/1280/1440, zero Supabase requests |
| Quick Team browser | PASS | four widths, Random/Tier/Rank, swap/regenerate/copy/reset, zero Supabase requests |
| Room Modes browser | PASS | 59 checks, four widths, BO1/3/5/7, NORMAL, FIFO-related lineup operations, history |
| Invite offline browser | PASS | 390/1440, injected in-memory RPC; not hosted Supabase acceptance |
| Auth browser | PASS | existing session/guard/login/reload/logout/public tournament script |
| Chrome DevTools MCP | PASS | isolated Mock Quick Team/Community pages render; no overflow at actual viewport 500px, no current console warnings/errors or fetch/XHR |
| Hosted Supabase / Preview / Production E2E | NOT RUN | no Production business mutations |

Chrome's requested narrow window produced an actual 500px viewport; real 390px coverage is Playwright evidence. During shared-package rebuild a stale module URL briefly returned 404; fresh navigation after build loaded correctly with a clean console. No code workaround or error suppression was introduced.

Supabase bundle emits a >500kB chunk warning; Vite also emits existing third-party Zod pure-comment warnings. Build succeeds; bundle optimization is outside cleanup scope.

Root lockfile removes 166 obsolete package paths, adds no package paths and changes no surviving package versions. CI YAML and Vercel configuration remain byte-identical.

## Safety verification

Final observed status: Backend 8 modified / 29 deleted / 14 new Phase B files, plus the untouched untracked `todo.md`; Frontend 36 modified / 104 deleted / 2 new documents. Both indexes are empty. High-confidence credential scanning covered 88 surviving/new Backend files and 427 Frontend files (including comparison against the local publishable key); no findings. Local env/debug hashes match the pre-cleanup snapshot. Active documentation local links: 10 files checked, zero broken links. `git diff --check` passes in both repositories.

Remote verification with `git ls-remote` confirms unchanged Backend dev `58bbb3b8128cac80c1538e25b330fd3b8258a95e` / main `8b4e60a8885ad56e92f96e956c08f4018ee2c51b`, Frontend dev `e9bc6e1a8a7e813df57f5d942a5cad24bfc79686` / main `87be3e3426361727a303092a64226a3ae905a682`. Other local/remote-tracking refs and tags match the start snapshot except the two authorized cleanup checkpoint commits. Stale worktree metadata is preserved.

The temporary Mock server on port 5184 used for verification was stopped; the user's existing server on 5174 was not stopped or reconfigured.

- All 27 `db/migrations/*.sql` and historical `db_script.sql` are byte-identical to pre-Phase-B.
- Nine Room Modes checksums match the approved release register.
- Nine original Drizzle archive files match their source SHA-256.
- No migration replay or release-gate operation.
- No runtime source change to Quick Team, Supabase RPC implementations or HUY-23 open-room components; only the obsolete accepted-source test expectation changes inside Supabase tests.
- No new PostgreSQL executable, Docker, WSL, machine settings or server installed.
- Native failures are environment BLOCKED, not database PASS.
- GitHub Pages can continue serving its prior deployed site until an administrator retires it separately.
- External API consumers and local API-mode env configuration require intentional migration before publishing this removal.
- Remote dev/main/feature refs remain unchanged; Phase A commits are local.

## File-by-file inventory

Status D = tracked deletion; M = tracked modification. Unprefixed paths were untracked additions when captured. Backend todo is explicitly excluded. The lists include approved Phase B source and documentation changes; no files were staged.

### Backend

```text
M	README.md
D	assets/arena-battleground.png
D	auth-integration.js
D	auth-test.html
D	auth-ui.js
D	css/room.css
D	css/style.css
D	data/members.json
D	firebase-rules.json
D	index.html
D	nhac-xo-so.mp3
D	profile-ui.js
D	randomizer-core.js
D	room-api-core.js
D	room-controller.js
D	room-ui.js
D	roomApi.js
D	script.js
D	supabaseAuth.js
D	supabaseProfile.js
M	tests/admin-correction.postgres.mjs
D	tests/auth-integration.test.js
D	tests/auth.test.js
M	tests/helpers/huy31-local-postgres.mjs
M	tests/huy31-foundation.postgres.mjs
M	tests/platform-roles.postgres.mjs
D	tests/profile-api.test.js
D	tests/profile-ui.test.js
D	tests/randomizer.test.js
D	tests/room-api.test.js
D	tests/room-browser-smoke.mjs
D	tests/room-integration.test.js
M	tests/room-modes-audit.postgres.mjs
M	tests/room-modes-live-parity.postgres.mjs
M	tests/room-modes-v2.postgres.mjs
D	tests/room-ui.test.js
D	thiet-ke-boc-tham-lien-quan-v2.md
db/legacy/fastify/README.md
db/legacy/fastify/README.original.md
db/legacy/fastify/SHA256SUMS
db/legacy/fastify/migrations/0000_tough_timeslip.sql
db/legacy/fastify/migrations/0001_confused_scourge.sql
db/legacy/fastify/migrations/0002_conscious_machine_man.sql
db/legacy/fastify/migrations/meta/0000_snapshot.json
db/legacy/fastify/migrations/meta/0001_snapshot.json
db/legacy/fastify/migrations/meta/0002_snapshot.json
db/legacy/fastify/migrations/meta/_journal.json
db/legacy/fastify/scripts/migration-template.sql
docs/ARCHITECTURE_SEPARATION.md
package-lock.json
package.json
```

### Frontend

```text
M	AGENTS.md
M	CONTRIBUTING.md
M	README.md
D	base-backend-api/.agent/rules/01-backend-core-conventions.md
D	base-backend-api/.agent/rules/02-contracts-and-api.md
D	base-backend-api/.agent/rules/03-service-pattern.md
D	base-backend-api/.agent/rules/04-security-rules.md
D	base-backend-api/.agent/rules/05-database-drizzle.md
D	base-backend-api/.agent/rules/06-testing-rules.md
D	base-backend-api/.agent/rules/09-project-structure.md
D	base-backend-api/.agent/workflows/add-api-endpoint.md
D	base-backend-api/.agent/workflows/add-migration.md
D	base-backend-api/.agent/workflows/code-review.md
D	base-backend-api/AGENTS.md
D	base-backend-api/README.md
D	base-backend-api/drizzle.config.ts
D	base-backend-api/package.json
D	base-backend-api/src/app.test.ts
D	base-backend-api/src/app.ts
D	base-backend-api/src/auth/auth.test.ts
D	base-backend-api/src/auth/csrf.ts
D	base-backend-api/src/auth/password.test.ts
D	base-backend-api/src/auth/password.ts
D	base-backend-api/src/auth/plugin.ts
D	base-backend-api/src/auth/routes.ts
D	base-backend-api/src/auth/session.ts
D	base-backend-api/src/config.test.ts
D	base-backend-api/src/config.ts
D	base-backend-api/src/db/client.ts
D	base-backend-api/src/db/db.test.ts
D	base-backend-api/src/db/migrate.ts
D	base-backend-api/src/db/schema.ts
D	base-backend-api/src/db/seed-data/activities.ts
D	base-backend-api/src/db/seed-data/players.ts
D	base-backend-api/src/db/seed-data/rooms.ts
D	base-backend-api/src/db/seed-data/text.ts
D	base-backend-api/src/db/seed-data/tournaments.ts
D	base-backend-api/src/db/seed.ts
D	base-backend-api/src/realtime/hub.ts
D	base-backend-api/src/realtime/plugin.ts
D	base-backend-api/src/realtime/realtime.test.ts
D	base-backend-api/src/routes/activities.test.ts
D	base-backend-api/src/routes/activities.ts
D	base-backend-api/src/routes/registrations.test.ts
D	base-backend-api/src/routes/registrations.ts
D	base-backend-api/src/routes/room-host.test.ts
D	base-backend-api/src/routes/rooms.test.ts
D	base-backend-api/src/routes/rooms.ts
D	base-backend-api/src/routes/search.test.ts
D	base-backend-api/src/routes/search.ts
D	base-backend-api/src/routes/tournament-bracket.test.ts
D	base-backend-api/src/routes/tournament-bracket.ts
D	base-backend-api/src/routes/tournaments.test.ts
D	base-backend-api/src/routes/tournaments.ts
D	base-backend-api/src/routes/users.test.ts
D	base-backend-api/src/routes/users.ts
D	base-backend-api/src/server.ts
D	base-backend-api/src/services/activities.ts
D	base-backend-api/src/services/bracket/derive.test.ts
D	base-backend-api/src/services/bracket/derive.ts
D	base-backend-api/src/services/bracket/engine.test.ts
D	base-backend-api/src/services/bracket/engine.ts
D	base-backend-api/src/services/bracket/index.ts
D	base-backend-api/src/services/registrations.ts
D	base-backend-api/src/services/room-host.ts
D	base-backend-api/src/services/rooms.ts
D	base-backend-api/src/services/search.ts
D	base-backend-api/src/services/tournament-bracket.ts
D	base-backend-api/src/services/tournaments.ts
D	base-backend-api/src/services/users.ts
D	base-backend-api/src/test/helpers.ts
D	base-backend-api/tsconfig.json
D	base-backend-api/vitest.config.ts
M	base-frontend-web/README.md
M	base-frontend-web/eslint.config.js
M	base-frontend-web/package.json
D	base-frontend-web/scripts/e2e-auth-api.mjs
D	base-frontend-web/scripts/e2e-rooms-api.mjs
D	base-frontend-web/scripts/e2e-tournament-api.mjs
M	base-frontend-web/src/App.tsx
D	base-frontend-web/src/api/actions.ts
M	base-frontend-web/src/api/adapter.ts
M	base-frontend-web/src/api/adapters.ts
D	base-frontend-web/src/api/client.test.ts
M	base-frontend-web/src/api/client.ts
D	base-frontend-web/src/api/endpoints.ts
D	base-frontend-web/src/api/http.ts
M	base-frontend-web/src/api/index.ts
M	base-frontend-web/src/api/organizer.ts
D	base-frontend-web/src/api/realtime.test.tsx
D	base-frontend-web/src/api/realtime.ts
D	base-frontend-web/src/api/room.ts
M	base-frontend-web/src/api/roomConfig.test.ts
M	base-frontend-web/src/api/roomModes.ts
M	base-frontend-web/src/api/source.ts
M	base-frontend-web/src/api/sources.ts
M	base-frontend-web/src/api/supabase/phase3.unit.test.tsx
D	base-frontend-web/src/api/testing.ts
M	base-frontend-web/src/components/LoginModal.test.tsx
M	base-frontend-web/src/components/LoginModal.tsx
D	base-frontend-web/src/components/domain/OrganizerPanel.tsx
D	base-frontend-web/src/components/domain/RegisterTeamDialog.test.tsx
D	base-frontend-web/src/components/domain/RegisterTeamDialog.tsx
D	base-frontend-web/src/components/domain/RegistrationsPanel.test.tsx
D	base-frontend-web/src/components/domain/RegistrationsPanel.tsx
D	base-frontend-web/src/components/domain/ScoreDialog.tsx
M	base-frontend-web/src/components/layout/RequireRole.tsx
M	base-frontend-web/src/components/layout/SearchDialog.test.tsx
M	base-frontend-web/src/configuration.test.tsx
M	base-frontend-web/src/context/AppContext.tsx
D	base-frontend-web/src/pages/Activities.api.test.tsx
D	base-frontend-web/src/pages/CreateRoom.api.test.tsx
D	base-frontend-web/src/pages/CreateTournament.api.test.tsx
D	base-frontend-web/src/pages/HomeUser.api.test.tsx
M	base-frontend-web/src/pages/Profile.test.tsx
D	base-frontend-web/src/pages/RoomDetail.api.test.tsx
M	base-frontend-web/src/pages/RoomDetail.tsx
D	base-frontend-web/src/pages/TournamentDetail.api.test.tsx
M	base-frontend-web/src/pages/TournamentDetail.test.tsx
M	base-frontend-web/src/pages/TournamentDetail.tsx
M	base-frontend-web/src/vite-env.d.ts
M	base-frontend-web/vite.config.ts
M	base.code-workspace
D	database/README.md
D	database/migrations/0000_tough_timeslip.sql
D	database/migrations/0001_confused_scourge.sql
D	database/migrations/0002_conscious_machine_man.sql
D	database/migrations/meta/0000_snapshot.json
D	database/migrations/meta/0001_snapshot.json
D	database/migrations/meta/0002_snapshot.json
D	database/migrations/meta/_journal.json
D	database/scripts/migration-template.sql
D	docker-compose.yml
M	docs/VERCEL_CI_CD.md
M	docs/product/API.md
M	docs/product/FRONTEND_BOUNDARIES.md
M	docs/product/ROOM_MODES_RELEASE_FINALIZATION.md
M	package-lock.json
M	package.json
D	scripts/dev-all.mjs
docs/product/ARCHITECTURE_SEPARATION.md
docs/product/PHASE_B_IMPLEMENTATION_REVIEW.md (this report)
```

## Recommended Phase B commit boundaries (not executed)

Backend:
1. `chore(verification): own disposable database test dependencies` — package/lock + resolver-only changes.
2. `refactor(repo): retire legacy browser website` — verified 29 deletions + Backend README/separation documentation.
3. `docs(db): archive retired Fastify Drizzle history` — immutable nine-file archive plus manifest/notice.

Frontend:
1. `refactor(data): retire unsupported Fastify API mode` — adapters/consumers/source unions and supported-mode tests.
2. `chore(workspace): remove retired Fastify infrastructure` — service/database deletions, root manifests/lock, Docker/dev scripts, proxy/workspace/eslint updates.
3. `docs(architecture): record frontend backend separation` — operational docs, historical notices and this review.

These are review boundaries, not independently tested release units. Publish a compatible combined release only after PO approval and revalidation of the full assembled tree.

## Remaining review gates

Native PostgreSQL/security/concurrency and private fingerprint replay remain BLOCKED. Hosted Supabase Auth/PostgREST/Realtime/browser acceptance is NOT RUN. No CI/deployment claim is made. Pages retirement and external consumers require owner action; no settings are changed here.
