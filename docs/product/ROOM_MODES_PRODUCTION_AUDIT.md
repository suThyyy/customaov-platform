# Room Modes v2 — final migration audit

> Release closeout2026-12-01 supersedes the pre-rollout verdicts below: PO reports manual01–07 →09 →08/postflight and localhost real-Supabase UAT PASS. Read-only gates verified all true;09 guard/function bodies match source. See ROOM_MODES_RELEASE_REGISTER.md and ROOM_MODES_RELEASE_FINALIZATION.md. Historical audit/prechecks are retained, not instructions to replay applied SQL. Git/deployed frontend publication remains pending.

Audit date: 2026-12-01. Final aggregate preflight: **01–07 READY FOR PO APPLY APPROVAL; 08 BLOCKED.** Nothing applied by this audit.

This is a source, live catalog and disposable PostgreSQL audit. Production access comprises read-only catalog SELECTs and PO-authorized aggregate preflight through Supabase MCP. No Production mutation, migration, Auth/configuration change, deployment or Git publication occurred. Both repositories remain on `feat/room-modes-v2` with existing uncommitted implementation preserved. Backend HEAD: `5f328d5cd180bc8c317e81c8c26e7f633e8537db`; Frontend HEAD: `7c8c584c5e00d0deb1e3dd6822a1b9a6b9433d8a`.

## Connection and evidence boundary

Execution-day recheck **2026-12-01 02:12:28 UTC /09:12:28 Asia/Saigon**: connector ref verified again; read-only role/transaction confirmed. Totals30/2/7 unchanged; roster/orphan/duplicate-unended/Queue-capacity/duplicate-MatchID anomalies0; active Series/Game0/0. Two open Rooms include **one preparing legacy Round**, zero active rounds: Host write-quiescence is NOT established by these counts. Other running database transactions0 and waiting locks on backfill relations0 at snapshot. Exact fingerprints17/17 MATCH; manifest8/8 MATCH; v2 tables/Room columns/functions0; no partial installation detected. Ledger still absent. [Prepared external register](ROOM_MODES_RELEASE_REGISTER.md) has no APPLIED entry.

**Execution decision: NO-GO until PO confirms backup/recovery readiness and coordinated write hold for both open Rooms (including the preparing Round), named operator and maintenance window.** Available eight-tool MCP exposes no backup inventory/restore verification; no backup evidence claimed. PO should confirm latest usable backup/recovery point, recovery owner/access and acceptable recovery time/data-loss boundary. Once confirmed, technical prechecks are GO for01–07 only, with2s lock/120s statement timeouts and fresh checks if execution is delayed.08 remains excluded. No SQL mutations were executed in this recheck.

The earlier session exposed zero Supabase tools. After PO reconnected, CURRENT discovery exposes eight Supabase tools and direct SQL succeeds. Connector configuration project_ref is **mbgiwrocfacxianindfp** (only the ref was printed, no tokens). Server reports `supabase_read_only_user`, `transaction_read_only=on`, PostgreSQL **17.11**, database postgres. Project-specific SQL GUC is NULL; project identity is established by the scoped connector configuration, not inferred from database name. No service-role fallback or attempted write used to test restrictions.

`list_migrations` returned `[]`; catalog `to_regclass('supabase_migrations.schema_migrations')` returned NULL. Thus tracking table is absent, not proof that no migrations ran. Existing schema and exact guarded RPCs prove deployed object state, but deployment chronology/ledger remains unavailable. No tracking repair attempted.

## Production dependency parity

| Critical dependency | Live classification | Required evidence |
| --- | --- | --- |
| Project/ref and read-only MCP scope | MATCH | Scoped connector ref; supabase_read_only_user; read-only transaction |
| Historical HUY9–11 and five Phase3 object state | MATCH for inspected dependencies | 71 Room-domain columns name/type/nullability match, no extra DTO columns; 32/32 inspected normalized function bodies match local source |
| Deployment migration ledger | MISSING | Tracking table absent; list_migrations empty; chronology UNKNOWN |
| Role01 and Role02 object state | MATCH | All17 exact pre-Role02 hashes recovered by removing only the unique guard; approved-role helper and enabled Profile trigger present |
| Room/Series BO check names, current-player FK/columns | MATCH | Named BO3/5/7 constraints and composite membership/queue FKs present/validated |
| Unique active Series, Queue member entry, FIFO/capacity trigger | MATCH | Required partial indexes valid; queue_capacity/queue_changed/series_close enabled |
| Game Match ID uniqueness, assignment catalog | MATCH | Unique(source,match_id), game numbering, catalog PK and RLS present |
| Queue and revision sequence client grants | DRIFT against intended private-write boundary | Live anon/authenticated USAGE/SELECT/UPDATE; local01 now revokes these grants |
| Snapshot source completeness / duplicate unended Games | MATCH | Authorized aggregate preflight: both Series10 unique members/slots,5v5; zero malformed/orphan/duplicate-unended anomalies |
| Six Role02 sensitive helpers | MATCH | No effective anon/authenticated/service EXECUTE; organizer helper also postgres-only |
| Room-domain RLS/table/column grants | MATCH for client write denial | All eight relations RLS enabled; anon/auth no direct table or column writes. Service role retains historical broad table writes and BYPASSRLS |
| New-object default/schema ACL | MATCH after explicit revokes | Public schema defaults broad, reproduced in replay; new private helpers remain denied. anon/auth lack CREATE on public/extensions |
| Realtime Rooms publication/filter/replica identity | MATCH metadata | Rooms plus members/queue/current players published, no row filter, Room replica identity default; transport NOT TESTED |
| pgcrypto | MATCH | extensions.pgcrypto1.3; local use explicitly targets extensions |
| New v2 tables/columns | MISSING as expected before installation | No v2 snapshot/preparation/receipt/release tables or mode/version/confirmation columns in live inventory |

