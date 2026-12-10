# HANDOFF

Cập nhật: 10/12/2026 · Claude (Opus 5.5)

## Đang ở đâu

- Owner đã chốt A–M và Q-1…Q-7 trong `GAP.md`, cho tự làm hết ba luồng và ghép vào web, không cần hỏi từng bước. Giới hạn vẫn giữ: không apply Supabase thật, không merge `dev`/`main`.
- Chia đội nhanh (Q1–Q3) xong, Owner đã bấm thử. Nhánh `feat/quick-team-flow`, commit local.
- Phòng (RB1–RB2, R1–R6) xong ở mode `mock`. Frontend nhánh `feat/room-flow`, worktree `C:/Users/DELL/orca/workspaces/base-workspace/quick-team-flow`. Backend nhánh `feat/room-flow-rpc` của `customAOV`, worktree `C:/Users/DELL/orca/workspaces/ProjectCustom/sql-test-env`, migration `_10` chỉ chạy trên Postgres local.
- Tài liệu theo dõi (P0-1…P0-3) ở nhánh `chore/project-tracking`. Cả bốn nhánh chưa push.
- Chạy thử: `npm.cmd run dev:mock` trong `base-frontend-web`, mở `http://localhost:5174`.

## Còn dở

- RB3: apply migration `_10` lên Supabase cần Owner duyệt riêng. Sau đó mới chạy R7 với Supabase thật.
- Mức chia đội (mâm/rank) và trạng thái đã xác nhận cấu hình của Phòng đang lưu ở trình duyệt, chưa có cột backend.
- Thêm thành viên cộng đồng vào phòng (CRE-13) chờ backend Cộng đồng.
- Cộng đồng (C0–C6) chưa bắt đầu.
- Owner chưa thử `ngame1137://` trên điện thoại thật.
- Nghi lỗi Rời/Vào lại phòng v2 (ghi trong GAP), chưa tái hiện.

## Bước kế tiếp

1. Cộng đồng: viết `docs/project/COMMUNITY_SCOPE.md` (C0), migration `_11` trở đi và test local (CB1–CB4), giao diện mode `mock` (C1–C5), adapter (C6).
2. Xin Owner duyệt RB3 và các apply Cộng đồng khi đã sẵn sàng.

## Quyết định còn hiệu lực

- Spec là mock. Chữ theo `docs/flow-mock/COPY-STANDARD.md`. Giữ màu, font hiện có.
- Làm cả SQL/RPC. Apply Supabase thật cần Owner duyệt riêng từng lần. Migration đã apply giữ nguyên byte; migration mới đánh số sau `_09`.
- Phòng vẫn dùng `splitTeams5v5`; Chia đội nhanh dùng `splitOptimal5v5`. Giữ hành động `refresh` cũ.
- Cộng đồng gộp mock với blueprint v0.2 của Huy Hoàng.
- Match ID không bắt buộc.
- File trạng thái ở `docs/project/` vì `docs/handoff.md` cũ trùng tên `HANDOFF.md` trên Windows.

## Lưu ý

- Root checkout `D:\CustomAOV\base-workspace` luôn ở `main`, không sửa ở đó.
- Repo backend: `suThyyy/customAOV`. Bản clone `D:\ProjectCustom` cũ và có file sửa dở, đừng dùng. Không dùng PostgreSQL 18 cài sẵn (thiếu `pgcrypto`); đặt `HUY31_PG_BIN` tới `node_modules\@embedded-postgres\windows-x64\native\bin`.
- `scripts/e2e-room-flow.mjs` là e2e của Phòng mới; `scripts/e2e-room-modes-v2.mjs` là bản cũ, không còn chạy.
- Các nhánh chưa push khác: `docs/flow-mock` (worktree `community-mock-ui`), `feat/ui-arena-foundation`, `docs/room-ux-audit`. Không xóa khi chưa hỏi.
- Huy Hoàng có nhánh `feat/community_mock_UI` (trang `CommunityLab`) chưa merge, đụng `App.tsx` và `/communities`. Không sửa nhánh đó.
