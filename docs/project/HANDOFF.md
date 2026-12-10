# HANDOFF

Cập nhật: 10/12/2026 · Claude (Opus 5.5)

## Đang ở đâu

- Mock ba luồng đã duyệt bằng mắt, nằm trong `docs/flow-mock/`. Đã thêm ID phòng trong game và nút Mở Liên Quân.
- Theo dõi dự án (P0-1) trên nhánh `chore/project-tracking`, worktree `C:/Users/DELL/orca/workspaces/base-workspace/project-tracking`. Chưa push. Owner chốt làm P0-2, P0-3 trên cùng nhánh này, gộp một PR tài liệu.
- P0-2 xong: môi trường test SQL chạy PASS ở worktree `C:/Users/DELL/orca/workspaces/ProjectCustom/sql-test-env` (nhánh `chore/sql-test-env`, chưa có thay đổi). Cách đặt `HUY31_PG_BIN` ghi ở mục Stack trong `TASKS.md`.
- P0-3: `docs/project/GAP.md` đã viết, chờ Owner xem. Chưa sửa `TASKS.md` theo đề xuất trong GAP.
- Q1–Q3 (Chia đội nhanh) đã ghép vào app trên nhánh `feat/quick-team-flow`, worktree `C:/Users/DELL/orca/workspaces/base-workspace/quick-team-flow`, commit local, chưa push. Chờ Owner bấm thử ở `http://localhost:5174/quick-team` (`npm.cmd run dev:mock`).

## Còn dở

- P0-1 chờ Owner duyệt `TASKS.md`, review mock và cho push, mở PR vào `dev`. Không push trước khi Owner review.
- P0-3 chờ Owner chọn hướng: Q-1…Q-7 (Chia đội nhanh), A–M (Phòng), và duyệt đề xuất sửa task giai đoạn 1–3.
- Owner chưa thử `ngame1137://` trên điện thoại thật.
- Nghi lỗi Rời/Vào lại phòng v2 (ghi trong GAP), chưa tái hiện, chưa đưa vào `BUGS.md`.

## Bước kế tiếp

1. Owner bấm thử Chia đội nhanh; sửa theo góp ý, rồi xin phép push hai nhánh `chore/project-tracking` và `feat/quick-team-flow` (PR vào `dev`, PR tài liệu trước).
2. Owner chọn hướng A–M (Phòng) trong `GAP.md`; áp dụng đề xuất sửa `TASKS.md` giai đoạn 2–3.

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
