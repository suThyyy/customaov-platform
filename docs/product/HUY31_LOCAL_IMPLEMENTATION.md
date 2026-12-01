# HUY-31 — Local foundation handoff

> Release accepted2026-12-01. This foundation checkpoint is historical; current UAT/rollout/Git publication status is ROOM_MODES_RELEASE_FINALIZATION.md. Do not rerun applied migrations from this handoff.

> Historical foundation checkpoint. PO subsequently approved continuous HUY-31–38 implementation. Current branch, environment policy, implementation and test evidence are in [ROOM_MODES_LOCAL_REVIEW.md](ROOM_MODES_LOCAL_REVIEW.md). The foundation-only stop/gating statements below describe that earlier checkpoint, not the current execution authorization.

Ngày 30/11/2026. **LOCAL IMPLEMENTATION READY FOR REVIEW — NOT DEPLOYMENT READY.**

PO đã duyệt BR-01–16 và [technical baseline](ROOM_MODES_IMPLEMENTATION_PLAN.md), cho triển khai local HUY-31. Dừng ở foundation này, chưa triển khai HUY-32–38. Không commit/push, merge main/dev, deploy hoặc chạy SQL trên Supabase.

## Source và diff

Frontend giữ `feat/community-tournament-ui`, baseline `7c8c584c5e00d0deb1e3dd6822a1b9a6b9433d8a`. Backend repo `customAOV` baseline `5f328d5cd180bc8c317e81c8c26e7f633e8537db`; tạo nhánh local `feat/huy31-game-roster-foundation` từ checkout dev sạch. Không tạo commit hoặc đổi refs remote.

| File mới | Nội dung |
| --- | --- |
| Backend `db/migrations/20261130_01_game_roster_foundation.sql` | Additive schema/capabilities, atomic backfill + seal per-Game roster, capture hook cho legacy START, read RPC/RLS, future draft/receipt tables, v2 activation guards |
| Backend `db/verification/huy31_foundation_postflight.sql` | Read-only snapshot cardinality, RLS/table grants và RPC/helper ACL checks |
| Backend `tests/helpers/huy31-local-postgres.mjs` | Cluster native disposable bind 127.0.0.1, temporary directory/port, historical SQL + role fixture, cleanup có kiểm tra đường dẫn |
| Backend `tests/huy31-foundation.postgres.mjs` | Backfill/rollback/idempotency, role/RLS/RPC, Host-participant, BO3/5/7, Hero/Lane timing và actual concurrent lock tests |
| Frontend `src/api/supabase/roomModesFoundation.ts` | Typed read contracts; explicit real v1 capability negotiation; fail-closed payload validation, không mock fallback |
| Frontend `src/api/supabase/roomModesFoundation.unit.test.ts` | 19 contract/negative tests |

Thay đổi tài liệu: cập nhật technical baseline theo approval/timing PO; tài liệu này mới. Giữ nguyên `todo.md` và discovery uncommitted trước đó. Không sửa applied migrations, existing Room/Auth/Quick Team components, env/dependency files hoặc HUY-23 SQL/UI.

## Foundation hoạt động gì

- Room metadata thêm room_mode và lifecycle_contract_version; configured BO3/5/7 nhận COMPETITIVE. Legacy best_of null giữ unclassified, không giả NORMAL.
- Mở schema constraints cho BO1 nhưng **guard vẫn chặn tạo BO1, NORMAL hoặc lifecycle v2**. Active Series vẫn rules_version=1. Đây không phải triển khai Competitive BO1 hoặc NORMAL.
- Mỗi Game cũ có header snapshot sealed + đúng 10 `game_players`, 5 Xanh/5 Đỏ. Dữ liệu lấy từ Series snapshot cũ, không live membership. Skill lịch sử thiếu thì NULL; captured_at là thời điểm capture, không giả timestamp START.
- Snapshot origin phân biệt `legacy_series_backfill` và `legacy_start_capture`. AFTER INSERT hook chụp Game legacy mới trong cùng START transaction; failed capture rollback Game và version. Không đổi cách HUY-23 gán tướng/lane.
- Seal chặn INSERT/UPDATE/DELETE vào roster đã chốt, kể cả trusted application code vô tình ghi. No membership FK/cascade làm mất lịch sử. Backfill helper private, gọi lại trên sealed Game không viết lại.
- Migration khóa các bảng nguồn khi backfill + cài trigger; test native xác nhận DDL đợi START đang giữ lock và vẫn backfill Game vừa commit. Không có khoảng trống bỏ sót Game.
- `read_room_capabilities(room_id?)` và `read_game_roster(game_id)` yêu cầu permanent authenticated session và quyền Room khi có target. Private helper ACL cũ không bị mở rộng: policy dùng wrapper boolean hẹp `can_read_game_roster`.
- Preparation và receipt tables chưa có client write grants/RPC. Không có atomic Refresh/Keep/Swap mới trong HUY-31; đó là HUY-32/34.

