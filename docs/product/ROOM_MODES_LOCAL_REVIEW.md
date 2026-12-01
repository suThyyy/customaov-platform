# Room Modes v2 — HUY-31–38 local review package

> Current acceptance: PO accepted localhost UAT against real Supabase and manual Production01–07 →09 →08/postflight. Earlier local-only/BLOCKED checkpoints below are historical. See ROOM_MODES_RELEASE_FINALIZATION.md and ROOM_MODES_RELEASE_REGISTER.md for current status, evidence attribution and Git approval plan. No remote frontend publication is claimed.

30 November 2026 implementation checkpoint; live audit resumed 1 December 2026. Production catalog SELECTs only; no Production writes, deployment, commit, push or merge. Hosted acceptance is not claimed. See [Production audit](ROOM_MODES_PRODUCTION_AUDIT.md) for live schema/fingerprint parity, local sequence/rewrite/postflight fixes and remaining rollout gates. Migration01/07 checksums below are current; earlier MCP-unavailable rows below are historical implementation evidence superseded by the audit.

## Source preservation

Both repositories are on local `feat/room-modes-v2`. Frontend HEAD remains `7c8c584c5e00d0deb1e3dd6822a1b9a6b9433d8a`; Backend `customAOV` HEAD remains `5f328d5cd180bc8c317e81c8c26e7f633e8537db`. All implementation is uncommitted. Existing discovery/plan/foundation/todo work is preserved. No historical migration, HUY-23 component, Quick Team, Community/Tournament, environment, dependency or deployment configuration was edited.

Backend means the separate `customAOV` repository, not the legacy Fastify `base-backend-api` workspace.

Frontend modified tracked files: `src/api/mock.ts`, `src/api/supabase/configuration.ts`, `index.ts`, `phase3.unit.test.tsx`; `src/pages/CreateRoom.tsx`, `CreateRoom.test.tsx`, `RoomDetail.tsx`, `JoinRoom.tsx`, `OpenRoomRoutes.unit.test.tsx`; root `docs/ui-refactor/CHANGELOG-UI.md`.

Frontend new/uncommitted implementation: `src/api/roomModes.ts`, `roomModesTypes.ts`, `roomModes.unit.test.ts`; `src/api/supabase/roomModesFoundation.ts` and its tests (extended preserved foundation); `src/mocks/roomModes.ts`, `roomModes.test.ts`; `src/components/domain/room-modes/RoomModesWizard.tsx`, `RoomModesWizard.test.tsx`, `RoomModesConsole.tsx`, `RoomModesGate.tsx`; `scripts/e2e-room-modes-v2.mjs`.

Backend new/uncommitted files: the eight migrations listed below; `db/verification/huy31_foundation_postflight.sql`, `room_modes_v2_postflight.sql`; `tests/helpers/huy31-local-postgres.mjs`, `tests/huy31-foundation.postgres.mjs`, `tests/room-modes-v2.postgres.mjs`. Existing foundation files were preserved/extended rather than replaced. No Backend tracked historical file changed.

Documentation: this file and the existing uncommitted `ROOM_MODES_IMPLEMENTATION_PLAN.md`/`HUY31_LOCAL_IMPLEMENTATION.md` updates. Pre-existing `todo.md` and `ROOM_MODES_DISCOVERY.md` remain unmodified/uncommitted.

## Implementation by issue

| Issue | Local implementation |
| --- | --- |
| HUY-31 | Additive room/series version and mode metadata, per-Game sealed 10-player/5v5 roster snapshots, historical Series backfill with explicit provenance, capabilities and v1/v2 guards |
| HUY-32 | Partial preparation, FIFO selection, explicit fill, atomic Selected/Selected and Selected/Waiting swap, outgoing player to FIFO tail, Kick without replacement, capacity 50 |
| HUY-33 | BO1/3/5/7; new preparation per Game; score belongs to sides A/B; earlier Game snapshots remain unchanged; no Game after clinch |
| HUY-34 | NORMAL independent matches; explicit Keep/Refresh; Refresh ends all ten prior roster memberships including a participating Host; owner authority remains; 0/7/10/20 Waiting supported without auto-START |
| HUY-35 | Atomic confirmation of Match ID/winner/assignments/result/audit/score; result immutable; idempotent receipts; Game Detail/history with HOST_REPORTED / UNVERIFIED provenance |
| HUY-36 | Owner plus platform-role checks, private helper ACL/RLS, room lock/version commands, payload-bound receipts, authoritative state reads; room-version Realtime subscription with reconnect refetch and disabled mutations while disconnected |
| HUY-37 | Capability-aware four-step Wizard (NORMAL default), conditional BO1/3/5/7; v2 Console, Queue/Swap/Kick/fill/settings, confirmation dialogs, post-START Hero/Lane, scores, linked Game Detail and persistent Mock parity |
| HUY-38 | Native PostgreSQL suites, contract/domain/Wizard tests, full frontend regressions, local Mock browser matrix and MCP inspection; real Supabase integration and hosted UAT remain blocked/not tested |

