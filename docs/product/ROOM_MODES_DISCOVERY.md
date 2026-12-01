# Room Modes — discovery, BO roster audit và product preview

Ngày: 30/11/2026. **PROPOSAL — CHƯA DUYỆT TRIỂN KHAI.**

> Lịch sử discovery revision 1. PO đã chốt nghiệp vụ mới trong `todo.md` revision 2: roster riêng từng Game, được thay prep giữa Games, NORMAL mặc định có Giữ/Làm mới, Kick không tự bù và kết quả bất biến sau confirmed. Các đề xuất/điểm chờ duyệt trong mục 4–8 bên dưới đã được thay thế bởi [ROOM_MODES_IMPLEMENTATION_PLAN.md](ROOM_MODES_IMPLEMENTATION_PLAN.md). Giữ nguyên phần audit để phân biệt source hiện tại với target; business đã duyệt không đồng nghĩa được phép bắt đầu implementation.

Phạm vi theo `todo.md`: đọc source, quan sát hosted ở chế độ không ghi dữ liệu, đề xuất thiết kế và tạo kế hoạch Linear. Không thay implementation Room, Quick Team hoặc HUY-23.

## 1. Baseline và độ tin cậy của bằng chứng

| Nguồn | Kết quả quan sát |
| --- | --- |
| Frontend local | `feat/community-tournament-ui`, HEAD `7c8c584c5e00d0deb1e3dd6822a1b9a6b9433d8a`; tracked tree sạch trước task; `todo.md` untracked được giữ nguyên |
| Remote qua `git ls-remote` | `main` = `7c8c584c5e00d0deb1e3dd6822a1b9a6b9433d8a`; `dev` = `614587b93439434d99518887aaae8573dedb7a6e` |
| Backend source đọc tại repo kế bên `customAOV` | HEAD `5f328d5cd180bc8c317e81c8c26e7f633e8537db`; tracked tree sạch; không sửa hoặc chạy SQL |
| Hosted | `https://customaov-platform-main.vercel.app/` mở được trong Chrome DevTools; bundle `/assets/index-tV0R-gyv.js`; banner nói Auth/Profile/Room dùng Supabase, các phần khác là demo |
| Vercel MCP | Team `game-hub19`, ID `team_RKzOzjeg7CbU7wL5OIGunqc4` đọc được. List projects theo slug, mặc định và team ID đều rỗng. Lookup deployment hostname và project theo tên hostname trả `404 not_found`. Không kết luận project đã bị xóa hoặc không có deployment |
| Commit/branch/environment hosted | **UNKNOWN**: không có deployment metadata để chứng minh hosted bằng local hay thuộc Production/Preview; tên hostname không phải bằng chứng environment |
| Supabase metadata | **NOT VERIFIED**: Supabase MCP không được cung cấp trong phiên này; không thay bằng kết nối privileged/SQL trực tiếp |
| QA authentication | Không có authenticated account menu/session trong browser đang mở; không có cơ chế credential an toàn được cung cấp. Không đăng ký, nhập credential hoặc vượt guard |

Những kết luận SQL dưới đây là **source audit**, không phải chứng nhận live RPC/RLS. Linear HUY-19/20/24 có checkpoint cũ ghi Backend đã deploy; đây là bằng chứng lịch sử, không thay kiểm tra source parity hiện tại.

## 2. Room inventory hiện có

Đã đọc README, AGENTS gốc/frontend, changelog UI mới nhất, [handoff Phase 3](PHASE3_FRONTEND_INTEGRATION.md), [đề xuất Room Config cũ](ROOM_CONFIG_BACKEND_SPEC.md), [playbook CI/CD](../VERCEL_CI_CD.md), adapter, UI, SQL migrations và tests.

`ROOM_CONFIG_BACKEND_SPEC.md` là proposal cũ: các tên `create_open_room(config)`/`update_open_room_settings` và phát biểu public join không cần invite không mô tả adapter hiện tại. Dùng manifest/source hiện tại, không lấy proposal cũ làm live contract. README mô tả hướng sản phẩm; không xem mọi dòng là acceptance đã chạy.

