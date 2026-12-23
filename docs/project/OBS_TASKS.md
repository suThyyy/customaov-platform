# TASKS — OBS v2

Mục tiêu: Phòng chờ, Cấm chọn, Đội hình, Kết quả và Hiện game qua một link OBS, cho phòng thường và giải. Contract: `docs/product/OBS_V2_CONTRACT.md`. Owner cho chạy song song mock, frontend và backend ngày 24/12/2026.

## Phân vai

| Model | Việc |
|---|---|
| Opus 5.6 (PM) | Contract, điều phối, ghép nhánh, review backend, chạy bộ kiểm tra đầy đủ một lần sau khi ghép |
| Astra 6.3 (PM) | Soi contract, review frontend và đồng bộ |
| Opus 5.5 | Mock giao diện, rồi giao diện thật sau khi Owner duyệt |
| Sol 6 | Migration, RPC, test PostgreSQL |
| Hydrogen | Nền frontend: đồng bộ, trang `/overlay`, adapter mock và Supabase |
| Neon | Logic soạn đội hình, tìm tướng, dữ liệu mẫu, hướng dẫn host |

## Luật tiết kiệm token

- Mỗi lệnh kiểm tra có một người chạy. Người sau đọc dòng `CHECK: <lệnh> → <kết quả> @<commit>`, không chạy lại nếu code phần đó chưa đổi.
- Worker chỉ chạy test của file mình, một lần lúc xong. Bộ đầy đủ chỉ PM chạy sau khi ghép.
- Reviewer đọc diff, không build, không test.

## Đợt 1 — song song

- [~] **OBS-M1 Mock** (Opus 5.5): bản 1 Owner từ chối 24/12 vì xấu, không đúng theme, layout, asset. Bản 2 theo Thiên Quang, `asset/frames` O01–O09 và M08: Owner "tạm ok" 24/12, yêu cầu thêm Khung thi đấu cho Cấm chọn (OBS-M3).
- [x] **OBS-B1 Backend** (Sol 6): migration 27 và test, nhánh `suThyyy/obs-backend` của repo `customAOV`. Chưa apply Supabase. CHECK: test:broadcast-v2 đạt @14007ce, npm test 47/47 @a877079.
- [x] **OBS-F1 Nền frontend** (Hydrogen): lõi đồng bộ, `/overlay`, adapter; hiển thị tạm bằng `ScenePlaceholder`.
- [x] **OBS-F2 Đội hình và dữ liệu mẫu** (Neon).
- [x] **OBS-R1 Soi contract** (Astra 6.3).

## Đợt 2 — ghép, không cần chờ duyệt mock

- [x] **OBS-I1** Ghép F1, F2 vào `feat/obs-v2` (Opus 5.6). CHECK @521de07: tsc 0 lỗi, eslint 0 lỗi và 2 cảnh báo cũ, vitest 69 file 587 test đạt, build mock đạt, test team-core và contracts đạt. Đừng chạy test `team-core` cùng lúc với `tsc` hoặc vitest: nó xóa và dựng lại `dist`.
- [~] **OBS-R2** Review frontend (Astra 6.3): xong, 15 lỗi đã sửa. Review backend (Opus 5.6): đạt sau 3 vòng (18 mục, 5 mục, rồi PM sửa tên và số thứ tự người chơi giải bị đổi khi START).

## Đợt 3 — mock được duyệt hướng 24/12

- [ ] **OBS-U1** Bốn cảnh theo mock (Opus 5.5, sau M3): `v2/scenes/**`.
- [~] **OBS-U2** Bảng điều khiển (Hydrogen): `v2/control/**`, gắn vào Phòng và Giải.
- [~] **OBS-U3** Soạn đội hình và chọn tướng (Neon): `v2/control/lineup/**`.
- [~] **OBS-B2** Backend nhận `cutout-16x9` (Sol 6).
- [ ] **OBS-E1** E2E hai cửa sổ ở chế độ mock, 390/768/1280/1440.

## Cần Owner

- [ ] Duyệt mock. [ ] Cho apply migration 27 lên Supabase. [ ] Cho push và mở PR.
- [ ] Thử OBS Studio thật, kèm ảnh chụp màn cấm chọn và bảng kết quả từ máy streamer để căn khung.
