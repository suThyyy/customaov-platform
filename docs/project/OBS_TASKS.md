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

- [x] **OBS-M1 Mock** (Opus 5.5): bản 1 Owner từ chối 24/12 vì xấu, không đúng theme, layout, asset. Bản 2 theo Thiên Quang, `asset/frames` O01–O09 và M08: Owner "tạm ok" 24/12, yêu cầu thêm Khung thi đấu cho Cấm chọn (OBS-M3).
- [x] **OBS-B1 Backend** (Sol 6): migration 27 và test, nhánh `suThyyy/obs-backend` của repo `customAOV`. Đã apply Supabase thật 2026-12-24 (@8cd8a6f): preflight READY, postflight 16/16 DONE, md5 11/11 hàm khớp. CHECK: test:broadcast-v2 đạt @14007ce, npm test 47/47 @a877079.
- [x] **OBS-F1 Nền frontend** (Hydrogen): lõi đồng bộ, `/overlay`, adapter; hiển thị tạm bằng `ScenePlaceholder`.
- [x] **OBS-F2 Đội hình và dữ liệu mẫu** (Neon).
- [x] **OBS-R1 Soi contract** (Astra 6.3).

## Đợt 2 — ghép, không cần chờ duyệt mock

- [x] **OBS-I1** Ghép F1, F2 vào `feat/obs-v2` (Opus 5.6). CHECK @521de07: tsc 0 lỗi, eslint 0 lỗi và 2 cảnh báo cũ, vitest 69 file 587 test đạt, build mock đạt, test team-core và contracts đạt. Đừng chạy test `team-core` cùng lúc với `tsc` hoặc vitest: nó xóa và dựng lại `dist`.
- [x] **OBS-R2** Review frontend (Astra 6.3): xong, 15 lỗi đã sửa. Review backend (Opus 5.6): đạt sau 3 vòng (18 mục, 5 mục, rồi PM sửa tên và số thứ tự người chơi giải bị đổi khi START).

## Đợt 3 — giao diện thật (xong 24/12)

- [x] **OBS-M3** Mock Khung thi đấu và Phòng chờ hai đội: `suThyyy/obs-mock` @74e59e6.
- [x] **OBS-U1** Bốn cảnh thật (Neon): `v2/scenes/**`.
- [x] **OBS-U2** Bảng điều khiển (Hydrogen, Neon chỉnh): `v2/control/**`, thanh "Trình chiếu OBS" thu gọn trong Phòng và Giải.
- [x] **OBS-U3** Soạn đội hình và chọn tướng (Neon): `v2/control/lineup/**`.
- [x] **OBS-B2** Backend nhận `cutout-16x9` (Sol 6): `suThyyy/obs-backend` @fd00852. CHECK: npm test 47/47, test:broadcast-v2 đạt.
- [x] **OBS-E1** E2E bảng điều khiển tới `/overlay` ở chế độ mock (Neon): `node scripts/e2e-obs-v2.mjs`, 8/8 luồng đạt.

CHECK bản ghép @2b85792: tsc 0 lỗi, eslint 0 lỗi và 2 cảnh báo cũ, vitest 74 file 625 test đạt, team-core 89 và contracts 18 đạt, build mock và supabase đạt. Sau đó chỉ sửa `SceneFrame.tsx` và script E2E: tsc, eslint, test `v2/control` 25/25 và E2E 8/8 chạy lại đều đạt.
Test `team-core` và `contracts` xóa `dist`: đừng chạy cùng lúc với tsc, vitest hoặc vite build.

## Góp ý của Owner sau khi xem giao diện thật (24/12)

- [x] Cấm chọn: 4 lượt cấm mỗi đội, nền một ảnh, bỏ khung vuông ở giữa.
- [x] Cảnh mới **Trong trận** (`IN_GAME`): hai tướng lao vào, tên hai đội, rồi thu thành thanh tỷ số trên và dải dưới. Migration 27 (đã apply 2026-12-24) đã thêm cảnh này.
- [x] Sửa CSS trang giải (`.cup`) làm chữ nút Phát và tên đội trong ô xem trước bị vàng.

CHECK: tsc 0 lỗi, eslint 0 lỗi và 2 cảnh báo cũ, vitest 74 file 626 test đạt, build mock đạt, E2E 8/8. Backend: `npm test` 47/47 và `test:broadcast-v2` đạt.

## Chưa kiểm

- OBS Studio thật, Supabase thật, ảnh game thật. Vị trí 13 lỗ của Khung thi đấu đo từ hai ảnh Owner gửi (stream khán giả và máy người chơi, đều 19.5:9). Chưa thử màn tỷ lệ khác (16:9, iPad).
- 84/130 tướng chưa có ảnh nên hiện thẻ tên; 17 tướng chỉ có chân dung nhỏ. `game-data/images.json` có link ảnh Garena, chưa tải về.

## Cần Owner

- [ ] Duyệt giao diện thật. [ ] Chọn cách bổ sung ảnh tướng. [x] Cho apply migration 27 lên Supabase (xong 2026-12-24). [ ] Cho push và mở PR.
- [ ] Thử OBS Studio thật, kèm ảnh chụp màn cấm chọn và bảng kết quả từ máy streamer để căn khung.