| Khu vực | Hành vi trong source | Browser hosted |
| --- | --- | --- |
| Wizard bước 1 | Tên 3–60 ký tự, BO3/5/7, Public/Private; mặc định BO5/private; chưa có NORMAL hoặc BO1 | Chưa xem được vì guard đăng nhập |
| Bước 2 | Fun/Tryhard chỉ là nhãn; không quyết định balancing | Source only |
| Bước 3 | Random/Tier/Rank; có validation Tier/Rank/score | Source only |
| Bước 4 | Review, create qua `create_series_room`; chỉ chuyển Room khi create thành công | Không create |
| Config | Name/BO/access không có UI edit; style/allocation qua RPC có version và state guard | Không mutation |
| Invite | `/join/:inviteCode`, auth + xác nhận join; discovery dùng invite trong router state; UUID không là credential | `/join/discovery` chuyển tới login và giữ `next`; không redeem |
| Queue | Waiting FIFO theo `queue_seq`, active Waiting+Selected tối đa 50; Host add nickname/guest; PREPARE chọn đúng 10 hợp lệ | Không join/add/prepare |
| Allocation | Client tính Random/Tier/Rank, persist `save_open_room_lineup`; server kiểm tra 10/5v5/mode; TeamReveal chỉ trình diễn dữ liệu đã lưu | Không xác minh hosted |
| Swap/Replace/Kick | Swap và Replace atomic; Replace chọn đầu Waiting; Kick là thay membership, khác roster snapshot | Source audit ở mục 3 |
| START/END | Configured Room dùng Series RPC; legacy START/END bị chặn trên configured Room; END cần Match ID/winner/confirm | Không start/end/report |
| BO | BO3/5/7 target 2/3/4; Room có nhiều Series theo `round_no`, mỗi Series nhiều Games; chỉ một Series chưa complete | Source only |
| History | `series_players` theo Series; Games lưu assignments/results riêng; revisions append-only qua contract; HOST_REPORTED/UNVERIFIED | Không chứng minh game verification |
| History UI | `SeriesPanel` chọn Series active hoặc cuối cùng, render Games/revisions của Series đó; read model có nhiều Series nhưng UI chưa có browser xem toàn bộ Series cũ | Cần mở rộng history navigation |
| Hero/Lane | `assign_series_game`; per-Game, team lấy từ roster đã chốt, auto/manual; reveal Roulette/Meteor có skip/reduced-motion | Chỉ đọc; không sửa HUY-23 |
| Realtime | rooms/members/queue/current_players → refetch Room và Series, đọc lại version tránh ghép snapshot khác version; reconnect/logout cleanup | Chưa kiểm tra hai client |

Source chính: [CreateRoom](../../base-frontend-web/src/pages/CreateRoom.tsx), [RoomConfig](../../base-frontend-web/src/api/roomConfig.ts), [SupabaseRoomView](../../base-frontend-web/src/components/domain/SupabaseRoomView.tsx), [roomActions](../../base-frontend-web/src/api/supabase/roomActions.ts), [configuration](../../base-frontend-web/src/api/supabase/configuration.ts), [SeriesPanel](../../base-frontend-web/src/components/domain/open-room/SeriesPanel.tsx), [series](../../base-frontend-web/src/api/supabase/series.ts), [Realtime](../../base-frontend-web/src/api/supabase/realtime.ts).

### Browser observations thực tế

- Home hiển thị banner Supabase và các khối demo có nhãn. Khối Phòng đang mở ban đầu loading, sau đó báo không tải được. Chưa xác định nguyên nhân.
- Direct `/rooms/new` chuyển sang `/?login=login&next=%2Frooms%2Fnew`, có modal email/password; không có session QA để mở wizard/console.
- Direct `/join/discovery` chuyển sang `/?login=login&next=%2Fjoin%2Fdiscovery`; chưa kiểm tra fallback sau auth.
- Chrome MCP console không trả messages; network list fetch/xhr trả rỗng dù UI có lỗi tải. Không có request/status evidence để gán lỗi cho RLS, mạng hoặc RPC.
- Đã chụp viewport qua Chrome MCP. Lưu PNG vào đường dẫn repo bị MCP từ chối workspace-root; ảnh inline lấy được nhưng không có PNG được lưu trong repo. Không chụp credential hay private Room.
- Không thực hiện acceptance responsive hoặc mutation hosted. Create/join/Queue/balancing/BO/Hero-Lane: **NOT EXECUTED**.

## 3. Audit BO3/5/7 — verdict theo source

Các đường dẫn `db/...` và `tests/...` trong mục này thuộc repo Backend `customAOV`, chỉ đọc. Không thuộc backend Fastify dự phòng trong frontend monorepo.

