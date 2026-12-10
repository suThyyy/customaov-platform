# HANDOFF

Cập nhật: 10/12/2026 · Claude (Opus 5.5)

## Đang ở đâu

- Mock ba luồng đã duyệt bằng mắt, nằm trong `docs/flow-mock/`. Đã thêm ID phòng trong game và nút Mở Liên Quân.
- Vừa khởi tạo theo dõi dự án (task P0-1) trên nhánh `chore/project-tracking`, worktree `C:/Users/DELL/orca/workspaces/base-workspace/project-tracking`. Chưa push.
- Chưa có dòng code app nào cho các luồng mới.

## Còn dở

- P0-1 chờ Owner duyệt `TASKS.md` và cho push, mở PR vào `dev`.
- Owner chưa thử `ngame1137://` trên điện thoại thật.

## Bước kế tiếp

1. Sau khi P0-1 merge: làm **P0-2** (môi trường test SQL) và **P0-3** (`GAP.md`).
2. Rồi giai đoạn 1 (Chia đội nhanh, Q1 → Q3).

## Quyết định còn hiệu lực

- Spec là mock. Chữ theo `docs/flow-mock/COPY-STANDARD.md`. Giữ màu, font hiện có.
- Làm cả SQL/RPC. Apply Supabase thật cần Owner duyệt riêng từng lần.
- Cộng đồng gộp mock với blueprint v0.2 của Huy Hoàng.
- Match ID không bắt buộc.
- File trạng thái ở `docs/project/` vì `docs/handoff.md` cũ trùng tên `HANDOFF.md` trên Windows.

## Lưu ý

- Root checkout `D:\CustomAOV\base-workspace` luôn ở `main`, không sửa ở đó.
- Repo backend: `suThyyy/customAOV`. Bản clone `D:\ProjectCustom` cũ và có file sửa dở, đừng dùng.
- Các nhánh chưa push: `docs/flow-mock` (bản gốc của mock, worktree `community-mock-ui`), `feat/ui-arena-foundation`, `docs/room-ux-audit`. Không xóa khi chưa hỏi.
- Huy Hoàng có nhánh `feat/community_mock_UI` (trang `CommunityLab`) chưa merge. Bàn trước khi làm Cộng đồng.
