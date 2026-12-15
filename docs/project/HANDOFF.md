# HANDOFF

Cập nhật: 15/12/2026 · Claude (Opus 5.5)

## Đang ở đâu

- 15/12: trang `/gioi-thieu` và mock đại chiêu chia đội (A1–A3, Giai đoạn 3D) trên nhánh `feat/about-page`, worktree `C:/Users/DELL/orca/workspaces/base-workspace/about-page`. Chờ Owner cho push và mở PR. Xong PR thì xóa worktree này.
- Ba luồng Chia đội nhanh, Phòng, Cộng đồng và G1 đã vào `dev` và `main` (PR #25, #26). Worktree `project-tracking` không cần nữa.
- Backend `customAOV`: worktree `C:/Users/DELL/orca/workspaces/ProjectCustom/sql-test-env`, nhánh `feat/community-rpc` (đã vào `dev`). Tách nhánh mới từ `origin/dev`. Test chạy Postgres local.
- 11/12: xong V6 (thẻ trang chủ), V1 (bỏ chuyển quyền chủ) và **G1 (làm sạch và chuẩn hóa dữ liệu game)**; test FE 384/384. Owner cho merge toàn bộ nhánh này vào `dev` rồi `main`.

## Bước kế tiếp

A3 còn soát Playwright 4 khổ. A4 (đưa đại chiêu vào app thật) chờ Owner duyệt spec `docs/product/ULTIMATE_SPLIT_ANIMATION.md`. Sau đó làm **G2 (ảnh)** → G3 → G4 trong Giai đoạn 3C của `TASKS.md`, rồi mới tới V2 → V3 → V4 → V5. Mỗi lần một task. Đọc đặc tả trước khi code:

- `GAME_DATA.md`: dữ liệu game và Bách khoa (G1–G7). D1–D4 đã chốt. Cách dùng file JSON: `GAME_DATA_HDSD.md`.
- `EVENT_PROPOSAL_FLOW.md`: đề xuất kèo (V2–V3).
- `PLATFORM_ADMIN_FLOW.md`: cấp quyền Admin (V4–V5).

G2: `game-data/images.json` đã có sẵn đường dẫn ảnh và link gốc, chỉ việc tải và đổi sang WebP. G3: nạp `src/game-data` qua `React.lazy`, không import tĩnh (App không tách gói).

Trước V2: Owner thử Phòng và Cộng đồng trên web thật. Repo `customAOV` chưa merge `dev` → `main`. **Supabase đã có `_10`–`_13` (11/12): không sửa các file đó nữa, V2 viết migration mới** (khác với mục 6 của `EVENT_PROPOSAL_FLOW.md`).

## Còn dở

- Supabase đã apply `_10`–`_13`, web mode Supabase dùng Cộng đồng thật. R7, C6 chờ Owner bấm thử; chưa ai thử luồng đăng nhập trên Supabase thật.
- Supabase có dữ liệu mẫu (id `5eed0000-`), chi tiết ở đầu `WORKLOG.md`.
- Mức chia đội và trạng thái đã xác nhận cấu hình của Phòng đang lưu ở trình duyệt.
- Chưa có màn sửa rank/đường trong cộng đồng; CRE-13 chưa làm.
- Dữ liệu game thiếu vài mục của bản 29/09/2026 (`Việc phát sinh` trong `TASKS.md`). Trang xem dữ liệu cho Owner: https://claude.ai/artifact/Md5b5Wg9Hi8ZY9WM8idtSq.
- Chưa bàn với Huy Hoàng về nhánh `feat/community_mock_UI`. Owner chưa thử `ngame1137://` trên điện thoại.

## Quyết định còn hiệu lực

- Vai trò (Owner và Huy Hoàng, 11/12): Super Admin quản lý hệ thống; Admin do Super Admin cấp, tạo phòng, cộng đồng, giải đấu; User đăng ký, đăng nhập, tham gia, **đề xuất kèo**. Bỏ chuyển quyền chủ cộng đồng.
- Spec là mock `docs/flow-mock/`; chỗ nào khác các file đặc tả trên thì theo đặc tả. Dùng ảnh và nội dung game, ảnh để trong repo. Chữ theo `COPY-STANDARD.md`. Giữ màu, font hiện có.
- Cộng đồng theo `COMMUNITY_SCOPE.md`. Phòng dùng `splitTeams5v5`, Chia đội nhanh dùng `splitOptimal5v5`. Match ID không bắt buộc.
- Không apply Supabase, không push, không merge `dev`/`main` khi chưa được Owner duyệt. Migration đã apply giữ nguyên byte.

## Lưu ý

- Root checkout `D:\CustomAOV\base-workspace` luôn ở `main`. Không dùng `D:\ProjectCustom`, không dùng PostgreSQL 18 cài sẵn; đặt `HUY31_PG_BIN` như mục Stack trong `TASKS.md`.
- Chạy thử: `npm.cmd run dev:mock`, cổng 5174. Server đang mở ở cổng này là của worktree `quick-team-flow` (code cũ): hỏi Owner rồi mới tắt, hoặc chạy code mới bằng `npx vite --mode mock --port 5175`. Ô "Vai trò kiểm thử" đổi vai nền tảng; ô "Xem với tư cách" ở trang Cộng đồng đổi vai cộng đồng.
- `npm.cmd run build` không đặt `VITE_DATA_SOURCE` chỉ ra trang báo thiếu cấu hình; kiểm tra bundle thật bằng `npx vite build --mode mock`.
- Không xóa các nhánh chưa push khác khi chưa hỏi.