## Contracts and compatibility

- `read_room_capabilities` is authoritative. Missing capability RPC alone negotiates a real v1 Backend; network/permission/malformed responses fail visibly. No Supabase-to-Mock fallback.
- Existing Rooms/Series stay v1; no automatic conversion of active or unclassified legacy Rooms. New v2 Rooms are explicitly versioned. Future migration of existing Rooms needs a separately reviewed adoption/cutover policy; the current UI does not offer conversion.
- Legacy organizer RPCs reject v2 Rooms. Existing participation RPCs retain their permanent-account/Room lock/queue semantics. Membership changes invalidate Room version and remove preparation slots only when preparing.
- START seals roster/team and creates a Game snapshot. Only that Game's roster determines Hero/Lane validation. Assignments can be edited after START until successful result confirmation. Failed confirmation leaves them editable. Zero assignments is allowed; a nonempty draft must be complete before confirmation.
- HUY-23 presentation is reused unchanged through `TeamReveal`; the v2 integration boundary uses Game IDs and Game rosters. The owning developer still needs to review the integration before rollout.
- New command RPCs: `create_room_v2`, `prepare_game_v2`, `add_room_player_v2`, `close_room_v2`, `kick_room_member_v2`, `save_preparation_lineup_v2`, `swap_preparation_players_v2`, `fill_preparation_slot_v2`, `start_game_v2`, `assign_game_v2`, `confirm_game_result_v2`, `rotate_normal_match_v2`, `configure_room_v2`.
- Reads: `read_room_state_v2`, `read_game_detail_v2`, `read_room_history_v2`, `discover_rooms_v2`, existing snapshot/capability reads. State is one coherent SQL statement, not separate UI table snapshots. History RPC supports cursor/limit; current UI displays the newest 50 records.
- Receipts bind Room + command UUID + actor + operation + canonical JSONB payload hash, including expected version. Same request replays the committed reference; changed payload is rejected. UI retains the original request for explicit retry, then refetches.
- Client writes to snapshots, preparations, receipts and release gates are denied. Private helpers are not executable by client/service roles. Result locking remains enabled when create/operate gates are paused.

Mock source lives in `src/mocks/roomModes.ts`, persistence/source selection in `src/api/roomModes.ts`, typed models in `src/api/roomModesTypes.ts`, presentation in `components/domain/room-modes/`. Mock namespace: `customaov.room-modes-demo.v2`; it never shares Supabase session keys. Web Locks serialize supported browser tabs; storage events refresh other tabs. Without Web Locks, strict cross-tab concurrency is not guaranteed. Demo heroes are a small explicit Mock catalogue; Supabase reads its existing authoritative catalogue. Tier/Rank preparation accepts explicit numerical skill scores; it does not claim externally verified ranks.

## Migration order and per-file review

All eight files are **new**, one-shot transactional migrations in Backend `db/migrations/`. Do not run them on Production from this task. Dependencies are sequential; historical migrations through Role Foundation/Room Authorization must be verified first.

