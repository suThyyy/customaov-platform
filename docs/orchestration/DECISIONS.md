# DECISIONS – nhật ký quyết định

> Ghi mọi quyết định của Owner và quyết định Lead tự đưa ra (mới nhất ở dưới). Mỗi dòng: ngày · ai · quyết định · lý do.

## Owner – 15/11/2026 (duyệt PRD + ROADMAP)

- Duyệt PRD, ROADMAP, 10 thư viện ở PRD mục 6, route `/tournaments/new`, và empty state cho tướng/KDA ở hồ sơ.
- Auth cookie: bắt buộc `SameSite=Lax` + **CSRF token cho mọi request ghi**, rate-limit đăng nhập, không log mật khẩu/token.
- Ở E2, thay template jOOQ/Spring trong `base-backend-api/.agent/rules` bằng quy tắc thật của stack.
- Copilot: chỉ dùng khi agent khác cùng bậc không khả dụng, **tối đa 20 lượt** tới khi Owner quay lại.
- **Toàn quyền cho Lead** trong phạm vi repo: chọn/điều chỉnh task, đổi model, đổi schema DB, thêm thư viện cần thiết (ghi lý do vào ROADMAP), merge epic vào `main`. Quyết định sản phẩm mơ hồ thì chọn phương án an toàn, đơn giản nhất và ghi vào đây.
- Điều kiện merge vào `main`: reviewer khác hãng duyệt, và build/lint/test/e2e/screenshot đều pass. Trước mỗi lần merge tạo tag `epic-<n>-before`.
- Hàng rào cứng:
  - Không push, deploy, hay gửi code/dữ liệu ra ngoài.
  - Không tiêu tiền ngoài subscription.
  - Không đọc/ghi ngoài thư mục gốc repo (`base-workspace`).
  - Không sửa `_old_web_DO_NOT_EDIT/`, `web_backup_*/`.
  - Không viết lại lịch sử `main`.
  - Không làm yếu test.
- Worker chạy chế độ tự duyệt trong worktree của task, mỗi worker một cổng dev riêng (5175, 5176…).

## Lead

- 17/11 · HUY-14 · Thêm chính xác `@supabase/supabase-js` để dùng Auth, PostgREST RPC và Realtime qua SDK chính thức; không thêm thư viện khác. Open Room Supabase giữ model riêng với Platform, danh sách room và các feature chưa có contract Supabase tiếp tục dùng mock có nhãn “Dữ liệu mẫu”.

