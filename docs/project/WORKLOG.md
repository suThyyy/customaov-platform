# WORKLOG

Mục mới thêm lên đầu.

## 10/12/2026 · Claude (Opus 5.5) · P0-3 Bảng đối chiếu GAP.md

- Đã làm: đối chiếu từng màn và hành động trong `quick.html`, `room.html`, `community.html` với code FE và SQL `customAOV` (`sql-test-env`), viết `docs/project/GAP.md`. Có bảng cho ba luồng, danh sách RPC còn thiếu, 7 câu hỏi Chia đội nhanh (Q-1…Q-7), 13 chỗ Phòng khác backend (A–M), các điểm cho C0, và đề xuất sửa task giai đoạn 1–3 (chưa áp dụng vào `TASKS.md`).
- Kiểm tra: đọc trực tiếp SQL cho các mục A, B, F, H (`create_room_v2` đòi vai tổ chức, cấu hình cố định lúc tạo, Match ID bắt buộc, `refresh` đưa người ra khỏi phòng). Chưa bấm thử mock hay app trên trình duyệt.
- Phát hiện: nghi lỗi Rời/Vào lại phòng v2 (cần `invite_code` sau khi đã mất quyền đọc), chưa tái hiện. Backend Cộng đồng chưa có bảng hay RPC nào.

## 10/12/2026 · Claude (Opus 5.5) · P0-2 Môi trường test SQL

- Đã làm: clone mới `suThyyy/customAOV` vào `C:/Users/DELL/orca/workspaces/ProjectCustom/sql-test-env`, nhánh `chore/sql-test-env` từ `origin/dev` (`8ec2994`). Không dùng `D:\ProjectCustom`. Owner chọn chạy test Postgres bằng bản `embedded-postgres` mà `npm ci` cài vào `node_modules` (có sẵn `pgcrypto`), đặt `HUY31_PG_BIN` tạm trong lệnh, không đổi môi trường máy.
- Kiểm tra: `npm ci` PASS; `npm test` PASS 35/35; `npm run test:room-modes` PASS 203 assertion; `npm run test:foundation` PASS 106 assertion. Postgres tạm tắt và thư mục tạm bị xóa sau test.
- Giới hạn: test foundation ghi rõ chưa chạy được gate fingerprint Production của migration02 (dùng fixture thay thế). PostgreSQL 18 cài sẵn trên máy vẫn thiếu `pgcrypto`, không dùng.

## 10/12/2026 · Claude (Opus 5.5) · P0-1 Khởi tạo theo dõi dự án

- Đã làm: đối chiếu mock với code hiện có, blueprint Cộng đồng v0.2 và Room Modes v2; chốt với Owner bốn điểm (làm cả SQL/RPC, gộp mock với blueprint, file ở `docs/project/`, Match ID không bắt buộc). Tạo `TASKS.md`, `HANDOFF.md`, `WORKLOG.md`, `BUGS.md`; chép `docs/flow-mock/` từ nhánh `docs/flow-mock`; thêm phần quy trình vào `CLAUDE.md`.
- File chính: `docs/project/*`, `docs/flow-mock/*`, `CLAUDE.md`.
- Kiểm tra: `git diff --check` sạch. Chưa push, chờ Owner duyệt.

## 07–09/12/2026 · Claude (Opus 5.5) + Neon (Antigravity) · Mock luồng

- Dựng mock HTML tĩnh cho Chia đội nhanh, Phòng, Cộng đồng; Owner duyệt từng vòng (bản artifact 1–10).
- Chuẩn hóa câu chữ (`COPY-STANDARD.md`), breadcrumb, popup xác nhận; thêm ID phòng trong game, nút Mở Liên Quân.
- Kiểm tra: Playwright ở 390 và 1440 cho cả ba trang, không lỗi trang, không tràn ngang; luồng BO3 1–0 → 2–1 → lên BO5 giữ tỷ số.
