# BUGS

Mục mới thêm lên đầu. Tìm ở đây trước khi sửa lỗi.

## 10/12/2026 · `HANDOFF.md` trùng file cũ

- Triệu chứng: tạo `docs/HANDOFF.md` sẽ ghi đè `docs/handoff.md` có sẵn.
- Nguyên nhân: ổ đĩa Windows không phân biệt chữ hoa chữ thường.
- Cách sửa: để file trạng thái trong `docs/project/`.
- Phòng tránh: trước khi tạo file mới, tìm tên không phân biệt hoa thường (`ls docs | grep -i <tên>`).

## 08/12/2026 · Mock: chữ dài tràn trên điện thoại

- Triệu chứng: sau khi đổi nhãn dài hơn, nút trong thẻ kèo và tiêu đề trang quản trị cộng đồng bị đẩy tràn ở 390px.
- Nguyên nhân: khối chứa thiếu giới hạn chiều rộng (`max-width: 100%`, `min-width: 0`).
- Cách sửa: thêm giới hạn cho khối nút và cho tên cộng đồng chiếm cả dòng trên điện thoại.
- Phòng tránh: mỗi lần đổi chữ, chạy lại kiểm tra 390px; con của flex/grid luôn có `min-w-0`.

## 08/12/2026 · Agent: thay hàng loạt làm mất dấu cách

- Triệu chứng: "chọn mâm" thành "chọnmâm".
- Nguyên nhân: chuỗi cần thay có dấu cách ở cuối nhưng chuỗi thay thế thì không.
- Cách sửa: sửa tay từng chỗ.
- Phòng tránh: sau khi thay tất cả, tìm lại chuỗi mới để xem kết quả.

## 11/2026 · Agent: đọc `main` cũ nên báo sai

- Triệu chứng: báo HUY-14 chưa merge trong khi đã merge.
- Nguyên nhân: so với `main` ở máy chưa cập nhật.
- Cách sửa: `git fetch origin`, so với `origin/main` hoặc `origin/dev`.
- Phòng tránh: luôn fetch trước khi tạo nhánh hoặc kết luận nhánh nào đã merge.