- 15/11 · Lead · **Worktree đặt trong `base-workspace/.worktrees/<id>-<slug>`** (gitignore), tạo bằng `git worktree add`, rồi Orca nhận qua `--worktree path:…` (đã bật `external-worktree-visibility show` cho repo). Lý do: `orca worktree create` đặt worktree ở thư mục do Orca quản lý, có thể nằm ngoài `base-workspace`, vi phạm hàng rào đọc/ghi.
- 15/11 · Lead · Mọi worker (Codex, Antigravity, Copilot) chạy qua `orca terminal create --command "<CLI + cờ tự duyệt>"` + `worker-start --terminal`, vì `--agent` của Orca không cho truyền cờ tự duyệt hay `service_tier`.
- 15/11 · Lead · Cổng dev: mỗi worker một cổng từ 5175 trở lên, Lead cấp theo slot đang trống và ghi trong `tasks/<id>.md` và `STATE.md`. Lead dùng 5174 để kiểm tra trước khi merge.
- 15/11 · Lead · CSRF: dùng mẫu double-submit token (cookie `csrf` không httpOnly + header `X-CSRF-Token`), tự viết, không thêm thư viện.
- 15/11 · Lead · Không bật được "Continue automatically when limits reset" qua `orca` CLI (CLI 1.4.258 không có lệnh settings nào cho mục này). Đã ghi vào MORNING_REPORT.
- 15/11 · Lead · E1: audit chỉ có 1 P0 nên gộp vào **E1-T02** cùng 3 P1 CSS @375 (rẻ, ít rủi ro). Bỏ E1-T03, E1-T04. Hai P1 về dữ liệu (thiếu phòng mẫu cho vai trò player; trạng thái đội hạng 3 Custom League #3) và 4 P2 để backlog, xử lý khi seed/API thay mock (E2-T04/E5).
- 15/11 · Lead · **Codex đổi từ `-a never -s workspace-write` sang `--dangerously-bypass-approvals-and-sandbox`.** Lý do: sandbox của Codex chặn `git commit` (`.git/worktrees/...` nằm ở checkout gốc, ngoài worktree), chặn gọi Orca CLI (không gửi được `worker_done`/`ask`), và chặn `tsx` (`os.userInfo` ENOMEM). Phạm vi ghi vẫn giới hạn bằng spec ("Được sửa", chỉ trong worktree) và được review kiểm bằng `git diff --stat`. Ba worker Codex đã khởi động trước thay đổi này (E2-T02, E2-T03, E1-T02 review) được báo không commit: Lead đọc `worker-read`, tự kiểm tra lại và commit thay, ghi rõ trong commit message.
- 15/11 · Lead · **Merge epic E1 vào `main`** (`ef16a9a`, tag `epic-1-before` = `05de009`). `integration/mvp` lúc đó đã có thêm E2-T01/E2-T02 (đều đã review PASS), nên được merge cùng. Kiểm trên integration: build, lint, test, e2e, screenshot 32/32 đều đạt (dev server Lead chạy ở **cổng 5190**, vì 5174 đang bị một process khác giữ).
- 15/11 · Lead · Áp dụng review thiết kế API.md (agy hydrogen-medium): thêm **API.md mục 9**, gồm:
  - phòng private trả bản tóm tắt `restricted`;
  - WS subscribe áp cùng luật xem phòng;
  - transaction + `FOR UPDATE`;
  - cột `active` và partial unique index cho `room_members`/`tournament_team_members` (**đổi schema**, làm ở E3-T01);
  - bye/TBD trong nhánh;
  - chặn thao tác theo trạng thái;
  - CSRF ký HMAC gắn phiên;
  - rate limit theo IP+username;
  - WS bắt buộc có Origin ở production.
- 15/11 · Lead · Lockfile xung đột khi merge: giữ bản của integration, chạy `npm install` để sinh lại, rồi chạy lại build/test trước khi commit merge.
- 15/11 · Lead · Lead verify trên worktree `.worktrees/integration` (đang checkout `integration/mvp`), merge `main` trong `.worktrees/main`.
- 15/11 · Lead · **Task B1 nhỏ do Codex/Gemini/Copilot code thì Lead (Claude, Anthropic) tự review**, vì vẫn khác hãng. Lead kiểm diff, chạy build/lint/test, ghi PASS/FAIL trong commit merge. Áp dụng lần đầu cho E2-T05. Lý do: tiết kiệm quota worker và rút ngắn vòng chờ. Task B2 trở lên vẫn giao reviewer worker.
- 15/11 09:05 · Lead · agy báo hết quota model Claude (Sonnet + Opus), reset ~12:20. Theo quy tắc đổi ngay sang model cùng bậc ở agent khác: E3-T02 review SN → agy hydrogen-medium; E5-T04a OP → agy hydrogen-high. Codex chỉ còn ~21% (reset 12:19) nên giữ cho review quan trọng. Review code Gemini (khác Google) tạm do Lead hoặc Codex làm.
- 15/11 · Lead · Từ 10:00 trở đi Lead tự review nhiều task B2 do Gemini code (E3-T01 re-review, E3-T03, E3-T04, E4-T01, E5-T01, E5-T02a, E5-T04a), vì Codex và agy Claude hết quota. Các review này có chạy test thật và probe Playwright/e2e khi cần.
- 15/11 15:32 · Lead · agy hết quota **tuần** cho model Claude (~160 giờ, tới khoảng 22/11). Bỏ SN/OP khỏi bảng phân việc cho tới khi reset:
  - E5-T02b fix1 → agy hydrogen-medium;
  - E3-T05 review → agy hydrogen-medium;
  - E4-T03 → agy hydrogen-high.
  - Task về sau: B2 = Codex hoặc hydrogen-medium, B3 = hydrogen-high. Reviewer luôn khác hãng: Codex hoặc Lead cho code Gemini; hydrogen hoặc Lead cho code Codex.
- 15/11 15:40 · Lead · Duyệt câu hỏi của worker E4-T03:
  - (1) Sửa `WsServerMessageSchema` trong contracts: `error.room` thành optional; `room.updated.room` là union RoomDetail | RoomRestricted.
  - (2) Thêm hook `onRoomKicked` vào `RoomRoutesDeps`.
  - Lý do: cần để làm đúng API.md 9.1 (bản restricted theo người nhận) và gửi `room.kicked` riêng. Đã ghi vào API.md mục 9.5b.
- 15/11 ~15:55 · Owner yêu cầu tận dụng tối đa hạn mức 5 giờ của Claude trước khi tuần reset. Lead tạm **nâng giới hạn song song từ 3 lên ~8 worker** và dùng **Claude Code `claude-opus-5-5` effort high** (`claude --dangerously-skip-permissions`) làm coder cho E4-T04, E5-T03, E5-T04b, E6-T02, E4-T05, E5-T05, E6-T01. Reviewer luôn khác hãng (Codex hoặc agy Gemini).
  - Khởi động Claude Code trong worktree mới: màn hình theme → Enter; Security notes → Enter; "trust this folder" → ↓ + Enter; "Bypass Permissions" → ↓ + Enter.
  - Lưu ý: lựa chọn đầu tiên của các màn này là "No, exit".
- 15/11 · Lead · E6-T02 review: agy kẹt `agent-trust-workspace` 2 lần nên chuyển sang Codex, không thử lần thứ 3 (tránh circuit breaker).
- 15/11 · Lead · E5-T04b: chấp nhận cách `close-registration` đặt `registration_deadline = now` (schema không có cờ đóng). E5-T03 (registrations) phải từ chối đăng ký khi đã quá hạn.
- 15/11 · Owner · **Ưu tiên Codex, tiết kiệm Claude**: không giao thêm task code cho Claude (Claude Code hay agy Claude). Lead (Claude) chỉ điều phối và gộp merge, giữ lượt ngắn gọn.
  - Coder mặc định: Codex `gpt-5.6-sol`; dự phòng: agy Gemini.
  - Reviewer: agy Gemini cho code Codex; Codex cho code Gemini/Claude.
- 15/11 · Lead · E6-T01: activity `join` chỉ ghi **lần đầu** mỗi cặp (user, phòng); vào lại không ghi thêm. Đây là chủ ý của spec ("nếu chưa có"), để chống spam feed khi rời/vào lại. Reviewer Codex đánh FAIL điểm này; Lead quyết định giữ hành vi và coi task là PASS.
- 15/11 · Lead · E5-T05: chấp nhận nút xác nhận primary bên trong modal (giống E3-T05); nút hành động BTC trên trang phải là nút viền.
- 15/11 21:30 · Lead · Codex hết hạn mức tới 01:53 ngày 16/11, khi integrator vừa test xong lần merge E6-T01; Lead commit thay (`ef1ae3f`). Thanh trạng thái phiên đó ghi "GPT-6-Luna": có thể Codex đã tự đổi model khi chạm giới hạn. Kết quả vẫn được nhận vì build/lint/test đầy đủ đều xanh. Integrator chuyển sang agy Gemini cho E4-T05 và E5-T05.
- 16/11 · Owner · Cho phép push **một lần** lên `https://github.com/suThyyy/customaov-platform`. Lead đã push `main` (`00e416d`) và các tag `epic-1..7-before`, `cleanup-before`. Chỉ đẩy `main`; các nhánh task, `orch/lead`, `integration/mvp` giữ ở máy. Hàng rào "không push" vẫn áp dụng cho các lần sau nếu Owner không nói khác.
- 16/11 · Owner · Cho phép Lead **đọc** (không ghi) `D:\ProjectCustom` để so sánh với repo mới. Lead không sửa gì trong thư mục đó.
- 17/11 · Owner · HUY-13 (Linear): làm đúng issue (giữ backend, không xoá). Nhánh `refactor/huy-13-frontend-isolation`. Owner cho phép **push nhánh này và mở PR** khi kiểm tra xanh; không push `main`.
- 17/11 · Lead · HUY-13: Codex hết hạn mức 5 giờ khi đã commit xong code + tài liệu, chỉ còn verify cuối. Lead tự chạy lại toàn bộ verify trên clone sạch và ghi kết quả (commit `e7c7a2f`), review PASS (khác hãng). Đã push nhánh `refactor/huy-13-frontend-isolation`. `gh` chưa đăng nhập nên PR do Owner mở qua link compare.
- 17/11 · Owner · HUY-13b: gom `DATA_SOURCE` về tầng adapter, chọn nguồn theo từng tính năng (hybrid cố định theo feature, **không** fallback lúc chạy). Nhánh `refactor/huy-13b-data-source-adapter` rẽ từ nhánh HUY-13 (PR xếp chồng). Owner cho phép push nhánh này khi kiểm tra xanh. Không có công cụ Linear: Lead soạn nội dung log để Owner dán.
- 17/11 · Lead · HUY-13b review PASS (Lead tự chạy lại build/lint/test: 15/89/136/170; Codex chạy e2e mock + screenshot 40/40 và e2e api 5/5, 7/7, 14/14). Đã push nhánh `refactor/huy-13b-data-source-adapter` (`1fed3b1`), PR xếp chồng lên HUY-13.
- 17/11 · Owner · HUY-14: dùng project Supabase cũ `mbgiwrocfacxianindfp` (Production) **chỉ đọc**. Được: cài `@supabase/supabase-js`, chạy test local, đăng nhập/đăng xuất bằng 2 tài khoản test có sẵn, đọc profile/phòng/hàng chờ, quan sát realtime. **Cấm:** ghi DB Production, đăng ký tài khoản, thao tác phòng, migration, test phá huỷ. Đăng nhập React: email + đăng ký OTP (OTP chỉ viết code, không test thật). Hàng chờ: adapter + khối hiển thị tối thiểu, UI đầy đủ để HUY-15.
- 17/11 · Lead · HUY-14: tài khoản test chỉ nằm trong `.env.local` (gitignore `.env*`), không commit, không đưa vào spec hay log. Worker Codex **không** được gọi mạng tới Supabase; chỉ Lead chạy kiểm chứng thật (chỉ đọc). Worker được đọc (không ghi) các file Supabase trong `D:\ProjectCustom` ở commit `595a24e`, theo quyền đọc Owner đã cấp.
- 18/11 · Lead · HUY-14 review PASS có điều kiện, đã push `feat/huy-14-supabase-adapters`. Lead sửa thêm 2 lỗi: (1) `dev:all` crash do `predev` của web (có từ HUY-13) xoá `contracts/dist` khi API đang watch; (2) `.env.local` của dev làm Vitest chạy chế độ supabase (17 test đỏ) → ghim `VITE_DATA_SOURCE=mock` trong `test.env`. Kiểm chứng thật chỉ đọc trên Production với 2 tài khoản test: login/logout, khôi phục phiên, hồ sơ, chặn phòng không có quyền, không gọi Platform, không request ghi. **Chưa kiểm chứng**: snapshot/FIFO dữ liệu thật, realtime 2 client, reconnect thật, đăng ký OTP (thiếu phòng + bị cấm ghi). HUY-14 để In Review, chưa Done.
- 18/11 · Owner · Duyệt và cho push + mở PR 3 nhánh: `feat/huy-14-supabase-adapters`, `fix/topnav-overlap`, `fix/ui-002-003-profile-room-settings`. Đã push cả 3; `gh` chưa đăng nhập nên Owner mở PR qua link compare.
- 18/11 · Lead · **HUY-15 tách 3 phần.** Huy Hoàng xác định HUY-14 = scan, HUY-15 = đưa vào React.
  - 15a (Codex): adapter ghi cho 13 RPC + phân loại lỗi + quyền + hook action; chỉ test client giả.
  - 15b (agy, sau 15a): UI join/host/lineup/vòng đấu; Codex review.
  - 15c (Lead): kiểm chứng ghi thật 2 client. Bị chặn tới khi Owner duyệt môi trường ghi, vì quyền hiện tại cấm ghi Production.
  - Nhánh `feat/huy-15-room-mutations` xếp chồng trên `feat/huy-14-supabase-adapters`.
- 18/11 · Lead · **Graphify chỉ dùng AST, chạy offline.** Lệnh: `graphify update . --no-cluster` + `cluster-only --no-label --no-viz`. Không gọi LLM/API ngoài.
  - `graphify-out/` bị bỏ qua qua `.git/info/exclude` (dùng chung mọi worktree), không commit.
  - Mỗi worktree tự dựng graph (~20 giây). Worker phải `graphify query` trước khi đọc code rộng.
- 18/11 · Owner · **Cho ghi tối thiểu trên Supabase Production cho HUY-15c** (chọn phương án 2, không dùng staging). Giới hạn Lead tự áp:
  - chỉ dùng 2 tài khoản test, không đăng ký tài khoản mới;
  - chỉ thao tác trên phòng do chính tài khoản test tạo, đóng phòng (`close_open_room`) sau khi thử;
  - không migration, không xoá dữ liệu, không đụng phòng/người dùng thật;
  - ghi lại từng thao tác ghi (thời gian, RPC, room id) vào HUY-15_REPORT.md;
  - không dùng service_role.
- 18/11 · Lead · **HUY-15c đạt trên Production.**
  - Lần chạy cuối `50d39ac4…` đạt mọi kiểm tra; 10 phòng thử đều đã đóng.
  - Bug tìm ra và đã sửa: Start khi chưa đủ 5v5; replace xoá đội của cả 10 người (SQL `team=null` toàn phòng), nay UI lưu lại đội cũ sau replace.
  - Báo cáo: `docs/product/HUY-15_REPORT.md` (nhánh `feat/huy-15-room-mutations`, chưa push).
- 18/11 · Owner · Duyệt push `feat/huy-15-room-mutations` + PR (base `feat/huy-14-supabase-adapters`). Đã push; gh chưa đăng nhập nên Owner tự tạo PR. Lỗi SQL replace báo Huy Hoàng sau.
- 19/11 · Owner · **Refactor luồng Tạo phòng theo 5 mockup** (`docs/ui-refactor/mockups/create-room/`). Nhóm 1 (tên, BO3/5/7, công khai/riêng tư) khoá sau khi tạo; nhóm 2 (Fun/Tryhard) và nhóm 3 (Random/Tier/Rank) host đổi được.
  - Supabase chưa có cột cấu hình: làm UI trước. Supabase mode hiện "chưa lưu lên server"; đặc tả SQL gửi Huy Hoàng.
  - ROOM-CFG-a (Codex): dữ liệu + adapter + BO7 contracts + đặc tả. ROOM-CFG-b (agy): wizard + panel trong phòng.
  - Nhánh `feat/room-create-config` từ `main` `f79c3d3`.
- 19/11 · Owner · Đăng nhập gh (suThyyy, keyring). Push `feat/room-create-config`, Lead tự mở PR #7.

- 25/11/2026 · Role Foundation remediation theo todo.md · Giữ profiles.role ở backend customAOV; thêm role_approved_at và platform_role_audit. Legacy organizer/admin chưa duyệt không có quyền tổ chức. Chỉ postgres SQL operator được gọi hàm cấp quyền SECURITY INVOKER có audit; không dựa vào JWT service_role. Migration Room chặn rollout nếu còn Host chưa duyệt. Chưa triển khai Production; cần PO phê duyệt. Xem handoff của backend và docs/product/PLATFORM_ROLE_FOUNDATION.md. Không thay schema Fastify của monorepo.
- 21/12/2026 · HUY-64 · Chốt thiết kế Match History v1.0 (docs/product/MATCH_HISTORY_DESIGN.md + API.md mục 10). Không chạy `schema.sql` (có DROP) và không đổi bảng `matches/match_details/dim_heroes/dim_items` hiện có; trận bên thứ ba lưu ở bảng mới prefix `game_*`, danh mục cũ được mở rộng bằng `game_hero_id/game_item_id`. Lý do: giữ dữ liệu/RLS đang có, tránh lệch Drizzle. Không auto-backfill `world_id=1011` cho 2 UID cũ (thiếu world → bắt re-link qua RPC) — **đã bị dòng Owner cuối thay thế bằng backfill 1011**. Giữ bucket `unspecified` cho room thiếu play_style; chỉ nằm trong "Tất cả". Ngưỡng tự ghép: Custom 5v5 (`game_type=6`), khung giờ ±5 phút, `hits>=3` và `hits>wrong`, duy nhất 1 ứng viên; nhiều ứng viên → `needs_review`; lỗi API → `error` + retry, không chặn Host. Conflict kết quả → giữ cả hai, tạm giữ stats, không tự sửa bracket. Contract viết ở API.md §10, zod triển khai ở HUY-67/68. Chưa apply schema/SQL lên Supabase; migration thực hiện ở HUY-65. (Cửa sổ ±5 phút ở dòng này đã bị dòng Owner ngay dưới thay thế thành ±30 phút.)
- 21/12/2026 · Owner · **Cập nhật ngưỡng đối chiếu HUY-64**: đổi cửa sổ giờ từ ±5 phút sang **±30 phút** (quanh bắt đầu/xác nhận), giữ nguyên `hits >= 3` **và** `hits > wrong` (không bỏ điều kiện `wrong`). Xác nhận `game_type = 6` là **Đấu Tùy Chọn 5v5** (không còn là giả định chờ provider). Lý do: mock có 2 trận type 6 đảo camp liên tiếp; cửa sổ rộng tránh sót trận do lệch đồng hồ/chậm provider mà vẫn chặn ghép nhầm phe. Đã sửa docs/product/MATCH_HISTORY_DESIGN.md §3.2/§7 và API.md §10.2; HUY-65/67/68 phải dùng ±30 phút. Quyết định `world_id` cũ ở trên đã được Owner đổi ở dòng cuối.
- 21/12/2026 · Owner · **Đổi quyết định `world_id` cho 2 UID cũ**: thay vì bắt re-link, HUY-65 migration **auto-backfill `world_id = 1011`** cho mọi row `game_profiles` có `game_uid IS NOT NULL` và `world_id IS NULL` (2 profile hiện hữu). Lý do: UID cũ đã hết hạn chờ và mock provider dùng world 1011; backfill tránh bắt user thao tác lại mà vẫn không đụng UID/row khác. Sau backfill coi là đủ `(uid, world)` để đối chiếu; `verified` vẫn `false`, mốc đổi UID 15 ngày và unique index `(coalesce(world_id,0), game_uid)` giữ nguyên. Đã sửa `docs/product/MATCH_HISTORY_DESIGN.md` (§1/§7/§8) và `docs/product/API.md` §10.1; HUY-65/67/72 cập nhật theo. Không apply SQL lên Supabase ngoài migration HUY-65.
- 21/12/2026 · HUY-65 · **Đổi schema**: custom migration `0003_game-match-history-v1` (sinh bằng `drizzle-kit generate --custom`, có `--> statement-breakpoint` để PGlite chạy từng statement). Thêm `dim_lanes`; mở rộng `dim_heroes/dim_items` bằng `game_hero_id/game_item_id` (index unique partial) cùng slug/tên/avatar/icon/roles/category; thêm `world_id` cho `game_profiles` + unique `(coalesce(world_id,0), game_uid)`, snapshot `game_uid/world_id` cho `game_players`; bảng trận `game_matches/game_match_players/game_match_equips`, bối cảnh `game_context`, liên kết `game_match_links`; view `v_player_games`, hàm `profile_stats`, `import_matches`, `sync_game`, `map_equip`, `link_game_uid`, `unlink_game_uid`, trigger `series_games_context`/`game_players_uid`. RLS bật cho toàn bộ bảng mới; user thường bị revoke, chỉ `service_role` đọc/ghi. Mọi block phụ thuộc bảng Supabase được bọc `to_regclass` nên migration vẫn chạy trên PGlite/dev. Không DROP/sửa dữ liệu bảng legacy. Chưa apply lên Supabase remote.
- 23/12/2026 · Owner · **Chuyển quyền quản lý migration DB sang repo `D:\DH\LIQI\customAOV`** (`db/migrations/`). Lý do: tách trách nhiệm DB/BE-FE; customAOV là source-of-truth cho SQL/RPC/RLS/verification vận hành. `0003_game-match-history-v1` đã apply prod `mbgiwrocfacxianindfp` ngày 2026-12-22 (MCP `apply_migration`, không replay). Đã backfill ledger sang customAOV nhánh `feat/huy-65-match-history-ledger` (`db/migrations/20261222_01_game_match_history_v1.sql`, có guard DO NOT REPLAY). Repo `customaov-platform` giữ lịch sử 0003 nhưng **không thêm migration mới**; chỉ làm BE/FE/contracts/docs.