| Order / file | Purpose and security impact | Preflight / local check | Risk and rollback / forward fix |
| --- | --- | --- | --- |
| 01 `20261130_01_game_roster_foundation.sql` | Version/mode metadata; sealed Game roster tables; private capture/backfill; read-only RLS contracts; future preparation/receipt tables | Every historical Game has exactly ten unique Series players, 5v5; compare source FK/constraints/ACL; run foundation suite | Backfill/source table locks and history volume; malformed historical roster aborts transaction. Preserve snapshots/history; never fabricate missing roster data |
| 02 `20261130_02_room_modes_v2_schema.sql` | Private release singleton, v2 phase and preparation link, confirmation metadata; versioned capture/guards | Foundation present; check constraint/trigger names; gates start false | Alter locks and exact constraint names depend on live schema. Do not delete v2 data to downgrade; pause gates |
| 03 `20261130_03_room_commands_security.sql` | Private lock/authorization/receipt/finish kernel; pgcrypto payload hashes | Real `require_room_organizer`, extension schema and role ACL inventory; native stale/replay/role tests | Guard-source drift or helper exposure; no public helper grants; repair forward |
| 04 `20261130_04_room_preparation_queue.sql` | Preparation/FIFO/fill/swap/Kick/add/close wrappers; authenticated EXECUTE only | Capacity 50 and queue trigger inventory; partial/SS/SW/native races | Queue transition and lock-order regressions; pause operations, preserve reservations/receipts; do not auto-fill or requeue during rollback |
| 05 `20261130_05_games_results_assignments.sql` | Create/START/Game snapshot/assignment/confirmation; immutable finalized Game guard | Catalogue, unique Match ID and audit constraints; BO1/3/5/7, invalid assignment, confirm races and role checks | Do not re-enable correction or reset scores. Preserve all confirmed results, revisions and snapshots; fix forward |
| 06 `20261130_06_normal_match_rotation.sql` | Keep/Refresh bound to completed Game; membership removal includes Host participant | 0/7/10/20 Waiting; current Game identity, receipt and capacity checks | Refresh membership changes are intentional business writes. Pausing must not restore removed memberships or repeat rotation |
| 07 `20261130_07_room_reads_legacy_compat.sql` | Coherent reads/history/discovery/settings; member version trigger; outer guards added to reviewed legacy function bodies via catalogue definitions | Review all affected legacy signatures and actual function fingerprints; RLS/helper/access tests; postflight | Catalogue body injection requires exact live review; existing v1 UI correction button can receive server rejection after activation. Never weaken guards to make old clients writable |
| 08 `20261130_08_room_modes_activation.sql` | **Activation**, not schema-only: creates/operations/immutable-result gate and PostgREST notification | Separate rollout approval, schema parity, HUY-23 review and actual Supabase integration evidence required first | Do not bundle into an unattended Production migration run. Pause create/operate only; retain `results_locked=true` and v2 read support |

SHA-256 of the reviewed SQL bytes (recompute after any edit):

| File order | SHA-256 |
| --- | --- |
| 01 | `9020AA2A8FE1BB0ABF96BA7E3261EBEB74E080A165402AF92D5FAF6DE2EFFDB3` |
| 02 | `1C2B1096930CEF0E01D431F97485A2ABF5208022D17E05DB8E3507990830F0F9` |
| 03 | `B30E82FF54116A08C3171677EC9419A7B4C3DDF1C23E93FDD34DD5D46553C79B` |
| 04 | `DB5CAB906BE3409820CCFCEE3327200A55F57C80B717302DF8A7255ECF1F9270` |
| 05 | `8F05E146F67F3A80113E97929B8DEC3621AD97B178D86C9FBE3432FD58839EE6` |
| 06 | `5E89A9E66A3057517EC7F232FD8788F3CF86717C4BFB1B63C86EE4BB21F48BFE` |
| 07 | `2716AE37882A2279729DD810337823F0CB1601E96BB4CE142D80A6E64EA9C721` |
| 08 | `6D7DB3B850478FE6BC67FB40A7C0C75E96E7C9D15C9D528BC213297F05987D25` |

Read-only checks: Backend `db/verification/huy31_foundation_postflight.sql` and `room_modes_v2_postflight.sql`. Native fixture verifies table RLS/grants, roster sealing/cardinality, score derivation, capacity and result-lock persistence. A SQL file fingerprint is not proof of live Production parity.

## Verification evidence and commands

Use an existing complete native PostgreSQL installation. Set process-local `HUY31_PG_BIN` to its `bin` directory; do not install or configure Docker/WSL. Backend runner accepts no database URL and starts a fresh loopback-only temporary cluster. It stops the owned cluster and checks the resolved temporary directory before cleanup.

```powershell
# In Backend customAOV; HUY31_PG_BIN points to an existing native PG bin directory
node tests/huy31-foundation.postgres.mjs ../customaov-platform
node tests/room-modes-v2.postgres.mjs ../customaov-platform
# In Frontend base-frontend-web
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test -- --run
npm.cmd run build
npm.cmd run build -- --mode mock
npm.cmd run dev:mock -- --host 127.0.0.1 --port 5186
node scripts/e2e-room-modes-v2.mjs http://127.0.0.1:5186
# Optional local built-bundle verification, using the already-built Mock dist
npm.cmd run preview -- --host 127.0.0.1 --port 5188 --strictPort
node scripts/e2e-room-modes-v2.mjs http://127.0.0.1:5188
```

Do not run the shared-package clean/build concurrently with browser acceptance against the Vite server; it temporarily removes shared `dist` files used by the dev server. Reload after a completed build if that transient 404 occurs.