MATCH means the explicitly inspected scope, not blanket Production acceptance. Aggregate counts were read under the PO's final preflight authorization; no player/account records exported. Live raw metadata is private outside both repositories; only catalog facts/hashes and aggregate counts are documented here.

## Final pre-rollout aggregate evidence — 2026-12-01

One read-only SELECT statement produced a consistent statement snapshot at **01:59:05 UTC / 08:59:05 Asia/Saigon**, role `supabase_read_only_user`, transaction_read_only=on. Only totals/anomaly counts were returned.

| Metric | Count | Interpretation |
| --- | ---: | --- |
| Rooms / Series / Games | 30 / 2 / 7 | Historical totals |
| Series roster rows | 20 | Both Series have10 unique members,10 unique slots,5 per side |
| Malformed Series rosters (all / with Games) | 0 / 0 | Backfill source passes |
| Orphan Games / Series | 0 / 0 | Parent links pass |
| Series with multiple unended Games | 0 | New partial unique index precondition passes |
| Rooms with active Queue >50 | 0 | Capacity precondition passes |
| Duplicate active Queue membership groups | 0 | Active-entry uniqueness passes |
| Active Queue entries with missing/inactive membership | 0 | Queue eligibility passes |
| Duplicate `(source,match_id)` groups, excluding NULL | 0 | Existing uniqueness contract passes |
| Legacy Rooms with best_of=NULL | 25 | Expected unclassified v1; not an anomaly, do not convert to NORMAL |
| Configured Rooms with missing required configuration | 0 | Existing config checks pass |
| Active legacy Series / unended Games | 0 / 0 | No current Series/Game needs draining at this snapshot |
| Open Rooms | 2 | Open does not mean idle traffic; coordinate both Hosts before window |

At **01:59:26 UTC**, tracking schema and table both NULL; list_migrations again returned []. No v2 tables (five names), mode/version/phase columns (three), or inspected v2 entry/helper functions were present. No transaction older than30s and no waiting locks on the four backfill relations were observed. This is a momentary observation, not a guarantee for the execution window. Rerun aggregate/fingerprint/lock checks immediately before apply. Any new anomaly withdraws the01–07 recommendation; stop without repairing Production data automatically.

At this snapshot01 should produce **7 sealed headers /70 game_players rows**; existing30 Rooms,2 Series,7 Games,20 Series-player rows and old results/scores/assignments/revisions must be preserved. If legitimate activity occurs before the window, recompute expected counts from a fresh drained baseline instead of insisting on stale totals.

## Migration tracking strategy for this release

**Recommended for the current non-CLI database: controlled per-file execution with an external release register and catalog verification.** No tracking table is created in this task or silently bundled into01–07. The register is a durable release artifact in the approved release record, not a claim that Supabase native history exists. Before execution, PO approves the operator, location and register; reserve exactly eight entries by full filename and SHA-256 from this document. Do not use filename date prefix alone as identity: all eight source names begin20261130 and are not eight distinct standard CLI timestamps.

| Category | Current recorded status | Allowed action |
| --- | --- | --- |
| Historical HUY9–11/Phase3/Role object state | VERIFIED PRESENT for audited scope; original execution times/order UNKNOWN | Preserve; do not replay or label every old SQL file as applied based only on its name |
| Room Modes01–07 | NOT APPLIED, READY FOR PO APPROVAL | Execute only specifically approved files in numeric order |
| Room Modes08 | NOT APPLIED, BLOCKED | Keep outside executable release package; never pre-mark applied |
| Other historical migrations outside audited scope | UNVERIFIED | No automatic repair/backfill of ledger entries |

Register fields: project_ref, exact filename, SHA-256, order, approval reference, operator, UTC start/end, execution mechanism, transaction outcome, preflight evidence reference, postflight evidence reference, status. States: NOT_APPLIED → EXECUTING → COMMITTED_UNVERIFIED → VERIFIED_APPLIED. Failure before commit → ROLLED_BACK after catalog verification. Lost response/disconnect → UNKNOWN until read-only reconciliation. Never turn UNKNOWN into NOT_APPLIED and rerun blindly. If commit succeeded but postflight failed, keep COMMITTED_UNVERIFIED, stop later files and prepare forward fix. Do not erase failed attempts.

