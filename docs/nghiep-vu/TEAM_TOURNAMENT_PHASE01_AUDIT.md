# Team & Tournament — Phase 01 audit

Ngày 18/12/2026. Phạm vi: repository audit và Linear planning, không implementation.

## 1. Executive Summary

Hai bản `CustomAOV_Team_Tournament_README_v1.1.md` đồng nhất từng byte (cmp exit 0), 619 dòng. Source of Truth là v1.1, OD-01–16 giữ nguyên. Cả hai repo ở main, chỉ có specification untracked; không sửa các file này. BE HEAD `c46e3b3793d7bae6c66e1dfee50774c10f2e7d75`; FE HEAD `ce005e0f1870d477d84d47f43bcca1d4a70a533e`.

Workspace Linear CustomAOV, team Development/HUY, project customAOV/P-HUY-1. Workflow có Todo/Backlog/In Progress/In Review/Done/Canceled/Duplicate; dùng Todo, priority High và labels Backend/Frontend/Feature/Integration hiện có. Đã kiểm tra danh sách issues hiện tại; không thấy scope Team/Tournament v1.1 trùng. HUY-19 là lịch sử Series, không phải contract mới: mô tả roster khóa cả series/correction không áp sang Tournament v1.1. HUY-29 quản trị quyền tương lai không phải prerequisite.

## 2. Backend architecture audit

Canonical source ở `customAOV/db/migrations`, verification ở `db/verification`; `db_script.sql` là baseline lịch sử; `db/legacy/fastify` không được replay.

- Auth/Profile: `20261102_huy5_profiles_security.sql` có profiles/game_profiles, trigger tạo profile và chống escalation. Tái sử dụng Account UUID, không tạo identity song song.
- Community thực sự đã có source: `20261210_11_community_core.sql` tạo communities, community_members PK(community_id,user_id), roles owner/admin/member, unique owner, requests/invites/events/receipts. RLS enabled, client table grants revoked, RPC SECURITY DEFINER. `community_role`, `community_need`, `command_community` kiểm tra quyền và khóa Community row.
- `community_remove_member` hiện xóa membership và RSVP chưa mở Room. Phải mở rộng để kiểm tra Team/Captain và xử lý roster, kể cả delete Community. Đây là regression risk cụ thể.
- `20261210_12_community_event_rooms.sql`: `open_event_room` khóa Community rồi event và trả Room có sẵn; `require_room_organizer` có ngoại lệ Host của event Room. Reuse pattern, không coi event Host là BTC của mọi giải.
- `20261130_01_game_roster_foundation.sql`: game_roster_snapshots, game_players, room_game_preparations, room_command_receipts; có constraints snapshot 5v5. `20261130_02_room_modes_v2_schema.sql` kiểm tra NORMAL/COMPETITIVE và BO1/3/5/7. Tournament cần policy/type extension có chủ đích.
- `20261130_05_games_results_assignments.sql`: START ghi snapshot; assignments kiểm tra Hero/Lane; confirm kết quả. `20261210_10_room_flow_v2.sql` thay một số operations và có cancel running Game. Phải audit latest function definitions trước khi nối Forfeit/progression.
- Room queue/random/rotate/cross-team swap hiện hợp lệ cho Custom Room nhưng bị cấm trong Tournament. Cần server guards trên cả entrypoint generic/legacy, không chỉ ẩn UI.
- Chưa thấy persistent competitive Team, Tournament graph/registration, official tournament result hoặc Account award trong canonical migrations. Team a/b của Room không phải Community Team.
- Tests: Node assertions; PGlite phase3; native PostgreSQL runners community, room-flow, room-modes, audit, concurrency; fixtures/pgcrypto/runtime là prerequisites. Audit này không chạy test và không khẳng định live DB PASS.

README tổng quan còn nói Community là future scope, trong khi source mới có migration _11/_12. Source là bằng chứng tồn tại implementation; chưa chứng minh các migration này đã apply lên Supabase. Phase 02 phải đối chiếu ledger, schema, ACL, constraints, function bodies, publication và release flags chỉ đọc trước.

## 3. Frontend architecture audit

Paths dưới `customaov-platform`, source React dưới `base-frontend-web/src`.

- `App.tsx`: React Router, Community list/detail, tournaments list/new/detail, Room và Profile; RequireAuth/RequireRole và AppContext cấp session/role. Cần entity capabilities từ BE cho Host/Captain/BTC.
- `api/community.ts` gọi list_communities/read_community/create_community/command_community/open_event_room trong Supabase mode; Mock dùng localStorage/communityFlow. `community/useCommunity.ts` tải snapshot và refresh sau command; subscribeCommunity dùng local event/storage/focus, chưa phải chứng cứ realtime cross-client từ Supabase.
- `api/sources.ts`: tournaments và registrations vẫn Mock trong Supabase mode. Không được báo hosted integration hoàn tất từ UI có sẵn.
- `packages/contracts/src/tournaments.ts`: TeamCount chỉ 4/8/16; Registration có đúng 5 members và tối đa 2 subs; Team chỉ id/name/logo. Các contract này CONFLICT v1.1, phải thay theo accepted BE handoff.
- `lib/tournament.ts`: standings/podium suy từ SE rounds; không phải group points/H2H hay DE routing. `mocks/tournaments.ts` fixtures không chứng minh generator authoritative.
- `pages/Tournaments.tsx`, `CreateTournament.tsx`, `TournamentDetail.tsx` là nền presentation; cần đổi workflow registration và graph, không giữ manual roster hay manual authoritative scoring.
- `Profile.tsx` có history và AchievementsTab; reuse layout/read surface, thêm dữ liệu awards riêng mà không đổi Match History integration.
- RoomModesConsole/RoomFlowParts/SeriesPanel và Hero/Lane presentation có thể reuse; không clone nguyên engine hoặc đưa queue/random vào Tournament.
- `api/supabase/realtime.ts`: subscriptions, reconnect/backoff, cleanup và version-aware refetch; reuse pattern nhưng xác minh visibility/grants trước khi subscribe bảng mới.
- Tests component/unit hiện có; scripts e2e-community, e2e-room-flow, e2e-room-modes-v2, e2e-roles. UI tokens ở index.css, AppShell/Container/PageHeader/Modal và error/loading primitives tái sử dụng. Kiểm chứng responsive/keyboard ở phase FE.

