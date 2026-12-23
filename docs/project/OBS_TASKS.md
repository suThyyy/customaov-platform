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

- [~] **OBS-M1 Mock** (Opus 5.5): `docs/obs-mock/`, bảng điều khiển máy tính và điện thoại, bốn cảnh. Xong khi Owner duyệt.
- [~] **OBS-B1 Backend** (Sol 6): migration 27 và test. Không apply Supabase.
- [~] **OBS-F1 Nền frontend** (Hydrogen): chưa có giao diện hoàn chỉnh.
- [~] **OBS-F2 Đội hình và dữ liệu mẫu** (Neon).
- [~] **OBS-R1 Soi contract** (Astra 6.3).

## Đợt 2 — ghép, không cần chờ duyệt mock

- [ ] **OBS-I1** Ghép F1, F2 vào `feat/obs-v2`; kiểm tra đầy đủ một lần (Opus 5.6).
- [ ] **OBS-R2** Review backend (Opus 5.6), review frontend (Astra 6.3).

## Đợt 3 — sau khi Owner duyệt mock

- [ ] **OBS-U1** Bốn cảnh theo mock. **OBS-U2** Bảng điều khiển theo mock, gắn vào Phòng và Giải.
- [ ] **OBS-E1** E2E hai cửa sổ ở chế độ mock, 390/768/1280/1440.

## Cần Owner

- [ ] Duyệt mock. [ ] Cho apply migration 27 lên Supabase. [ ] Cho push và mở PR.
- [ ] Thử OBS Studio thật, kèm ảnh chụp màn cấm chọn và bảng kết quả từ máy streamer để căn khung.
