# Phase B — Frontend architecture separation

> Final PO-approved closeout: scoped local commits, cleanup-branch pushes and Draft PRs to dev are now authorized; merges/deployment remain prohibited. Earlier uncommitted/unpublished statements below describe the pre-approval checkpoint. Final corrections update eight legacy API comments and add missing-emailAuth fail-closed coverage without auth runtime changes. Fresh suite: 50 frontend files / 354 tests plus 104 shared tests (458 total). The combined PR tree is the validation unit; intermediate removal commits are review boundaries, not independently releasable builds. Native PostgreSQL/private fixtures remain BLOCKED; hosted E2E is NOT RUN. Exact commit/PR evidence is recorded in the Draft PRs.

## Local state and authority

PO approved retiring the standalone Fastify backend and unsupported `api` mode. Phase A checkpoint: `121c517c8e2fa917c2f61a15f23e20b4c35ea74f`; branch `chore/post-release-cleanup-fe`. Phase B is uncommitted/unpublished. Backend checkpoint: `570454b313f328420baeb7c797ad4db901d9bb5c`.

The earlier API retirement prerequisites in FRONTEND_BOUNDARIES.md are historical and superseded by this decision. Product Community/Tournament/chat/activity/search are not cancelled; real Supabase implementations are future scope.

## Supported modes and demo boundary

| Capability | mock | supabase |
| --- | --- | --- |
| Auth / roles | isolated sample personas | Supabase Auth and role adapter; errors remain errors |
| Profile | Mock | existing Supabase profile integration; no new stats/backend |
| Rooms v1/v2, Queue, history, Hero/Lane | Mock adapters | existing Supabase RPC/Realtime integration |
| Quick Team | local tool | same local tool; no Room/Queue writes |
| Community | shared persistent Mock | demo-only Mock, not Production data |
| Tournament / chat / activity / global search | existing Mock/demo | existing Mock/demo, not Production-ready |

Only `mock` and `supabase` are accepted. Missing, invalid or `api` settings show an explicit configuration error. No Supabase connection error selects Mock. Missing Supabase email auth capability also fails closed. The Supabase-mode demo banner identifies the remaining demo modules.

```powershell
cd base-frontend-web
npm run dev:mock
npm run dev:supabase
```

Existing mode env files, credentials, default dev/build commands and deployment configuration are preserved. Set VITE_DATA_SOURCE explicitly in CI/deployment; this cleanup does not change deployed environment variables.

## Final tracked architecture

```text
customaov-platform/
  base-frontend-web/
    src/
      api/                  adapter contracts, Mock selection, Supabase SDK
        supabase/           existing Auth/Profile/Room integrations
      mocks/                isolated fixtures and persistent demo state
      components/ pages/ features/ lib/
    scripts/                supported Mock/offline browser regression
  packages/
    contracts/              shared Zod contracts and pure helpers
    team-core/              split algorithm and tests
  docs/                     product, operations and historical UI guidance
  .github/workflows/        unchanged; root checks now exclude retired API
  package.json / package-lock.json
  vercel.json               unchanged
```

No tracked Fastify workspace, database directory or Docker Compose remains. Ignored local `base-backend-api/node_modules`, database files, env and outputs are intentionally not deleted.

## Removed consumers and infrastructure

- Fastify workspace: auth/session/CSRF, REST routes, WS hub, services, Drizzle/PGlite database bootstrap and API-only tests retired.
- Frontend: HTTP adapter, CSRF request client, endpoint/action catalog, API Room view and WS transport retired.
- Tournament API-only management dialogs and API E2E fixtures retired; existing Mock detail/navigation, Community, Quick Team and Supabase room UI retained.
- Root scripts now build/lint/test React + team-core + contracts. `dev:api`, `dev:all`, Docker Compose and API proxy removed.
- VS Code workspace and ESLint boundaries updated; no dangling active imports to removed modules.
- Shared contracts remain intact, including historical schemas still used by mocks/tests. `ApiError` remains a common error type, not an HTTP client.
- Historical Drizzle SQL/meta moved byte-identically to Backend `db/legacy/fastify/` with nine-file SHA-256 manifest. Do not apply it to Supabase.
- API.md and FRONTEND_BOUNDARIES.md retain their detailed historical inventory with explicit superseded notices.

The Backend owns verification dependencies itself; no Backend runner resolves Frontend node_modules.

## Validation (current local execution)

| Gate | Result | Evidence |
| --- | --- | --- |
| Typecheck | PASS | React and shared packages |
| Lint | PASS | zero errors, two pre-existing react-refresh warnings |
| Unit/regression | PASS | Frontend 50 files / 353 tests; team-core 15; contracts 89; total 457 |
| Role browser | PASS | 84 assertions at 390/768/1280/1440; zero Supabase requests |
| Quick Team browser | PASS | Random/Tier/Rank, swap/regenerate/copy/reset at four widths; zero Supabase requests |
| Room Modes Mock browser | PASS | 59 assertions, BO1/3/5/7, NORMAL Keep/Refresh, swap/kick/fill/history at four widths |
| Invite offline browser fixture | PASS | 390/1440, confirmed RPC feedback and discovery fallback; injected adapter, zero real Supabase requests |
| Hosted Supabase acceptance | NOT RUN | no Production mutations; offline tests are not hosted E2E evidence |
| Backend native PostgreSQL | BLOCKED | unavailable complete runtime/private fixtures; see Backend separation report |

The old frontend baseline was 60 files / 419 tests plus API170, contracts89 and team-core15. Ten API-only frontend test files and the Fastify suite were intentionally retired; surviving mode/Mock/Supabase assertions were retained or replaced with supported-mode tests. No security assertion was deleted to mask a failure.

## Preserved instructions and history

Original AGENTS.md is preserved completely in `docs/ui-refactor/UI_REFACTOR_NOTES.md` by Phase A. Active AGENTS retains design/accessibility, ownership, security, source-boundary and quality rules; obsolete API ownership/support is reclassified as historical. Phase B only amends architecture sections, not the historical archive.

## Release and external consumer limitations

No push/PR/merge/deploy, Pages disabling, Supabase inspection/mutation or release-gate change. CI/Vercel files are unchanged; future pushes may trigger their existing workflows. Live project/branch/env mapping was not reverified here.

Old API clients, Docker users and scripts outside these repositories must be notified before publishing removal. Existing local configuration still using `api` must intentionally select `mock` or `supabase`; it will fail visibly rather than reconnect to a retired service. Future real Community/Tournament functionality needs separate Supabase model/RPC/RLS/Auth/Realtime and acceptance work.

Backend Pages may still serve the old already-published site until an administrator disables it separately.

## Proposed later commits

1. Retire API transport/consumers and replace API-only regression with supported-mode checks.
2. Remove Fastify/Drizzle/Docker workspace and update manifests, lockfile, scripts and workspace references.
3. Document architecture, demo boundaries, historical contracts and local validation.

Keep all changes uncommitted pending PO review; no branch deletion, no migration replay.