## 4. Coverage và gap analysis

EXISTING dưới đây nghĩa là bằng chứng source, không đồng nghĩa runtime acceptance.

| Requirement | Status | Evidence / gap | Planned owner |
|---|---|---|---|
| Account, Community membership/roles | EXISTING / NEEDS VERIFICATION live | profiles security, community_core RPC; ledger chưa xác minh | BE foundation |
| TEAM-01–03; TEAM-BR-01–07,11; T01–05,T22 | NEW | Community foundation có sẵn, Team/request chưa có | BE creation + FE directory |
| TEAM-04–06; TEAM-BR-08–12,15; T06–22 | NEW | community_remove_member chưa có Team invariant | BE membership + FE detail |
| TEAM-BR-13–14; TOUR-02; TOUR-BR-03–08; R07–20 | NEW / CONFLICT old DTO | fixed 5+2 RegistrationSchema | BE registration + FE registration |
| TOUR-01; TOUR-BR-01–02; R01–06 | PARTIAL presentation / NEW BE | Tournament pages/mock; scope/link gate absent BE | BE lifecycle + FE overview |
| TOUR-03; BRK-BR-01–04,08; B01–07,B11,B30 | NEW / CONFLICT old size enum | TeamCount 4/8/16, SE helpers only | BE SE/DE + FE bracket |
| BRK-BR-05–07; B08–10,B23–28,B30 | NEW | standings is elimination labels, not round robin | BE group + FE bracket |
| TOUR-04; B12–20 | NEW | Room version receipts reusable, no tournament lock | BE placement + FE bracket |
| TOUR-05–06; TRM-BR-01–07,10–11; M01–16,M25–26 | PARTIAL / CONFLICT ordinary operations | BO/snapshots existing; queue/random forbidden for Tournament | BE Room + FE Room |
| TOUR-07; TRM-BR-08–09; B18,B21–29; M17–24 | NEW around existing result core | confirm_game_result_v2 no tournament graph propagation | BE result + FE Room/bracket |
| TOUR-08; A01–06 | PARTIAL UI / NEW BE | Profile AchievementsTab; awards absent | BE awards + FE results |
| A07; §11.1; §14.3 | NEW acceptance | Existing runners are infrastructure only | QA backend + QA E2E |

UI coverage: TEAM-UI-01–02→FE directory; 03–04→FE Team detail; TOUR-UI-01–04→FE overview/registration; 05–07,10→FE bracket; 08–09→FE Room; 10–11→FE results/awards. All 22 T, 20 R, 30 B, 26 M, 7 A scenarios (105 total) have implementation owners and QA coverage. Spec has feature/UI/BR/TC identifiers, no separate FR/AC numbering; do not invent IDs. All OD-01–16 apply to every issue. Unmapped requirement groups: none in this planning matrix; executed acceptance coverage: NOT RUN.

## 5. Dependency and impact

Community + Account → Team → registration/live roster → graph/placement → Tournament Room → actual Game/series result → standings/advancement → champion → Account awards. Permission boundaries: Community Host approves creation; current Team Captain controls membership/register; tournament BTC controls graph/Room/results. Global roles do not replace entity relationships.

Lock ordering must be designed across Community, Account membership, Team, tournament registrations, graph match, Room and series. Concurrent approval/Add can otherwise duplicate Account in different approved Teams; current Community-only locks cannot serialize cross-Community events. Specify deterministic lock ordering and test independent database sessions. Race START/Kick must choose one valid serialized result; started snapshots remain intact. Race placement/START requires graph-version validation. Result/Forfeit/finalization retries must produce one logical result/award. Membership mutation vs champion finalization must produce one well-defined award snapshot.

Tombstone/snapshots protect dissolved Team identity and historic names. BYE must not create Room/Game/stats; TBD must wait. DE missing loser routing, group ties and stale pre-lock Room are high-risk tests. Invitation link must not expose secret via public read DTO or logs. RLS deny direct table reads may require authorized refetch rather than assuming postgres_changes works.

## 6. Implementation sequence and readiness

1. Phase 02 foundation: read-only runtime diff; normalize contract, schema, permission and lock order. Implement Team, then tournament lifecycle/registration, graph, Room, results/awards in BE.
2. Run disposable BE suites and review additive migration/security/rollback. Separate user approval required before shared Supabase apply; authorized rollout once, postflight and accepted contract.
3. FE consumes accepted contract; adapters/Mock/realtime first, then Team and Tournament UI, Room, results.
4. Full isolated E2E and existing-feature regression; report source/unit, disposable DB, Supabase runtime and browser evidence separately.

Ready to begin Phase 02 verification/design. Not ready to apply migrations or implement FE against assumed contracts. No need to reopen closed OD decisions. Group-sizing heuristic, tie fallback, first-Forfeit lock and champion membership snapshot timing remain documented I defaults. Material runtime contradictions must be escalated when discovered. No Production metadata/mutation or browser tests were performed in Phase 01; no runtime PASS claimed.

## 7. Linear issue register

Creation and verification results are recorded in the companion issue register after Linear writes complete.