| Câu hỏi | Verdict source | Enforcement và test liên quan |
| --- | --- | --- |
| A. Swap hai Selected trước Game 1 | **ALLOWED**, khi đã PREPARE, allocated 5v5, đúng Host/version | `20261119_01_room_queue.sql:38` `swap_open_room_players` → `huy11_lock_preparing`; frontend `OpenRoomLineup`. `tests/phase3-postgres.cjs:100–106` kiểm tra cross/same-team |
| B. Replace trước Game 1 | **ALLOWED**, có Waiting hợp lệ; thay đầu FIFO, giữ slot/team | `20261119_01_room_queue.sql:19` `replace_open_room_player`; stale/version lock; tests `phase3-postgres.cjs:84–99`, frontend `roomActions.unit.test.tsx` one-RPC/no repair |
| C1. Swap giữa Game 1 và 2 | **BLOCKED** | `report_series_result` chỉ chuyển Room sang ended khi clinch; chưa clinch Room vẫn active. `huy11_lock_preparing` (`20261103_huy11_room_lineup.sql:28–40`) đòi preparing; Swap không có đường bypass client |
| C2. Replace giữa Game 1 và 2 | **BLOCKED** | Cùng preparing guard; frontend permissions.replace false khi active. Test source có active Replace rejection; chưa có test riêng mọi khoảng between-games |
| C3. Remove một thành viên | **ALLOWED đối với membership**, **BLOCKED đối với thay roster Series** | `20261119_05_queue_lifecycle.sql:27–35` Kick gọi internal Kick; thân ở `20261104_huy11_kick_replace_selected.sql` chỉ đổi current players khi preparing, không chặn Kick active. `phase3-postgres.cjs:122–123` chủ động Kick trong Game 1 và khẳng định roster không đổi. Self Leave ở `20261119_05_queue_lifecycle.sql:15–24` đổi membership/queue, không sửa series_players |
| C4. Chọn 10 người mới trong cùng BO | **BLOCKED** qua PREPARE và save lineup | `prepare_next_open_room_round` chỉ idle/ended (`20261103_huy11_room_lineup.sql:97–128`); save yêu cầu preparing và giữ tập Selected. Game sau chỉ nhận room/version, không nhận roster payload |
| C5. Chạy Random/Tier/Rank lại trong BO | **BLOCKED** đối với persist đội; client tùy ý tính toán không đổi server | `save_open_room_lineup` → preparing guard; `set_room_allocation_mode` (`20261119_05_queue_lifecycle.sql:47–59`) chặn active. UI lineup chỉ render preparing |
| D. Trong IN_GAME | **BLOCKED** Swap/Replace/new roster; **ALLOWED** membership Kick/Leave theo source, không thay locked roster | Cùng guards; Hero/Lane là mutation riêng được phép, không phải thay đội |
| E. Khóa cả Series hay từng Game | **Khóa cả Series** sau START Game 1 | `20261119_03_series.sql:71–99` `start_series_game`: chỉ insert series_players ở nhánh tạo Series; nhánh tiếp tục chỉ insert Game |
| F. Snapshot từng Game | **Có roster lịch sử ổn định qua Series**, không có bảng roster copy độc lập từng Game | `series_players` PK(series_id,member_id), unique slot; Games FK Series. Assignments/results per-Game. Client không có quyền INSERT/UPDATE/DELETE bảng snapshot. Game cũ join cùng immutable Series roster; thay membership/live current players không viết lại roster đó |
| G. BO3/5/7 giống nhau | **Có trong source** | Cùng RPC/state machine; `target := best_of/2+1`; `phase3-postgres.cjs:48` loop `[3,5,7]`, roster assertions trong mỗi Game |
| H. Backend hay UI | **Backend enforcement trong source**, không chỉ disable UI | Room lock + state/version guards, RLS và revoke direct table writes; role+ownership qua `require_room_organizer` của `20261123_02_room_role_authorization.sql`; live parity **UNKNOWN** |
| I. Hai Host actions đồng thời | **Không có đường bypass roster lock trong các RPC đã đọc**; live race **UNKNOWN / NOT EXECUTED** | `series_host` và `huy11_lock_preparing` lấy Room FOR UPDATE, kiểm version; START vs Swap serialize. `tests/phase3-concurrency.cjs` có race capacity và same-version Replace, chưa đủ START-vs-Swap/Leave/Kick matrix. Không phải mọi RPC nhận expected-version: Kick/Leave/PREPARE dùng lock, không hứa stale rejection cho chúng |

### Discrepancies cần xử lý trong kế hoạch

