# WORKLOG

Mục mới thêm lên đầu.

## 10/12/2026 · Claude (Opus 5.5) · P0-1 Khởi tạo theo dõi dự án

- Đã làm: đối chiếu mock với code hiện có, blueprint Cộng đồng v0.2 và Room Modes v2; chốt với Owner bốn điểm (làm cả SQL/RPC, gộp mock với blueprint, file ở `docs/project/`, Match ID không bắt buộc). Tạo `TASKS.md`, `HANDOFF.md`, `WORKLOG.md`, `BUGS.md`; chép `docs/flow-mock/` từ nhánh `docs/flow-mock`; thêm phần quy trình vào `CLAUDE.md`.
- File chính: `docs/project/*`, `docs/flow-mock/*`, `CLAUDE.md`.
- Kiểm tra: `git diff --check` sạch. Chưa push, chờ Owner duyệt.

## 07–09/12/2026 · Claude (Opus 5.5) + Neon (Antigravity) · Mock luồng

- Dựng mock HTML tĩnh cho Chia đội nhanh, Phòng, Cộng đồng; Owner duyệt từng vòng (bản artifact 1–10).
- Chuẩn hóa câu chữ (`COPY-STANDARD.md`), breadcrumb, popup xác nhận; thêm ID phòng trong game, nút Mở Liên Quân.
- Kiểm tra: Playwright ở 390 và 1440 cho cả ba trang, không lỗi trang, không tràn ngang; luồng BO3 1–0 → 2–1 → lên BO5 giữ tỷ số.