After each file, check expected objects/functions/ACL, postflight and register before continuing. Use one operator/session, stop-on-error and explicit individual BEGIN/COMMIT already in each file. Do not wrap all files in another transaction or feed them to an executor that adds incompatible transaction wrappers. No batch wildcard, no historical scripts and no08. Preserve exact reviewed SQL bytes; pass session-local timeout settings separately. If the available executor cannot preserve these guarantees, do not apply through that executor.

**Optional future native Supabase ledger adoption requires separate approval.** Supabase CLI tracks versions in `supabase_migrations.schema_migrations`; `migration repair --status applied` changes history without executing SQL. A verified baseline plus unique version mapping is needed before using it. [Official CLI db push](https://supabase.com/docs/reference/cli/supabase-db-push) and [migration history guidance](https://supabase.com/docs/guides/deployment/database-migrations).

Do not run `db push` against an empty ledger populated with old source migrations: that can replay existing DDL. Do not run `db pull` as if it were purely read-only; the documented workflow can record baseline history. For future adoption, create/review a schema baseline in an isolated release workspace, assign unique canonical timestamps to byte-identical approved01–08 payloads with a source-hash mapping, mark only a verified baseline/already-committed payload as applied, and inspect the pending list before any push. Historical source stays archived unchanged; UNKNOWN files are not marked applied.08 remains pending outside deployment selection. No Docker/WSL or CLI configuration changes are required for the current external-register approach. No native tracking or release-register status was fabricated as APPLIED here.

## Migration01 operational execution checklist (proposal, not executed)

1. **Window:** reserve a10-minute staffed maintenance slot, not a promised outage duration. Coordinate the2 open Room Hosts; pause new Room/Queue/START/report activity through the agreed operational process, and serialize all schema operators. Start only with0 active Series/unended Games,0 anomalies, no idle-in-transaction/blocking session on target relations, no waiting-lock queue, and no relevant transaction older than30s. Do not kill sessions automatically. Repeat the snapshot immediately before execution; if writes cannot be quiesced, postpone.
2. **Timeouts:** retain session-local `lock_timeout='2s'`, `statement_timeout='120s'`. Do not change server/global settings or disable timeouts. The local7000-Game benchmark ~1.8s is far larger than live7 Games, but PG19/Windows differs from PG17.11/hosted storage; it is not a Production timing guarantee. The statement timeout bounds the backfill DO/long statements, not the total multi-statement transaction. Operator monitors elapsed transaction/lock time and aborts the run safely if the window is exceeded; do not leave a failed/open transaction holding locks.
3. **Preflight:** verify project, operator, approved hashes8/8, exact legacy fingerprints17/17, no unexpected v2 objects, backup/recovery availability and release register. Rerun aggregate metrics. Capture aggregate checksums/counts of historical result/score/assignment/revision sets privately if authorized for the execution session, without exporting player records. Apply only01 first using its own transaction.
4. **01 postflight:** use the predicates in `huy31_foundation_postflight.sql`, aggregate them to total/failed counts rather than returning Game IDs. Require headers=Games, players=10×Games, every header sealed and5v5, no orphan/missing headers; compare captured `(member_id,slot,team,display_name)` to each Game's Series snapshot with mismatch count0. Existing data/counts/checksums unchanged except intended Room mode metadata. Verify v1 versions, configured COMPETITIVE vs25 NULL unclassified (fresh count at execution), denied client sequence privileges, RLS/private helper grants and capture trigger enabled.
5. **02–07:** proceed sequentially only after verified commit of each predecessor. Check expected schema/function changes and apply `room_modes_v2_postflight.sql` predicates as aggregates. After07 singleton must exist with **create_enabled=false, operate_enabled=false, results_locked=false**. No v2 Room/Series should exist. Legacy correction behavior is intentionally unchanged until separately approved08. Check15 rewritten functions against expected generated definitions and metadata; the old17 raw preflight is no longer expected to match the15 wrapped functions after07.
6. **Legacy service verification:** read-only browser checks with existing authorized sessions for login/Room/Queue/history; capabilities must select v1 and no missing-RPC/schema-cache/permission errors. Confirm published Rooms metadata and preserved read ACLs. Do not create test Rooms, Queue entries or results on Production. Existing local BO3/5/7 regressions support source compatibility; read-only smoke does not prove live write workflows. Observe only separately authorized normal usage after lifting the maintenance hold, and report actual scope. Real Supabase integration remains an08 gate.
7. **Failure:** lock timeout55P03, statement timeout57014, deadlock40P01 or any SQL error means stop the executor and ROLLBACK/close the failed session; verify no partial01 objects, original constraints/ACL and ordinary reads restored before releasing maintenance. No automatic retries or timeout increases. Resolve contention operationally, rerun fresh preflight and retry only a confirmed rolled-back file within approval. If connection lost near COMMIT, reconcile catalog and register first. Earlier committed migrations remain; never drop snapshots or undo preserved history to imitate a fresh start.

**PO decision checklist:** approve exact01–07 manifest and external release-register strategy; name operator/window and recovery owner; require fresh all-zero anomaly/fingerprint/lock checks; require per-file postflight and v1 read smoke; explicitly exclude08 and all deployment/data tests. These are execution conditions awaiting PO choice, not outstanding technical anomalies.

## Live-audit corrections and exact fingerprint resolution

1. **Migration01 sequence privileges:** both `room_queue_entries_queue_seq_seq` and `game_result_revisions_id_seq` grant clients sequence UPDATE, permitting sequence manipulation independently of table RLS. New local01 revokes PUBLIC/anon/authenticated privileges. SECURITY DEFINER RPC inserts still run as postgres. Historical service-role privileges remain unchanged pending a separate service-write policy; no Production revoke occurred. Regression recreates broad grants then proves removal.
2. **Migration07 pinned source:** added15 normalized body hashes taken from actual current Production definitions. Normalization is exactly CRLF→LF and trimming outer whitespace; inner tokens/comments/literals remain untouched. Unexpected body edits abort the transaction. Existing structural/owner/argument/overload checks and full metadata preservation remain. New `db/verification/room_modes_legacy_fingerprint_preflight.sql` separately pins **raw exact hashes for all17 deployed Role02 RPCs**; executed read-only live, **17/17 MATCH**. Rerun immediately before any approved rollout.
3. **No need to obtain migration02_production_source.json to unblock this audit:** current live bodies contain exactly one known Role02 guard. Removing exactly that insertion yields all17 original historical MD5s, byte-for-byte including CRLF. This proves historical body parity without guessing or weakening the old gate. Existing `platform-roles.postgres.mjs` still expects that filename and was not rewritten or claimed rerun; it is a legacy harness input requirement, not a missing live-schema blocker now. Do not reapply Role02 to Production or overwrite the old fixture with current guarded definitions.
4. New `tests/room-modes-live-parity.postgres.mjs` consumes a private metadata JSON via `ROOM_MODES_LIVE_AUDIT`, starts disposable loopback PG, verifies17 preimages, compares71 columns and32 normalized bodies, installs exact live definitions locally, runs01–07 and compares all15 rewritten bodies/OIDs/ACL/owner/config. It also reproduces live Supabase default privileges and verifies private helper denial. PASS. This is source/catalog replay on PG19, not a Supabase runtime clone or PG17 engine acceptance.

Additional pre-existing security observations outside these eight migrations: live service_role retains broad writes to legacy tables; unrelated Profile/table ACLs and public sequence defaults merit a separate least-privilege review. No service credentials were used and no unrelated grants were changed. Trigger-function EXECUTE grants alone are not treated as proof of a callable mutation bypass.

## Statement review ledger

All eight SQL files were read in full. The ledger groups contiguous statements by object/operation; function entries include their internal validation, reads, writes, exception paths and return. All files use explicit BEGIN/COMMIT: failure rolls back the file, not earlier committed files. They are one-shot migrations, not rerunnable scripts. Postgres owner and reviewed role/default/schema privileges are prerequisites throughout.

### 01 — game roster foundation

| Statements / objects | Review finding |
| --- | --- |
| BEGIN; operator/helper DO; sequence REVOKE | Requires postgres/helper. Live helper body/ACL inspected; removes observed client sequence manipulation privileges, preserving service access |
| ACCESS EXCLUSIVE lock on rooms, room_series, series_games, series_players | Held through COMMIT; blocks reads/writes and closes START/backfill race. Multiple-table lock can wait or deadlock with live transactions; bounded timeout and maintenance window needed |
| ADD room_mode/lifecycle; UPDATE configured Rooms | Existing BO configuration maps COMPETITIVE, null stays unknown; no NORMAL adoption. UPDATE executes existing live triggers, so trigger inventory matters |
| DROP/ADD two BO checks; ADD rules_version | Exact constraint names required; validation scans old rows. BO1 expanded but foundation guards prevent its use until v2 activation |
| Room/Series guard CREATE + triggers | v1 remains default; rejects NORMAL/v2/BO1; unclassified legacy protected. Trigger ordering/owner execution must match live schema |
| Snapshot/header and player CREATE | FK to Game/Room; historical member ID intentionally no membership FK/cascade. PK/slot uniqueness and range checks prevent duplicate roster slots |
| Header guard + trigger | Reject deletion/sealed updates; verifies Game belongs to Room; sealing requires exactly10 and5/5. Validates immutable identity/provenance |
| Player guard + trigger | Header row lock serializes insertion vs sealing; only INSERT into unsealed header allowed. Updates/deletes rejected |
| capture_legacy_game_roster | Locks Game; returns unchanged if sealed; requires rules1 and source10/5/5; inserts exact Series snapshot, unknown skills remain NULL; seal atomic |
| Backfill DO over Games | Every Game copied, no invented historical timestamp. Malformed source aborts entire file; no skip/fabrication. Per-Game loop cost measured below |
| capture_started_legacy_game + AFTER INSERT | Captures new legacy Game in START transaction; failed capture rolls back Game/version. Locks prevent installation gap |
| preparation CREATE/index/link guard/trigger | One draft/Room; Game/Series cross-Room references rejected. Deferred business execution remains private |
| receipts CREATE; unended-Game partial unique index | Room/command key; actor/hash/result stored privately. Existing duplicate unended Games abort index creation |
| Four RLS ENABLE + table REVOKE/SELECT GRANT | Only snapshot reads exposed; preparations/receipts no client access. Effective inherited/default privileges require live check |
| can_read_game_roster + two policies | Permanent session plus owner/active membership; narrow definer wrapper avoids widening old private helper ACL. Player policy follows readable header |
| capability/roster read functions | Auth/Room authorization; explicit header/provenance; player rows include identity/display/team/skill only. No credential source |
| Function REVOKE / three reader GRANT; NOTIFY; COMMIT | Helpers private to owner; notification delivered at commit. GoTrue/PostgREST cache/Realtime not exercised by native tests |

### 02 — schema and disabled gates

CREATE/INSERT release singleton, RLS and REVOKE: all three gates initially false, client/service access denied. ADD phase, preparation FK, confirmation timestamp/reporter: nullable additive fields preserve legacy history, no guessed reporter backfill. DROP/ADD origin/source-version checks: exact names and current data required. REPLACE Room/Series guards: v2 requires operate gate and valid config; v1 keeps old constraints. REPLACE capture trigger function: only rules1 uses Series capture; v2 START supplies snapshot. Existing function OIDs/ACL preserved by replacement locally. Pausing operate blocks all v2 Room updates, including Join/Leave-trigger version updates; pause is a write freeze, not only an organizer-button switch. No automatic v1 conversion.

### 03 — command kernel

`room_v2_lock`: organizer role/owner before Room lock; open/version/gate checks, stale code40001. `room_v2_receipt`: authorization before replay, Room lock before receipt lookup, actor+operation+canonical JSONB payload SHA256 comparison; missing/null command rejected. Replay can read an authorized committed receipt after pause/close without replaying writes. `room_v2_finish`: increments Room version, stores reference and hash in same transaction; intentionally private and relies on caller kernel. REVOKE covers PUBLIC/anon/authenticated/service_role. digest is explicitly `extensions.digest`; extension placement must match. No user-controlled dynamic SQL. Profile role lock precedes Room lock; role revocation serializes with organizer writes.

### 04 — preparation and Queue

`room_v2_prepare`: Room lock, latest Game, one draft; copy eligible prior roster for Keep or select first10 FIFO; partial0–10 accepted; current lineup replaced, snapshots unchanged. Queue reservation retained for Keep; non-Keep consumes old selected before promotion. Private helper requires trusted call path.

`room_v2_queue_command`: receipt then version lock. Prepare permits OPEN/BETWEEN_GAMES/SERIES_COMPLETE; add validates nickname and relies on capacity trigger; close rejects active Series and discards draft; Kick validates active member, forbids Host self-Kick, removes prep slot only in PREPARING, never fills. Lineup validates ten distinct IDs/5v5/tool/skill; failed row match rolls back. SS deletes/reinserts two working rows to avoid immediate unique-slot collision, retains skills by person. SW removes outgoing active entry before selected promotion and tail insertion, preserving capacity50 and FIFO. Fill requires vacant1–10 and selected Waiting member, no implicit replacement. Seven SQL wrappers pass typed JSON to private kernel; REVOKE then authenticated GRANT only. Queue identity gaps after abort are normal, not FIFO defects. Existing membership/queue FKs, capacity and version triggers are essential live dependencies.

### 05 — Games/results/assignments

`create_room_v2`: permanent approved organizer; create gate; normalized config; command UUID doubles as Room ID; advisory lock handles no-row duplicate creation; invite uses pgcrypto; same command retries receipt. Different owner cannot claim existing Room ID. `start_game_v2`: receipt/version/prep locks; exact10/5v5 active selected roster/tool; new or unclinched rules2 Series; sequential Game/no unended predecessor; insert Game/header/players/seal; consume prep; phase and receipt atomic. START never assigns Hero/Lane.

`assign_game_v2`: only same-Room unended Game in IN_GAME; auto once, per-side distinct catalogue heroes/lanes; manual normalized fields and roster/catalog/duplicate checks. Empty assignments allowed; nonempty draft may be partial until confirmation. Roster/team never rewritten. Catalogue must contain at least five usable heroes per side; current source does, live catalogue not checked.

`confirm_game_result_v2`: receipt/version; same-Room Game unended; MatchID1–128/winner/explicit confirmation; zero or complete10 assignments; Game result + audit + counted ended-Game score + clinch phase + receipt atomic. Existing unique(source,match_id) prevents duplicate ID; no external game verification. `guard_finalized_game_v2` + trigger: global results_locked blocks deletion/identity changes and any change to ended Game, including legacy correction; operations pause leaves this policy enabled. Five public RPC ACLs explicitly normalized. Audit revisions retained, not deleted. Immutable policy assumes no unreviewed privileged helper with direct write grants; live helper inventory required.

### 06 — NORMAL rotation

Single RPC validates receipt/version/NORMAL/MATCH_COMPLETE/action/latest completed Game. Refresh changes all active prior roster memberships to left (including Host), removes their active Queue entries; already-kicked/left statuses stay unchanged. Ownership/Profile unchanged. Keep copies only active eligible roster; Refresh promotes min(10,Waiting), explicit subsequent START required. Stores rotation and receipt in same transaction; retries cannot remove the promoted group. REVOKE then authenticated GRANT. Snapshot survives membership churn. Existing Room row lock serializes Join/Leave/Close/rotation.

### 07 — reads and legacy compatibility

Private `room_modes_require_legacy` retains role+ownership and denies v2. Fifteen legacy functions gain an outer gate; report additionally rejects p_correct when results_locked. Create-v1 functions are deliberately not rewritten; legacy configured BO3/5/7 remain available.

**Verified defect fixed:** original first-BEGIN regex accepted a BEGIN token in a preceding comment. Local fault injection demonstrated insertion outside the executable block. The rewrite now rejects ambiguous/non-role-guarded entry blocks, unexpected overloads, owner/language/definer/argument drift and repeat application; uses exact body overlay; asserts full pg_proc metadata except prosrc unchanged. Live-derived normalized fingerprint checks now supplement structural checks. Exact live-definition replay proves all15 OIDs, signatures/defaults/return type, owner, configuration and ACL unchanged, and original business bodies byte-identical after removing only intended guards. Raw17-function preflight also passed against Production. No expected hash was guessed.

Membership trigger: INSERT/status UPDATE increases v2 Room version; removes departed prep slots only in PREPARING; frozen roster retained. It relies on public mutation paths taking Room lock first. Direct application writes remain forbidden.

DTO exposure review against source columns:

| Read | Fields exposed / boundary |
| --- | --- |
| read_room_state_v2 | Full Room (owner UUID, invite, settings/status/version/timestamps); all membership rows (including historical statuses/user UUID/display name); active Queue IDs/sequence/time; working lineup, draft preparation; latest Series and Games; per-Game roster/skills. Only owner/active permanent member, not discovery viewer |
| read_game_detail_v2 | Game identity/timing/MatchID/winner/assignments/confirmation UUID; Series scores; sealed roster; revision reporter UUID/timestamps/provenance. Same Room access, no email/Auth/session data |
| read_room_history_v2 | Game fields plus round/best_of, newest-first cursor, limit1–50. Member access required; no public history bypass |
| discover_rooms_v2 | Public/open Room ID/name/mode/BO/style/tool/invite/contract. Permanent authenticated account; invite intentionally exposed for public joining, private Rooms excluded |
| read_room_capabilities | Authenticated capability negotiation; targeted Room requires access; v1 remains1; creation/operate/results gates reflected separately |

`to_jsonb(row)` is not a stable column allowlist: future sensitive columns would expand these DTOs automatically. The71 inspected live Room-domain columns have no unexpected extras or credential fields. Future schema changes must repeat field exposure review. History access is revoked after leaving (except owner), matching existing membership policy. configure RPC only OPEN/PREPARING, validates tool/style, tool change clears working skill/team, historical snapshots unchanged. Read/configure grants explicit; replaced capability keeps prior ACL.

### 08 — activation

DO checks unsealed snapshots, confirm RPC existence and authenticated lock-helper denial; UPDATE enables create/operate/**global legacy result lock**; NOTIFY/COMMIT. This is operational activation, not schema readiness. Its small internal check does not prove all ACL/RLS/parity, frontend/HUY23 readiness or real Supabase integration. **Do not include08 in unattended deployment of01–07.** Manual release gates below are mandatory. No activation executed outside disposable local tests.

## Additional verified defect fixed

`room_modes_v2_postflight.sql` used an INNER JOIN from Games to snapshot headers, hiding Games with no header. Changed to LEFT JOIN and explicit header-presence assertion. A disposable missing-header fault is now detected; fault and disabled local capture trigger rolled back. No historical migration or HUY23 source changed.

## Benchmark and regression evidence

Fresh native PostgreSQL19, existing Windows portable installation; no Docker/WSL/install. Dataset:1,000 synthetic Rooms/Series,7,000 completed BO7 Games,10,000 Series-player rows =>7,000 sealed headers/70,000 Game-player rows. No real users copied.

Initial observations of migration01 transaction: **1,827 / 1,819 / 1,884ms**; after sequence correction **1,808ms**. Corrected run: game_players total relation size12,263,424bytes; WAL delta23,953,920bytes. Times include complete migration/commit after lock acquisition, with no load. Approximate exclusive-lock window is transaction duration, not a Production outage bound. Live PG17.11 differs from native PG19; storage/concurrency unknown. Live catalog relation sizes: rooms81,920bytes; room_series57,344; series_games65,536; series_players49,152. Small relation sizes do not prove valid backfill data or absence of long transactions.

Separate connection holds ACCESS SHARE via SELECT: lock_timeout200ms caused SQLSTATE55P03 after205–216ms, entire DDL rolled back and game_players absent. Existing foundation test additionally exercises in-flight legacy START vs migration and includes its committed Game without a gap. Existing malformed-roster test proves transactional rollback.

| Fresh run | Result |
| --- | --- |
| tests/huy31-foundation.postgres.mjs | PASS106 assertions |
| tests/room-modes-v2.postgres.mjs after07 correction | PASS203 assertions; BO1/3/5/7, v1 BO3/5/7, RLS/role/replay/FIFO50/concurrency |
| tests/room-modes-audit.postgres.mjs | PASS benchmark, lock timeout rollback, all15 definition/metadata comparisons, ambiguous-source rejection, missing-header detection, read-only catalog export syntax |
| Live exact Role02/07 parity | PASS17 historical preimages;17/17 raw live fingerprint gate;71 columns;32/32 normalized functions;15 exact definition rewrites with metadata preserved |
| Historical exact Role02 export suite | NOT RERUN: old harness requires absent filename; live parity is independently verified above |
| Real Supabase Auth/PostgREST/Realtime | NOT TESTED; native JWT-claim fixture is not real Auth |
| Production/Preview integration | NOT TESTED; no mutations |

Standard native regression fixture retains its unchanged helper/equivalent-guard bootstrap. The new live replay independently verifies current Production definitions and original fingerprints without bypassing the old gate. Initial added column comparison had a test SQL alias error (`notnull` parsed as an operator); quoted alias fixed, rerun PASS. No migration defect was hidden by that test correction. No frontend source changed;419 frontend tests/59 browser assertions are previous-session evidence, not rerun claims.

## Fallback export procedure (retained for future loss of MCP access)

Current MCP collection and live fingerprint replay above supersede the earlier missing-export blocker. The following is a recovery procedure, not an outstanding request for credentials or a new full dump.

1. In Supabase Dashboard, select **mbgiwrocfacxianindfp**, verify project ref in URL/settings. Use existing authorized SQL Editor session; do not send credentials. Run Backend `db/verification/room_modes_production_inventory.sql` unchanged. It begins READ ONLY and rolls back. Export **all result sets** privately as JSON. No business/account rows are selected. It inventories tables/columns/constraints/indexes/triggers/functions/ACL/RLS/publications/extensions and migration-tracking column metadata. Store outside Git.
2. After confirming tracking columns exist, collect only `SELECT version,name FROM supabase_migrations.schema_migrations ORDER BY version;` in a read-only transaction. If name/table absent, report that fact and use verified available version column; do not create/repair tracking. Also collect relevant role memberships from pg_auth_members and effective CREATE privileges on public/extensions; do not export pg_authid/password fields.
3. Run existing **`db/verification/migration02_exact_source_export.sql` unchanged** for exact17 Room RPCs. Save the single `exact_source_export` JSON cell, no Markdown. Existing parser in `tests/platform-roles.postgres.mjs` accepts a direct17-element array, `{exact_source_export:[...]}`, or SQL-editor wrapper `[{exact_source_export:[...]}]`. Each row is exactly: `signature`, `source_utf8_base64`, `source_md5`, `source_bytes`, `definition_utf8_base64`, `arguments`, `return_type`, `owner`, `security_definer`, `config`, `acl`. Do not hand-normalize CRLF/whitespace or manufacture any values.
4. **Distinguish timepoints:** `migration02_release_gate.sql` expects pre-Role02 MD5 bodies. If Production already has Role02 guards, those old hashes should differ; that alone is not unexpected drift. The historical test requires the original pre-Role02 export. Obtain that existing release artifact if available; do not overwrite its fixture with current guarded definitions. Current definitions are needed separately for07 review. Compare exact decoded prosrc bytes and signatures; normalized pg_get_functiondef aids semantic comparison but never replaces exact hashes. OIDs are compared before/after within the same database, not across clusters.
5. For07, repeat the exact live replay and raw preflight if definitions change. Current15 definitions have been replayed and hashes pinned. Never substitute a guessed local hash or accept unexplained drift.
6. Optional schema-only fallback: the PO may use an already authorized Supabase CLI `db dump --linked --schema public --file <private-path>` (no `--data-only`) or an existing secured `pg_dump --schema-only --schema=public --no-owner --no-privileges` connection. Do not paste connection strings/passwords into chat. This omits ACL/ownership, so focused catalog export is still required; no full data dump, auth.users export or service-role key needed.

This audit performed equivalent catalog SELECT collection and the raw fingerprint preflight through MCP, never schema export commands or mutations on Production. Dashboard exporter may show only the final result set: save each SELECT separately if using this fallback.

## Preflight, execution gates and recovery

Aggregate historical-data preflight is now PASS; the external per-file release register above resolves the proposed tracking approach without replaying history. PO must approve that procedure and the maintenance window before execution. Rerun exact fingerprints/catalog/aggregate checks immediately before apply. Actual Auth/PostgREST/Realtime/HUY23/frontend readiness remains a separate08 activation gate. Confirm backup and recovery access without collecting secrets here.

PO authorized aggregate preflight and it was executed on2026-12-01; all requested anomaly counts are0. The25 NULL configurations are expected legacy v1. This evidence expires with subsequent writes: repeat before apply, return counts only, and stop01 on new anomalies. Never repair malformed rosters by guessing players.

Recommend session-local `lock_timeout='2s'`, `statement_timeout='120s'` initially, adjusted only after representative version/volume replay and approved window. Keep timeout settings outside SQL fingerprints. A timeout is a stop/review signal, not permission to retry repeatedly or kill sessions. Check catalog lock/activity metadata without selecting query text that may contain personal data. Quiesce app writes through approved operations, drain existing transactions, run one file at a time in exact order. No machine/global setting changes.

01–07 can be installed only after schema/legacy parity approval; keep gates false. Verify old BO3/5/7 and read contracts on approved isolated Supabase runtime before08. **08 requires separate explicit activation approval**, compatible frontend, HUY23 signoff, tested cache/Realtime/RLS, full postflight and acknowledged legacy-correction policy change. Schema readiness alone is insufficient.

After each file: verify migration tracking and exact expected catalog changes; compare functions and ACL against approved manifest. After01 run foundation postflight (all rows pass, including LEFT JOIN missing headers); after07 run v2 postflight with gates still false, all snapshots/counts/score/capacity assertions and complete effective grants. After approved08 gates expected true; validate real client/cache/transport separately without using uncontrolled Production test mutations.

If a file aborts: ROLLBACK that transaction, confirm catalog state; preceding committed files remain installed. Do not rerun already-committed one-shot scripts. Keep01 snapshots and capture hook even if later rollout stops. If activated functionality needs suspension, separately approved operator action sets create_enabled=false and operate_enabled=false, **retaining results_locked=true**; keep v2 readers/frontend. Do not drop tables, unseal snapshots, restore removed memberships, rewrite results, replay Refresh, or re-enable legacy correction. An active Game during freeze needs reviewed recovery/forward fix; do not auto-close. Repair drift through a newly reviewed forward migration; historical applied SQL remains untouched.

## SQL order and SHA-256 manifest

Backend `db/migrations/`, exact order;08 excluded from schema-only rollout:

| Order / filename | SHA-256 | Release verdict |
| --- | --- | --- |
| 20261130_01_game_roster_foundation.sql | 9020AA2A8FE1BB0ABF96BA7E3261EBEB74E080A165402AF92D5FAF6DE2EFFDB3 | PASS — READY FOR CONTROLLED ROLLOUT after PO window/register/apply approval |
| 20261130_02_room_modes_v2_schema.sql | 1C2B1096930CEF0E01D431F97485A2ABF5208022D17E05DB8E3507990830F0F9 | PASS technical review; rollout depends on01/shared gates |
| 20261130_03_room_commands_security.sql | B30E82FF54116A08C3171677EC9419A7B4C3DDF1C23E93FDD34DD5D46553C79B | PASS technical review; rollout depends on01/shared gates |
| 20261130_04_room_preparation_queue.sql | DB5CAB906BE3409820CCFCEE3327200A55F57C80B717302DF8A7255ECF1F9270 | PASS technical review; rollout depends on01/shared gates |
| 20261130_05_games_results_assignments.sql | 8F05E146F67F3A80113E97929B8DEC3621AD97B178D86C9FBE3432FD58839EE6 | PASS technical review; rollout depends on01/shared gates |
| 20261130_06_normal_match_rotation.sql | 5E89A9E66A3057517EC7F232FD8788F3CF86717C4BFB1B63C86EE4BB21F48BFE | PASS technical review; rollout depends on01/shared gates |
| 20261130_07_room_reads_legacy_compat.sql | 2716AE37882A2279729DD810337823F0CB1601E96BB4CE142D80A6E64EA9C721 | PASS technical/live rewrite review; rollout depends on01/shared gates |
| 20261130_08_room_modes_activation.sql | 6D7DB3B850478FE6BC67FB40A7C0C75E96E7C9D15C9D528BC213297F05987D25 | BLOCKED — real Supabase integration/HUY23 readiness and separate activation approval |

## Changed files and recommendation

Audit-only changes: Backend01 sequence revoke;07 structural rewrite safeguards and live-derived fingerprint gate; v2 postflight missing-header fix; new `db/verification/room_modes_production_inventory.sql`, `room_modes_legacy_fingerprint_preflight.sql`; new `tests/room-modes-audit.postgres.mjs`, `room-modes-live-parity.postgres.mjs`. Frontend repository documentation: this audit and updated [local review manifest](ROOM_MODES_LOCAL_REVIEW.md). Raw metadata saved privately in OS Temp, outside Git. All earlier uncommitted work preserved; no historical migrations, HUY23, Quick Team or application UI changed.

Final pre-rollout task changed only this audit document; migration source/checksums and prior uncommitted work remain unchanged. Fresh evidence: aggregate preflight PASS, ledger absence confirmed, no v2 partial-install indicators,0 old transactions/waiting target locks at the observed snapshot. No regression suite rerun is claimed for this documentation-only step; prior validated SQL is unchanged.

**01–07 READY FOR PO APPLY APPROVAL**, subject to the short decision checklist and fresh execution-time checks above. None has been applied. **08 remains BLOCKED** pending separate activation approval, HUY23 signoff and actual Supabase integration evidence. No Production DDL/DML, mutating RPC, tracking write, deploy or Git publication occurred.