1. README/criteria HUY-20/22 nói active membership không được thay đổi; SQL và test cho phép Kick nhưng giữ snapshot. Phải chọn định nghĩa và chính sách rõ, không tuyên bố toàn bộ membership đang khóa.
2. Configured PREPARE Kick Selected gọi Replace trước. Nếu không có Waiting, Replace raise `No waiting player available`, transaction rollback; khác mục tiêu README cho phép thiếu slot rồi bổ sung sau. Đây là source finding, chưa thử hosted.
3. Giữa Games không phải trạng thái preparing: `game.ended_at` đã có nhưng `rooms.current_round_state` vẫn active. UI mode mới không được suy luận quyền đổi roster chỉ từ Game ended.
4. Source lưu nhiều Series/Room, không phải một Room chỉ có một Series. Tuy nhiên `best_of`/configuration thuộc Room, current round bám Series và history UI mặc định chỉ hiện Series hiện tại/cuối; cần bỏ các giả định này ở phần presentation một cách có kiểm soát.
5. Các contract mới phải kiểm tra membership-version invalidation, kể cả khi không còn Waiting/Selected entry để queue trigger tăng version; hiện chưa đủ bằng chứng để hứa mọi membership event đều đổi rooms.version.

### Test evidence trong đợt discovery

- Đã chạy offline: `roomActions.unit.test.tsx` 17, `roomMutations.unit.test.ts` 33, `SeriesPanel.test.tsx` 12, `configuration.test.tsx` 3, `roomConfig.test.ts` 10, `supabase/realtime.unit.test.ts` 3: **6 files / 78 tests PASS**.
- Các filter đầu có tên đường dẫn configuration/realtime không tồn tại; Vitest chỉ chạy file khớp. Đã tìm lại và chạy đúng các file thực tế ở trên, không tính filter không khớp là test PASS.
- Test SQL/PGlite/PostgreSQL Backend chỉ đọc, **không chạy lại**. Tests là coverage hiện có, không phải kết quả mới.
- Không chạy full suite/typecheck/lint/app build vì không sửa application; pretest tự build shared packages thành output ignored. Không dùng kết quả release trước làm fresh acceptance.

## 4. Data model và lifecycle đề xuất nhỏ nhất

**Tất cả mục này chưa được PO duyệt.**

- Thêm `rooms.room_mode`: NORMAL/COMPETITIVE, độc lập với `play_style` và `allocation_mode`. Không tái sử dụng từ “mode” đang có cho Random/Tier/Rank.
- COMPETITIVE: `best_of in (1,3,5,7)`; giữ Room → Series → Games và roster lock hiện tại.
- NORMAL: Room `best_of` null theo nghĩa không có giải BO tổng; mỗi trận dùng một `room_series(best_of=1)` và một `series_games`. UI ẩn Series score/winner tổng, hiển thị Trận #N. Điều này yêu cầu bỏ dispatch `Boolean(best_of)` cho Room NORMAL đã có mode: không để NORMAL rơi vào legacy START/END không lưu result.
- Roster giữ trong series_players; NORMAL một Series/match nên có snapshot riêng từng trận. Không thêm một engine/lịch sử song song nếu không cần.
- Mở constraint/type/validators/read models cho BO1; không chỉ sửa UI selector. Guard configured Room dùng mode/schema-aware capability; legacy null-mode giữ compatibility rõ ràng.
- Backfill có inventory: configured BO3/5/7 → COMPETITIVE; legacy best_of null cần mapping PO duyệt. Không suy luận tất cả null là NORMAL, không tạo history giả cho trận cũ chưa có results.
- Mode/BO/name/access immutable sau create; style/tool giữ luật cập nhật có version. Read public discovery mở rộng field mode/BO tối thiểu, không mở broad RLS hoặc bỏ invite-first.
- Giữ partial unique một active Series/Room, queue_seq, 50 active entries và result provenance. Migration additive, rollout Backend/contract trước frontend; không sửa migration đã áp dụng.

### NORMAL

`OPEN → PREPARE → IN_GAME → MATCH_COMPLETE → PREPARE trận kế → … → CLOSED`

`MATCH_COMPLETE` là nhãn UX đề xuất, không khẳng định enum DB mới cần tồn tại; có thể ánh xạ Room ended + internal Series complete. END không tự START trận mới. `Trận tiếp theo` chuẩn bị snapshot mới trong cùng Room/invite. Default lấy đầu FIFO; `Giữ đội hình` là opt-in cần RPC server kiểm 10 thành viên còn hợp lệ và luật ưu tiên đã duyệt. Không auto requeue hoặc reset Waiting.