Capability hiện tại:

```json
{
  "schema_version": 2,
  "lifecycle_contract_version": 1,
  "game_roster_snapshots": true,
  "v2_mutations_enabled": false,
  "normal_enabled": false,
  "between_game_preparation": false,
  "immutable_results_enabled": false,
  "create_best_of": [3, 5, 7],
  "planned_best_of": [1, 3, 5, 7],
  "hero_lane_timing": "post_start_until_result_confirmation",
  "hero_lane_integration_ready": false
}
```

Frontend read module chưa nối vào production UI/Realtime để không bật hành vi HUY-37. Chỉ khi capability RPC thật sự thiếu (PGRST202/42883 và tên RPC khớp) mới nhận real-v1 capability. Network, RLS, internal dependency hoặc malformed responses phải báo lỗi; read snapshot không giả lập từ mock hay tự suy từ live lineup.

## Timing Hero/Lane đã chốt

PO xác nhận: **sau START được chọn/sửa Tướng và Lane, khóa khi Match ID + bên thắng được confirm thành công trên Backend**. START chỉ khóa roster/team. Failed confirm không khóa setup chưa finalized.

Test dùng nguyên RPC `assign_series_game` hiện có: gán/sửa sau START thành công, confirmed result rồi thì RPC từ chối. Không sửa HUY-23. `hero_lane_integration_ready=false` vì developer phụ trách vẫn cần review chuyển roster lookup từ series_players sang game_players khi v2 cho đổi người giữa Games. Đây là integration review còn thiếu, không phải timing PO còn mở.

`immutable_results_enabled=false` là khai báo trung thực: foundation chưa thay correction RPC legacy. Result immutability toàn hệ thống/receipt-driven confirmation thuộc HUY-35/36; không được coi là đã hoàn tất từ test khóa assignment sau END.

## NORMAL Làm mới và Host tham gia

Luật đã chốt: loại active playing membership của **toàn bộ 10 người trong snapshot trận xong**, kể cả Host chơi trận đó. Không xóa owner_id, platform role, account hoặc historical snapshots. Không bảo lưu membership người thứ 10 chỉ vì là Host; không tự requeue.

Test fixture có 9 guest + Host, START rồi chuyển cả 10 membership sang left và remove Queue entries: active memberships=0, snapshot còn đúng 10, Host vẫn đọc roster và giữ ownership. `huy9_can_access_room` hiện cho owner đọc độc lập membership.

Đây là kiểm tra **postcondition/RLS ownership** của contract tương lai bằng local fixture SQL, không phải atomic Làm mới RPC đã implement. Atomic removal + FIFO promotion tối đa 10, receipt/retry và partial lineup nằm ở HUY-32/34, chưa chạy feature acceptance.

## Validation mới nhất

