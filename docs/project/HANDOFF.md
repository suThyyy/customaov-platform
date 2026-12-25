# HANDOFF

Cập nhật: 25/12/2026 · Claude (Opus 5.6)

## Đang ở đâu

- **Cửa sổ Trình chiếu (HUY-139 đến HUY-144):** làm lại theo mock đã duyệt, nhánh `suThyyy/stage-thien-quang` (đã gồm `hotfix_room_obs` của Hoàng), xong ở local, chờ Owner duyệt push và mở PR vào `dev`. Còn: thử OBS Studio, nghe âm thanh, thử với Supabase thật.
- **Chia đội nhanh (HUY-133):** sửa 5 lỗi, nhánh `fix/quick-team-recovery`, đã mở PR vào `dev`, chờ merge.
- **Hiệu năng và phân trang (HUY-134):** PR `customaov-platform` #59 và `customAOV` #35 đã vào `dev`; migration 33 chờ Owner duyệt apply. Web chạy được cả khi chưa apply 33. Số đo ở `WORKLOG.md`.
- **Video nền 1080p (HUY-132):** nhánh `feat/video-backgrounds-1080p`, xong ở local, chờ Owner duyệt để push và mở PR vào `dev`. File gốc của Owner ở Google Drive, thư mục `CustomAOV - Video Skin/Ready`. Thêm video mới: làm theo mục "Tranh động" trong `base-frontend-web/docs/THIEN_QUANG_IMPLEMENTATION.md`.
- **Nền video và header (HUY-97, HUY-98):** đã lên `main` (PR #48, #49). Super Admin chọn được nền cho 10 trang; thêm trang khác cần migration mới.
- **Quick Pick (HUY-88):** vào `dev` qua PR `customaov-platform` #44 (24/12, Owner duyệt), chưa lên `main`. Còn: Huy Hoàng thử OBS Studio cùng HUY-85 và thử với Supabase thật. Trước khi lên `main`: kiểm `broadcast_v2_drafts` vẫn trống. Chi tiết: `QUICK_PICK_TASKS.md`.
- Màn Super Admin (S1–S6, Giai đoạn 3E) code và kiểm tra xong ở local, **đã apply Supabase (24/12, postflight 221/221), đã merge vào `dev` (FE `customaov-platform` #42, BE `customAOV` #28), cùng OBS v2 (#41, #27)**. Chưa đưa lên `main`.
  - FE: worktree `C:/Users/DELL/orca/workspaces/base-workspace/super-admin`, nhánh `feat/super-admin`.
  - BE: worktree `C:/Users/DELL/orca/workspaces/ProjectCustom/super-admin-rpc`, nhánh `feat/super-admin-rpc`. `docs/` của repo này bị `.git/info/exclude` bỏ qua: commit contract bằng `git add -f docs/PLATFORM_ADMIN_CONTRACT.md`.

## Bước kế tiếp

1. Owner bấm thử ở mock: `npx vite --mode mock --port 5175`, đổi "Vai trò kiểm thử" sang Quản trị nền tảng, mở `/platform-admin`.
2. Đưa `dev` lên `main` khi Owner duyệt. Trước khi bật `VITE_BROADCAST_V2`: apply `_28` (công tắc "Phát sóng OBS" cho v2, nhánh `fix/obs-v2-toggle` ở cả hai repo) khi Owner duyệt.
3. S7: Owner đã đăng nhập, cài TOTP và sửa được Giao diện; còn thử các màn khác với Supabase thật. Tiêu đề trang chủ đã sửa về "Lập đội chơi" (bản 3). Không sửa, không chạy lại `_24`–`_27`.
4. Sau đó G2 → G3 → G4 (`GAME_DATA.md`), rồi V2 → V3 (`EVENT_PROPOSAL_FLOW.md`). A4 chờ Owner duyệt `docs/product/ULTIMATE_SPLIT_ANIMATION.md`.

G2: `game-data/images.json` đã có link ảnh gốc. G3: nạp `src/game-data` qua `React.lazy`. V2 viết migration mới, không sửa file đã apply.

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
