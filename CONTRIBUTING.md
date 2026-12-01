# Hướng dẫn đóng góp

## Cấu trúc repo

Xem tổng quan cấu trúc thư mục và cách chạy dự án tại [README.md](README.md).

## Quy trình nhánh & Pull Request

- Fetch và kiểm tra working tree/worktrees; tạo nhánh riêng từ `origin/dev` theo quy ước `feat/<tên>`, `fix/<tên>` hoặc `chore/<tên>`. Bảo toàn untracked/ignored files và thay đổi có sẵn.
- Mở Pull Request vào `dev`; sau review/validation, phát hành bằng PR `dev → main`. Không commit/push trực tiếp main, force-push hoặc rewrite shared history.
- Chính sách mong muốn: tối thiểu **1 review** và **CI xanh** trước merge. Đây là quy trình dự án, không phải khẳng định GitHub đã enforce: API kiểm tra 01/12/2026 trả `protected=false` cho dev/main. Không tự sửa settings trong task cleanup.
- Commit, push, PR, merge, xóa branch/worktree và deployment cần authorization trong task. Dev/main có thể tự deploy; mapping thực tế cần evidence từ người phụ trách deployment, xem [playbook](docs/VERCEL_CI_CD.md).

## Kiểm tra trước khi mở PR

Chạy ở thư mục gốc:

```sh
npm run build && npm run lint && npm test
```

Nếu thay đổi giao diện (UI), chạy thêm kiểm thử E2E và chụp screenshot kiểm tra theo hướng dẫn trong [README.md](README.md).

## Quy tắc code & dữ liệu

- **UI / Frontend:** tuân thủ quy tắc thiết kế trong [AGENTS.md](AGENTS.md) (token màu/chữ/spacing, tối đa 1 nút vàng đặc mỗi khung nhìn, không dùng giá trị lẻ…).
- **Backend API:** xem quy tắc tại [base-backend-api/AGENTS.md](base-backend-api/AGENTS.md).
- **Hợp đồng API:** cập nhật `docs/product/API.md` và `packages/contracts` trước, rồi mới sửa code FE/BE.
- **Migration API Drizzle:** nằm trong `database/`, sinh bằng `drizzle-kit generate`; không sửa migration đã merge. **SQL Supabase:** nằm trong repository riêng `customAOV/db`; giữ nguyên applied bytes/checksums, không tự replay. Room Modes đã apply01–07 →09 →08; xem [register](docs/product/ROOM_MODES_RELEASE_REGISTER.md).
- **Bảo mật:** không commit file `.env`, khoá bí mật hay thông tin nhạy cảm.
- **Test safety:** chỉ Mock/local/disposable cho mutations; không dùng Supabase Production để bù môi trường test thiếu. Báo riêng PASS/FAIL/BLOCKED/NOT RUN; local UAT/CI không thay hosted Preview evidence.

## Lưu ý về tài liệu

- Các thư mục `docs/dac-ta`, `docs/design-api`, `docs/nghiep-vu`, `docs/tich-hop`, `docs/hdsd`, `docs/json`, `docs/pdf` và `HUONG-DAN-AP-DUNG.md` chỉ là **mẫu trình bày** tham khảo, không phải yêu cầu chức năng của customAOV.
- Các file `AGENTS.md`, `CLAUDE.md` và thư mục `docs/orchestration/` dành cho AI agent điều phối; lập trình viên có thể bỏ qua.
