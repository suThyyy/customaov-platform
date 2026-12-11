# HANDOFF

Cập nhật: 11/12/2026 · Claude (Opus 5.5)

## Đang ở đâu

- **Làm tiếp ở worktree này:** `C:/Users/DELL/orca/workspaces/base-workspace/project-tracking`, nhánh `chore/project-tracking`, đã gộp đủ ba luồng và tài liệu (11/12). `feat/community-flow` (worktree `quick-team-flow`) dừng ở đây, không code tiếp.
- Ba luồng Chia đội nhanh, Phòng, Cộng đồng đã ghép vào web ở mode `mock`. Các nhánh cũ đã nằm trong nhánh này.
- Backend `customAOV`: worktree `C:/Users/DELL/orca/workspaces/ProjectCustom/sql-test-env`, nhánh `feat/community-rpc` (đã vào `dev`). Tách nhánh mới từ `origin/dev`. Test chạy Postgres local.
- 11/12: xong V6 (thẻ trang chủ) và V1 (bỏ chuyển quyền chủ); test FE 372/372.
- 11/12: sửa layout, phòng mẫu dùng giao diện mới, chỉ Admin tạo phòng và cộng đồng.

## Bước kế tiếp

Làm **Giai đoạn 3B trong `TASKS.md`**, V6 và V1 đã xong, làm tiếp **V2** → V3 → V4 → V5. Mỗi lần một task. Đọc đặc tả trước khi code:

- `EVENT_PROPOSAL_FLOW.md`: đề xuất kèo (V2–V3).
- `PLATFORM_ADMIN_FLOW.md`: cấp quyền Admin (V4–V5).
- `GAME_DATA.md`: dữ liệu game và Bách khoa (G1–G7, Giai đoạn 3C). **Hỏi Owner D1–D4 trước**; đề xuất làm G1 → G4 trước V2.

Trước V2: Owner thử Phòng và Cộng đồng trên Preview của `dev`, ổn thì merge `dev` → `main` ở cả hai repo. **Supabase đã có `_10`–`_13` (11/12): không sửa các file đó nữa, V2 viết migration mới** (khác với mục 6 của `EVENT_PROPOSAL_FLOW.md`).

## Còn dở

- Supabase đã apply `_10`–`_13`, web mode Supabase dùng Cộng đồng thật. R7, C6 chờ Owner bấm thử; chưa ai thử luồng đăng nhập trên Supabase thật.
- Supabase có dữ liệu mẫu (id `5eed0000-`), chi tiết ở đầu `WORKLOG.md`.
- Mức chia đội và trạng thái đã xác nhận cấu hình của Phòng đang lưu ở trình duyệt.
- Chưa có màn sửa rank/đường trong cộng đồng; CRE-13 chưa làm.
- Chưa bàn với Huy Hoàng về nhánh `feat/community_mock_UI`. Owner chưa thử `ngame1137://` trên điện thoại.

## Quyết định còn hiệu lực

- Vai trò (Owner và Huy Hoàng, 11/12): Super Admin quản lý hệ thống; Admin do Super Admin cấp, tạo phòng, cộng đồng, giải đấu; User đăng ký, đăng nhập, tham gia, **đề xuất kèo**. Bỏ chuyển quyền chủ cộng đồng.
- Spec là mock `docs/flow-mock/`; chỗ nào khác hai file đặc tả trên thì theo đặc tả. Chữ theo `COPY-STANDARD.md`. Giữ màu, font hiện có.
- Cộng đồng theo `COMMUNITY_SCOPE.md`. Phòng dùng `splitTeams5v5`, Chia đội nhanh dùng `splitOptimal5v5`. Match ID không bắt buộc.
- Không apply Supabase, không push, không merge `dev`/`main` khi chưa được Owner duyệt. Migration đã apply giữ nguyên byte.

## Lưu ý

- Root checkout `D:\CustomAOV\base-workspace` luôn ở `main`. Không dùng `D:\ProjectCustom`, không dùng PostgreSQL 18 cài sẵn; đặt `HUY31_PG_BIN` như mục Stack trong `TASKS.md`.
- Chạy thử: `npm.cmd run dev:mock`, cổng 5174. Server đang mở ở cổng này là của worktree `quick-team-flow` (code cũ): hỏi Owner rồi mới tắt, hoặc chạy code mới bằng `npx vite --mode mock --port 5175`. Ô "Vai trò kiểm thử" đổi vai nền tảng; ô "Xem với tư cách" ở trang Cộng đồng đổi vai cộng đồng.
- `npm.cmd run build` không đặt `VITE_DATA_SOURCE` chỉ ra trang báo thiếu cấu hình; kiểm tra bundle thật bằng `npx vite build --mode mock`.
- Không xóa các nhánh chưa push khác khi chưa hỏi.
