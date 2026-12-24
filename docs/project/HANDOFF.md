# HANDOFF

Cập nhật: 24/12/2026 · Claude (Opus 5.6)

## Đang ở đâu

- Màn Super Admin (S1–S6, Giai đoạn 3E) code và kiểm tra xong ở local, **đã apply Supabase (24/12, postflight 221/221), đã mở PR vào `dev`: FE `customaov-platform` #42, BE `customAOV` #28**. Chưa merge, chờ Owner.
  - FE: worktree `C:/Users/DELL/orca/workspaces/base-workspace/super-admin`, nhánh `feat/super-admin`.
  - BE: worktree `C:/Users/DELL/orca/workspaces/ProjectCustom/super-admin-rpc`, nhánh `feat/super-admin-rpc`. `docs/` của repo này bị `.git/info/exclude` bỏ qua: commit contract bằng `git add -f docs/PLATFORM_ADMIN_CONTRACT.md`.

## Bước kế tiếp

1. Owner bấm thử ở mock: `npx vite --mode mock --port 5175`, đổi "Vai trò kiểm thử" sang Quản trị nền tảng, mở `/platform-admin`.
2. Owner duyệt và merge #28, #42. #42 trùng `src/main.tsx` với PR OBS #41: PR merge sau giữ cả `startAppConfig()` lẫn route `/overlay`. Trước khi apply `_27` của OBS phải thêm dòng guard, xem "Việc phát sinh" trong `TASKS.md`.
3. S7: Owner đã đăng nhập, cài TOTP và sửa được Giao diện; còn thử các màn khác. Tiêu đề trang chủ trong database đang là chữ thử "CHiến nào anh em ơi" (bản 2): khôi phục bản 1 hoặc sửa lại trước khi deploy. Không sửa, không chạy lại `_24`–`_26`.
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
