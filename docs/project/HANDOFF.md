# HANDOFF

Cập nhật: 11/12/2026 · Claude (Opus 5.5)

## Đang ở đâu

- Owner đã chốt A–M và Q-1…Q-7 trong `GAP.md`, cho tự làm hết ba luồng và ghép vào web, không cần hỏi từng bước. Giới hạn vẫn giữ: không apply Supabase thật, không merge `dev`/`main`.
- Ba luồng đã ghép vào web ở mode `mock`, commit local, chưa push. Các nhánh frontend nối tiếp nhau trong worktree `C:/Users/DELL/orca/workspaces/base-workspace/quick-team-flow`:
  - `chore/project-tracking`: tài liệu P0-1…P0-3.
  - `feat/quick-team-flow`: Chia đội nhanh (Q1–Q3), Owner đã bấm thử.
  - `feat/room-flow`: Phòng (R1–R6).
  - `feat/community-flow`: Cộng đồng (C0–C5), nhánh đang checkout.
- Backend `customAOV`, worktree `C:/Users/DELL/orca/workspaces/ProjectCustom/sql-test-env`: `feat/room-flow-rpc` (migration `_10`), rồi `feat/community-rpc` (migration `_11`, `_12`). Chỉ chạy trên Postgres local.
- Chạy thử: `npm.cmd run dev:mock` trong `base-frontend-web`, mở `http://localhost:5174`. Trang Cộng đồng có ô "Xem với tư cách" để đổi vai (thành viên, chủ, quản trị, người chờ duyệt, người được mời).

## Còn dở

- Apply `_10`, `_11`, `_12` lên Supabase cần Owner duyệt riêng. Sau đó chạy R7 và C6 với Supabase thật; C6 cần đổi cờ `COMMUNITY_RPC_APPLIED` trong `src/api/community.ts`. Migration `_12` định nghĩa lại `require_room_organizer`, phải xem lại gate fingerprint khi apply.
- Push các nhánh và mở PR vào `dev` chưa làm.
- Mức chia đội và trạng thái đã xác nhận cấu hình của Phòng đang lưu ở trình duyệt, chưa có cột backend.
- Chưa có màn sửa rank/đường trong cộng đồng (lấy từ hồ sơ game). Thêm thành viên cộng đồng vào phòng thường (CRE-13) chưa làm.
- Chưa bàn với Huy Hoàng về nhánh `feat/community_mock_UI`.
- Owner chưa thử `ngame1137://` trên điện thoại thật. Nghi lỗi Rời/Vào lại phòng v2 (ghi trong GAP) chưa tái hiện.

## Bước kế tiếp

1. Owner bấm thử Phòng và Cộng đồng ở localhost.
2. Xin phép push các nhánh và mở PR vào `dev` (PR tài liệu trước, rồi Chia đội nhanh, Phòng, Cộng đồng), và PR backend `customAOV`.
3. Xin duyệt apply Supabase, rồi F1 (rà toàn app).

## Quyết định còn hiệu lực

- Spec là mock. Chữ theo `docs/flow-mock/COPY-STANDARD.md`. Giữ màu, font hiện có.
- Làm cả SQL/RPC. Apply Supabase thật cần Owner duyệt riêng từng lần. Migration đã apply giữ nguyên byte; migration mới đánh số sau `_09`.
- Phòng vẫn dùng `splitTeams5v5`; Chia đội nhanh dùng `splitOptimal5v5`. Giữ hành động `refresh` cũ.
- Cộng đồng theo `docs/project/COMMUNITY_SCOPE.md` (16 quyết định). Quản trị cộng đồng theo vai trong cộng đồng, không theo vai nền tảng.
- Vai trò (Owner và Huy Hoàng, 11/12/2026): Super Admin quản lý hệ thống; Admin do Super Admin cấp, tạo phòng, cộng đồng, giải đấu; User chỉ đăng ký, đăng nhập, tham gia.
- Match ID không bắt buộc.
- File trạng thái ở `docs/project/` vì `docs/handoff.md` cũ trùng tên `HANDOFF.md` trên Windows.

## Lưu ý

- Root checkout `D:\CustomAOV\base-workspace` luôn ở `main`, không sửa ở đó.
- Repo backend: `suThyyy/customAOV`. Bản clone `D:\ProjectCustom` cũ và có file sửa dở, đừng dùng. Không dùng PostgreSQL 18 cài sẵn (thiếu `pgcrypto`); đặt `HUY31_PG_BIN` tới `node_modules\@embedded-postgres\windows-x64\native\bin`.
- E2E mock: `scripts/e2e-community.mjs`, `scripts/e2e-room-flow.mjs`, `scripts/e2e-roles.mjs`. `scripts/e2e-room-modes-v2.mjs` là bản cũ, không còn chạy.
- Các nhánh chưa push khác: `docs/flow-mock` (worktree `community-mock-ui`), `feat/ui-arena-foundation`, `docs/room-ux-audit`. Không xóa khi chưa hỏi.
- Huy Hoàng có nhánh `feat/community_mock_UI` (trang `CommunityLab`) chưa merge, đụng `App.tsx` và `/communities`. Không sửa nhánh đó.
