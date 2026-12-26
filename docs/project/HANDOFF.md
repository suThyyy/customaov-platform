# HANDOFF

Cập nhật: 26/12/2026 · Claude (Opus 5.6)

## Đang ở đâu

- **Cộng đồng, đợt 1A (HUY-156):** nhánh `feat/community-match-night`, xong ở local, chờ Owner duyệt để push và mở PR vào `dev`. Đợt sau: Xếp hạng, Thành viên, Bảng tin, danh sách theo mock v3 (worktree `community-survey`, chưa commit, đừng xóa); xác nhận sẵn sàng, gọi dự bị, đề xuất kèo cần backend.
- **Video nền Murad (HUY-154):** nhánh `feat/murad-video`, xong ở local, chờ Owner duyệt để push và mở PR vào `dev`. Lên web rồi thì chọn trang dùng ở Super Admin, mục Giao diện.
- **Đợt gom 25/12:** Bách khoa và Tier List (HUY-99, PR #50), bộ ảnh thương hiệu và avatar (HUY-110, 112, 117, 118, PR #51), Super Admin gỡ ảnh (HUY-125, PR #54). Đã gộp `dev` mới, lên `main` cùng một lượt.
- **Chờ apply Supabase:** migration `_29` rồi `_30` (backend PR #30, #33), Owner đã duyệt 25/12, chưa chạy vì kết nối Supabase chỉ đọc. Chưa chạy thì web hiện avatar mặc định, chưa tải ảnh lên được. Kịch bản kiểm trước và sau ở `db/verification/release_29_*`, `release_30_*`.
- **Cửa sổ Trình chiếu (HUY-139 đến HUY-144):** đã lên `main` (PR #61, #62), gồm cả `hotfix_room_obs`. Còn: thử OBS Studio, nghe âm thanh, thử với Supabase thật.
- **Đã lên `main` trước đó:** Chia đội nhanh (HUY-133), hiệu năng và phân trang (HUY-134, migration 33 đã apply), video nền 1080p (HUY-132), nền video và header (HUY-97, 98), Quick Pick (HUY-88), Super Admin và OBS v2. Không chạy lại `_24`–`_27`, `_31`–`_33`.
- File gốc video của Owner ở Google Drive, thư mục `CustomAOV - Video Skin/Ready`. Thêm video: mục "Tranh động" trong `base-frontend-web/docs/THIEN_QUANG_IMPLEMENTATION.md`.
- Repo backend bỏ qua `docs/` bằng `.git/info/exclude`: commit contract bằng `git add -f docs/PLATFORM_ADMIN_CONTRACT.md`.
- Lịch sử đấu của Hòa (`feat/match-history-v2`) chưa có PR, đang làm dở; không gộp khi Hòa chưa báo xong.

## Bước kế tiếp

1. Owner bấm thử ở mock: `npx vite --mode mock --port 5175`, đổi "Vai trò kiểm thử" sang Quản trị nền tảng, mở `/platform-admin`.
2. Đưa `dev` lên `main` khi Owner duyệt. Trước khi bật `VITE_BROADCAST_V2`: apply `_28` (công tắc "Phát sóng OBS" cho v2, nhánh `fix/obs-v2-toggle` ở cả hai repo) khi Owner duyệt.
3. S7: Owner đã đăng nhập, cài TOTP và sửa được Giao diện; còn thử các màn khác với Supabase thật. Tiêu đề trang chủ đã sửa về "Lập đội chơi" (bản 3). Không sửa, không chạy lại `_24`–`_27`.
4. Sau đó G4 (`GAME_DATA.md`), rồi V2 → V3 (`EVENT_PROPOSAL_FLOW.md`). A4 chờ Owner duyệt `docs/product/ULTIMATE_SPLIT_ANIMATION.md`.

Component dùng `src/game-data` phải nạp qua `React.lazy`. V2 viết migration mới, không sửa file đã apply.

## Còn dở

- R7, C6 chờ Owner bấm thử.
- Supabase có dữ liệu mẫu (id `5eed0000-`), chi tiết ở `WORKLOG.md`.
- Bốn kịch bản e2e cũ hỏng từ trước và các việc nhỏ khác: "Việc phát sinh" trong `TASKS.md`.
- Owner chưa thử `ngame1137://` trên điện thoại.

## Quyết định còn hiệu lực

- Vai nền tảng giữ ba: Super Admin, Admin, User. Chỉ Admin tạo phòng, cộng đồng, giải; User đề xuất kèo. Super Admin can thiệp được mọi cộng đồng; chỉ cấp trong database.
- Trong cộng đồng sẽ gọi là Trưởng và Phó cộng đồng; Owner bảo chưa đổi chữ ở web.
- Khóa cộng đồng không dừng giải đã tạo. Bảo trì vẫn cho ghi kết quả ván đang đấu.
- Spec là mock `docs/flow-mock/`, chỗ khác thì theo file đặc tả. Chữ theo `COPY-STANDARD.md`. Phòng dùng `splitTeams5v5`, Chia đội nhanh dùng `splitOptimal5v5`.
- Không apply Supabase, không push, không merge `dev`/`main` khi chưa được Owner duyệt. Migration đã apply giữ nguyên byte.

## Lưu ý

- Migration nào tạo bảng mới phải kết thúc bằng `select public.install_platform_write_guards();`.
- Root checkout `D:\CustomAOV\base-workspace` luôn ở `main`. Không dùng `D:\ProjectCustom`, không dùng PostgreSQL 18 cài sẵn; đặt `HUY31_PG_BIN` như mục Stack trong `TASKS.md`.
- Supabase MCP (chỉ đọc) từng cài nhưng 24/12 không còn trong cấu hình: chạy `claude mcp get supabase` trước, thiếu thì cài lại.
- Máy thiếu Chromium của Playwright: `e2e-*` nào gọi `chromium.launch()` trống thì chạy bằng Chrome (`channel: 'chrome'`).
- Cổng 5174 là server của Owner, không tắt. Build kiểm tra bằng `npx vite build --mode mock`.
- Không xóa nhánh chưa push khi chưa hỏi.