### COMPETITIVE

`OPEN → PREPARE → START Game 1 (lock roster) → report → [Next Game cùng roster] → SERIES_COMPLETE → Next Series hoặc Close`

BO1 hoàn tất sau một kết quả hợp lệ, không Next Game 2. BO3/5/7 không đổi rules. Giữa Games, UI hiện lời giải thích roster khóa; nếu PO muốn substitution phải tách thiết kế khác, không ngầm bật Swap/Replace.

### Correction và closing

Giữ server-derived score, append revision, chặn correction làm invalid Games sau. Đề xuất không reopen historical Series sau khi trận/Series sau đã PREPARE. NORMAL correction chỉ đổi winner/Match ID theo audit, không đụng lineup trận kế. Active game/Series chặn Close; muốn abandon/forfeit cần PO duyệt riêng.

## 5. Product preview để PO review

Đây là preview nội dung và flow; không thêm route/component hoặc triển khai prototype lên app.

| Màn hình | Nội dung/điều khiển đề xuất | Khác hiện tại |
| --- | --- | --- |
| Wizard 1 — Thông tin phòng | Tên; radio **Phòng thường** — nhiều trận độc lập / **Thi đấu** — một BO; conditional BO1/3/5/7; Công khai/Riêng tư; giữ giải thích invite | Thêm mode và BO1; NORMAL không hiện BO |
| Wizard 2 — Phong cách | **Vui vẻ** / **Tryhard**; nhãn không thay thuật toán hay quyền | Giữ bước hiện có, tránh nhầm “Thi đấu” với Tryhard |
| Wizard 3 — Chia đội | Random/Tier/Rank; giải thích skill validation trước START | Reuse bước hiện tại |
| Wizard 4 — Tổng quan | Tên/mode/BO nếu competitive/access/style/tool; **Tạo phòng**; quay lại sửa; pending/error sau RPC | NORMAL ghi “Các trận độc lập”; không summary BO5 ẩn |
| NORMAL trước trận | Badge Phòng thường; Trận #N; Waiting + Selected; Prepare/chia đội/Swap/Replace theo quyền | Không tổng score Xanh–Đỏ qua nhiều trận |
| NORMAL sau END | Winner và Match ID; nhãn chủ phòng báo cáo/chưa xác minh; **Trận tiếp theo**; tùy chọn giữ đội/đổi roster; link Lịch sử | Snapshot cũ read-only, không phải edit cùng trận |
| Competitive giữa Games | BO và score; “Đội hình khóa trong toàn bộ Series”; **Bắt đầu Game #N**; không bật chia lại/Replace | Giữ hành vi hiện tại và giải thích rõ |
| Competitive BO1 complete | “Series đã hoàn tất”; winner; **Chuẩn bị Series tiếp theo** hoặc Đóng phòng | Không hiện Next Game 2 |
| Lịch sử | Bộ chọn Series/trận; Games + immutable roster/assignments/results/revisions; trạng thái không có dữ liệu/loading/error | Xem được Series cũ, không chỉ current/last |

Reuse PageHeader/Card/Badge/RadioGroup/Button/confirmation hiện có; navy/gold/font/tokens; một CTA primary mỗi nhóm hành động, không đổi app shell. Bảng trong vùng relative overflow-x-auto; mobile dùng card/stepper, labels đầy đủ, focus và reduced-motion như hiện có. Validation responsive 390/768/1280/1440 là kế hoạch, chưa PASS.

## 6. Impact và thứ tự triển khai sau duyệt

| Lớp | Delta cần thiết |
| --- | --- |
| Domain/DB | room_mode, BO1 constraints, nullable NORMAL semantics, compatibility inventory/backfill và index invariants |
| RPC/security | mode-aware create/start/report/prepare/close, atomic keep/reselect và active-membership policy; giữ owner+role, internal helpers không executable bởi client |
| Queue | FIFO50 giữ nguyên; policy tái sử dụng Selected khác requeue phải được server thực thi |
| Snapshots/history | Reuse immutable Series roster, per-Game assignments; hiển thị all Series/trận, correction không rewind lifecycle |
| Frontend | RoomConfig/types/validation/config mapping/dispatch, wizard, labels/control state và history navigator; không đổi Quick Team/HUY-23 |
| Realtime | Mode-aware Room/Series refresh, room-version consistency, subscription cleanup, stale response và access revocation |
| QA | Contract/state unit tests, disposable local integration DB, race matrix và hosted hai client với quyền test riêng |