| Kiểm tra | Kết quả |
| --- | --- |
| Native disposable PostgreSQL | **106 assertions PASS**, server portable PostgreSQL 19; fresh cluster/localhost-only, không nhận database URL |
| Backfill | Malformed roster rollback cả DDL; per-Game 10/5v5; unknown skills không bịa; historical score/results/assignments/revisions giữ nguyên; idempotent helper |
| Concurrency | Actual separate connections: migration chờ in-flight START rồi capture Game commit; concurrent same-version START có một thành công, một 40001; snapshot đúng10/no orphan |
| Security | Anonymous/Guest/User/nonowner ADMIN/SUPER_ADMIN denial, eligible member read/Leave revocation, owner read, private helper/write grants, sealed roster mutation denial |
| Regression | BO3/5/7 hoàn tất dưới capture hook, giữ roster/history; Host playing membership removal; Hero/Lane hậu START và khóa sau confirmed result |
| Frontend full suite | **57 files / 376 tests PASS**, gồm19 tests mới; baseline trước HUY-31 là56/357 |
| Typecheck | PASS |
| Lint | PASS, 0 errors / 2 existing AppContext warnings |
| Build | PASS; dependency Zod PURE-comment warnings hiện có |
| Browser/hosted E2E | NOT EXECUTED; không đổi UI, không dùng Production cho write acceptance |

Lệnh tái chạy từ Backend repo:

```powershell
# Trỏ tới bộ PostgreSQL local đầy đủ có initdb/pg_ctl/postgres và share files.
$env:HUY31_PG_BIN = '<local-postgresql-bin>'
node tests/huy31-foundation.postgres.mjs ../customaov-platform
```

Từ frontend: `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test -- --run`, `npm.cmd run build`. Chạy whitespace check cho cả hai repo và file mới trước review.

## Giới hạn bằng chứng và lỗi đã xử lý

- Role migration02 dựa trên exact Production source export, nhưng file export không có trong checkout. Test fixture áp dụng historical migrations + role migration01, lấy **nguyên helper** require_room_organizer từ migration02 và gắn entry guards tương đương trên source historical. Không bypass source hash gate rồi tuyên bố migration02 đã PASS: gate đó **chưa được chạy**, live parity chưa xác minh.
- Supabase metadata MCP không khả dụng; không đọc/ghi Production để khắc phục. Native local SQL không chứng minh live RLS/PostgREST schema cache.
- PostgreSQL18 trong Program Files thiếu postgres.bki; lần đầu initdb thất bại do môi trường. Dùng bộ portable local có sẵn để chạy tests thực tế. Không thêm dependency/download.
- Lần đầu pg_ctl bị giữ pipe handle trên Windows: dừng đúng runner/cluster đó; harness chuyển native process stdio=ignore, có timeout. Các lần sau tự dừng/xóa đúng temp directory.
- Test phát hiện policy mới gọi helper legacy không được authenticated EXECUTE; đã sửa bằng narrow wrapper, không cấp lại quyền cho helper cũ; native matrix/postflight sau sửa PASS.
- Lệnh dọn temp cluster bị hệ thống kiểm tra tự động chặn; cluster đã dừng. Thư mục `customaov-huy31-ISrArj` còn trong OS temp, chỉ fixture/log local, ngoài Git; không thử xóa bằng đường khác. Không có process database của các test cuối còn chạy.

## Migration risk / gate trước bất kỳ deployment

1. **Không apply Production từ file này.** Cần metadata inventory thực tế: constraint names, role guards, internal ACL, existing malformed rosters/duplicate unended Games và data volume.
2. Migration one-shot transactional, không phải script rerunnable. Private capture/backfill là idempotent. Access-exclusive locks có downtime risk với lịch sử lớn; đo trên dữ liệu synthetic lớn, review lock_timeout/maintenance window/batching trước rollout riêng.
3. Unique unconfirmed Game index hoặc roster validation có thể dừng trên dữ liệu drift. Rollback không xóa history; không tự repair bằng cách bịa roster/result.
4. Không drop snapshots để rollback. Tắt v2 activation, giữ read-only foundation; future v2 migration phải thay capture hook/guards có version trước bật rules_version2. Client v1 không được thao tác v2 Room.
5. Review HUY-23 game-specific lookup trước đánh dấu integration ready. Chưa bật between-Games edits, NORMAL/BO1, immutable results hoặc receipt RPCs trong HUY-31.
6. Baseline plan được duyệt không phải quyền deploy; cần PO review diff này trước HUY-32 trở đi. Linear chỉ đọc, không tự chuyển HUY-31 Done.

**Dừng sau HUY-31 local foundation để PO review.**