| Layer | Actual evidence | Verdict / limit |
| --- | --- | --- |
| Native foundation PostgreSQL | 106 assertions: backfill/idempotence/rollback/RLS/RPC/roles/BO3/5/7/two-connection lock race | PASS on disposable native PostgreSQL |
| Native v2 PostgreSQL | 203 assertions: all eight SQL migrations; v1 BO3/5/7 after activation; v2 BO1/3/5/7; FIFO50, partial fill, Host Refresh, result/assignment immutability, replay, owner SUPER_ADMIN, revoked role/receipt denial, anonymous/service-role denial, START/Swap/Kick/Leave/fill/confirm/rotation/Join/Close races, postflight | PASS on disposable native PostgreSQL |
| Historical Phase 3 | `tests/phase3-postgres.cjs`: BO3/5/7; `tests/phase3-concurrency.cjs`: concurrent last-place join and same-version Replace | PASS; existing dependencies resolved via process-local NODE_PATH to already installed packages, no install/source edits |
| Historical platform-role suite | `tests/platform-roles.postgres.mjs` | BLOCKED: missing `docs/migration02_production_source.json` (ENOENT) |
| Frontend | Typecheck, lint, 60 test files / 419 tests, standard build plus explicit Mock build, whitespace | PASS. Lint retains two existing AppContext warnings; Vite emits dependency annotation warnings and Mock bundle size warning (~838 kB before gzip). Standard build runtime still requires a valid deployment VITE_DATA_SOURCE; a successful build alone does not prove configured runtime |
| Playwright Mock browser fixture | 59 assertions per run, against both Vite dev (5186) and built Mock preview (5188): BO1/3/5/7; NORMAL 0/7/10/20; Keep/Refresh; SS/SW domain coverage and browser SW/Kick/fill; history direct refresh; no Supabase requests; widths 390/768/1280/1440 | PASS; Mock browser acceptance, not Supabase E2E |
| Chrome DevTools MCP | Isolated localhost Mock context; Wizard→Queue→SW/Kick/fill→START→Hero/Lane→confirm→Game Detail; Keep and two-tab storage version convergence (23); role controls; Tier entry/START; 390 and 1440 real emulation with no page overflow | PASS for observed Mock flows. Existing Google Font requests only outside localhost in the inspected session; no Supabase Production requests |
| Chrome MCP built bundle | Explicit Mock build on 5188: create Room, direct reload persistence at 390px (scrollWidth=innerWidth=390), console error/warn list empty, fetch/XHR list empty | PASS for this local built-bundle smoke only |
| MCP screenshots | Requested file save denied by MCP workspace-path policy; screenshot return also stalled and was cancelled | No saved MCP screenshot evidence claimed; DOM/viewport evidence remains available |
| Supabase Production metadata | No Supabase MCP tools exposed in this session | BLOCKED; no schema/RPC/RLS/grants/triggers/migration parity assertion |
| Vercel metadata | Known `game-hub19` team scope list returned zero projects; earlier deployment lookup returned 404 | Deployed project/branch/SHA not verified. No deployment/configuration write attempted |
| Supabase Auth/PostgREST/Realtime | No approved non-Docker local stack in this phase | **NOT TESTED/BLOCKED**; native SQL auth-claim fixtures do not exercise JWT verification, GoTrue, PostgREST schema cache or Realtime transport |
| Hosted Preview/Production | No business mutations or acceptance runs | **NOT TESTED** |

The native fixture cannot execute the historical Room Authorization migration's Production fingerprint gate without its missing source export. It installs the unchanged organizer helper and equivalent guards on the historical local SQL fixture, then applies all eight new migrations verbatim. This is disclosed fixture evidence, not a substitute for live migration parity.

Browser QA found and fixed per-Game confirmation form carryover (Match ID/winner/checkbox/draft reset by Game ID) and explicit vacant-slot selection. Early browser runner selector/timing failures were corrected by waiting for the authoritative Mock version; no business assertions were removed. Earlier transient shared-build 404 is an environment sequencing issue, not a hosted acceptance result.

## Remaining gates / limitations

1. Read-only live Production inventory and function fingerprints; restore/review the historical role source fixture. No local schema assumption is Production parity.
2. Real Auth/PostgREST/Realtime/two-client integration, permission loss and reconnect need an approved isolated environment later. Docker/WSL is explicitly excluded now; Production is never a substitute test Backend.
3. HUY-23 developer review of Game-roster integration; no HUY-23 implementation changed.
4. Vercel project/deployed revision visibility and approved hosted UAT remain unresolved; this task does not deploy.
5. Measure backfill/DDL lock duration and receipt/history volume on representative synthetic data before rollout; no large-scale benchmark or full combinatorial concurrency proof claimed.
6. Existing Rooms remain v1; no automatic adoption. Current history UI shows newest 50 even though server cursor pagination is available. Numerical skill-entry UX and the v2 Console still need PO visual review.

Linear records local evidence without closing HUY-30–38 or HUY-21. Existing status/assignee/dependencies and historical acceptance criteria are preserved. No Production readiness or hosted PASS is implied by local success.