Domain → Queue/policy → BO1 → NORMAL → history + auth/realtime + wizard → QA. Thiết kế thực thi cần review trước migration, deploy hoặc mutation test.

## 7. Linear planning

Đã đọc toàn bộ danh sách team (29 issues trước tạo, không còn trang sau), description/relations các issue liên quan và comments HUY-19/20/21/24. Chưa có issue Room Modes/continuous matches riêng. Không đổi status, assignee hoặc criteria lịch sử của các issue cũ; thêm relations từ kế hoạch mới.

| Issue | Scope | Blocked by (issue mới) |
| --- | --- | --- |
| [HUY-30](https://linear.app/customaov/issue/HUY-30) | Parent: discovery + quyết định PO | PO approval |
| [HUY-31](https://linear.app/customaov/issue/HUY-31) | Domain/schema/backward compatibility | PO approval |
| [HUY-32](https://linear.app/customaov/issue/HUY-32) | Queue/roster/Kick/Leave/Swap/Replace policy | HUY-31 |
| [HUY-33](https://linear.app/customaov/issue/HUY-33) | Competitive BO1 + BO3/5/7 regression | HUY-31/32 |
| [HUY-34](https://linear.app/customaov/issue/HUY-34) | NORMAL continuous matches | HUY-31/32/33 |
| [HUY-35](https://linear.app/customaov/issue/HUY-35) | Per-match history/corrections | HUY-31/33/34 |
| [HUY-36](https://linear.app/customaov/issue/HUY-36) | Realtime/authorization/concurrency | HUY-31/32/33/34 |
| [HUY-37](https://linear.app/customaov/issue/HUY-37) | Wizard/mode UI | HUY-31/32/33/34 |
| [HUY-38](https://linear.app/customaov/issue/HUY-38) | Delta QA/acceptance | HUY-35/36/37 |

Tất cả mới ở **Backlog**, chưa In Progress/Done. Mỗi issue có context, scope/out-of-scope, behavior/technical impact, acceptance/tests/dependencies/open decisions. HUY-19/20/22/24/26 là contract baseline được liên kết, không tạo lại công việc đã hoàn tất. HUY-21 vẫn là gate hosted baseline; HUY-38 chỉ bổ sung delta NORMAL/BO1. HUY-18 giữ verification gap; HUY-23 chỉ được link, không sửa nội dung/implementation/status.

## 8. Quyết định cần PO duyệt

1. **Model:** NORMAL mỗi trận một internal BO1 Series, Room không có BO tổng; COMPETITIVE BO1/3/5/7. Đề xuất chấp nhận để reuse contracts.
2. **Roster:** giữ locked suốt competitive Series. Thay người giữa Games là thay đổi lớn, không thuộc default đề xuất.
3. **Membership:** đề xuất chặn Host Kick người thuộc Series đang active; self-leave thu hồi membership/read access nhưng snapshot không thay. PO phải duyệt vì khác ý nghĩa “active membership fixed” trong criteria cũ. Waiting không thuộc roster vẫn quản lý bình thường.
4. **NORMAL rotation:** default FIFO; giữ đội là opt-in có confirmation và server validation. Cần chốt priority so với Waiting và giới hạn 50, không silent auto-requeue.
5. **Defaults/legacy:** giữ competitive BO5 cho compatibility; default mode mới và legacy-null mapping cần PO quyết định, không tự backfill.
6. **History correction:** không reopen Series cũ sau PREPARE tiếp theo; phạm vi sửa metadata/winner theo audit cần chốt. Không auto sync publisher Match ID.
7. **Evidence access:** cần đúng Vercel project/scope và Supabase read-only MCP; QA session qua cơ chế an toàn trước browser wizard/console audit tiếp. Mutation acceptance chỉ ở môi trường/account được cấp quyền riêng.

## 9. Safety và trạng thái cuối

- Không thay application source, Backend, HUY-23 hay Quick Team; không SQL/migrations/RPC mutation/Auth settings/Production writes.
- Không đổi environment/deployment config, không deploy, merge, commit hoặc push; không xóa nhánh.
- Giữ nguyên `todo.md` untracked. Chỉ thêm tài liệu discovery này và tạo 9 planning issues Backlog.
- Full hosted baseline, live RPC/schema parity, BO functional acceptance và concurrency: **CHƯA XÁC MINH**.
- Dừng sau discovery/preview/planning; chờ PO duyệt trước implementation theo yêu cầu rõ trong `todo.md`.
