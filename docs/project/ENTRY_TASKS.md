# ENTRY_TASKS — Đường vào cho người mới và tiện ích trận đấu

Linear: HUY-100 (cha), HUY-101 đến HUY-109. File riêng để không đụng `TASKS.md`, `HANDOFF.md`, `WORKLOG.md`, `BUGS.md` mà nhánh Bách khoa (HUY-99) đang sửa.

- Web: nhánh `suThyyy/entry-and-match-tools`, tách từ `origin/dev` 25c0961.
- Backend: nhánh `suThyyy/guest-invite-rpc` trong repo `customAOV`, commit 9333e5e.
- Cập nhật: 25/12/2026. Chưa push, chưa mở PR, chưa apply migration `_29`.

## Task

| Issue | Việc | Commit | Trạng thái | Còn lại |
|---|---|---|---|---|
| HUY-101 | Khách mở link mời thấy phòng trước khi đăng nhập | ac8a5d2, ed90e1f | `[~]` review | Thử với Supabase thật sau khi apply `_29` |
| HUY-102 | Migration `_29`: khách xem tóm tắt phòng bằng mã mời | 9333e5e (backend) | `[~]` review | Owner chạy trong SQL Editor, rồi chạy postflight |
| HUY-103 | Quên mật khẩu, đăng nhập Google | a92dcad | `[~]` review | Thư thật, Google thật, Redirect URLs |
| HUY-104 | Thẻ xem trước khi gửi link | 5319db7 | `[~]` review | Xem trên Zalo, Facebook sau khi deploy |
| HUY-105 | Bỏ số liệu mẫu ở trang chủ | a92dcad, ac2d689 | `[x]` xong | |
| HUY-106 | Cấm chọn quốc tế trong Quick Pick | 296b976 | `[~]` review | Owner xác nhận luật ván 7 của BO7 năm 2026 |
| HUY-107 | Ảnh kết quả trận để chia sẻ | e4fffb1, 54f64f8 | `[~]` review | Bảng chia sẻ trên điện thoại thật |
| HUY-108 | Sửa giao diện trang cộng đồng, nhãn tiếng Việt | 7e042ee | `[x]` xong | |
| HUY-109 | Ghép, chạy đủ kiểm tra, nghiệm thu | a7f024b, 5ae1d66, 13345db | `[~]` đang làm | Owner bấm thử, duyệt push và PR |

## Kiểm tra (25/12/2026, trên bản ghép với `feat/wiki-tier-list` 5b57f2e)

- Ghép không xung đột, không file nào bị cả hai nhánh sửa.
- Typecheck sạch, lint 0 lỗi và 2 warning cũ, build Mock và build Supabase đạt.
- Unit test: 969/969 trong 94 file (gồm test của Bách khoa).
- Trình duyệt ở Mock và backend giả: `e2e-entry` 296/296 ở 390 và 1280, chạy thêm 768 và 1440 cũng đạt, `e2e-auth`, `e2e-invite`, `e2e-roles` 96, `e2e-quick-pick` 7/7, `e2e-quick-pick-cup`, `e2e-community` 26, `e2e-wiki` 105.
- Backend trên Postgres tạm: `npm test` 47/47, `test:guest-invite-preview` 211, `test:room-flow` 106, `test:room-discovery` đạt.
- Chưa kiểm được: các mục ở cột "Còn lại".

`e2e-room-flow`, `e2e-quick-team`, `e2e-room-modes-v2` không đạt. Chạy trên đúng `dev` 25c0961 cũng dừng ở cùng chỗ: script cũ hơn giao diện, không do đợt này. Theo dõi ở HUY-111.

## Quyết định còn hiệu lực

- Khách ở `/rooms/<id>` chỉ thấy lời mời đăng nhập, vì link này không có mã mời. Thông tin phòng chỉ hiện qua `/join/<mã>`.
- Nút Google chỉ hiện khi Supabase Auth báo đã bật Google. Tắt đăng ký ở Super Admin cũng chặn tài khoản Google mới.
- Chỉ tab mở link trong thư mới được form đặt mật khẩu mới. Tài khoản có hai lớp phải nhập mã trước khi đổi.
- Cấm chọn quốc tế: đội không dùng lại tướng của chính mình trong loạt, ván 7 của BO7 về luật thường. Công tắc lưu trên máy chủ phòng, không cần migration.
- Ảnh kết quả không có mã mời, mã trận, ID phòng trong game, UID.

## Lỗi đã sửa đáng nhớ

- **Hộp thoại không giữ focus** (có từ trước): `Modal.tsx` khai `aria-modal` nhưng Tab chạy ra trang phía sau. Sửa ở 5ae1d66, có unit test và e2e.
- **Nút Chia sẻ ảnh khó thấy và không tải ảnh trên máy tính** (Owner báo): nút nằm dưới mép màn hình; Chrome và Edge trên Windows cũng có `navigator.share` nên mở bảng chia sẻ thay vì tải file. Sửa ở 54f64f8: nút nằm trong thẻ Chiến thắng, chỉ thiết bị cảm ứng mới dùng bảng chia sẻ.
- **Câu chữ trang chủ hứa quá quyền**: worker viết "Tạo nhóm chơi riêng", trong khi chỉ admin được tạo. Sửa ở ac2d689. Khi review câu chữ, đối chiếu với quyền thật.
- **e2e chạy trên dev server bị ngắt** khi file cấu hình đổi. Chạy trên bản build với `vite preview`.
