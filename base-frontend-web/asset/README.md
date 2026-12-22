# CustomAOV · Thiên Quang 2.1

Tài liệu duyệt nội bộ. PDF tổng hợp có 113 trang. Chọn mục trên trang 3 để mở nhanh thay đổi. Giải nén trọn gói trước khi mở các khung SVG bằng Inkscape với Inter và Barlow Condensed. Giữ cấu trúc đường dẫn tương đối. Các liên kết chuyển trang chỉ hoạt động trong PDF.

## Nhận diện

| Nhóm | Màn hình | Tài nguyên và cách dùng |
|---|---|---|
| Hạng | P09, P01, R04, D06 | 9 khung trong `rank` tham chiếu hàng trên của `identity/it13.jpg`, ảnh so sánh AoV năm 2022. Tên hạng theo bản thiết kế 2.0. Cần xác nhận lại tên, thứ tự và ảnh theo mùa Việt Nam trước khi tích hợp. Luôn hiện tên hạng cạnh biểu tượng. Không thay đổi dữ liệu người chơi. |
| Người chơi | P06–P08, D11–D12 | `avatar` có 40 ảnh chibi từ bộ cộng đồng, gồm 39 tướng và hai bản Murad. Dùng hình tròn, ảnh tướng trong ván dùng hình vuông. Minh họa tải riêng dùng ảnh mẫu Murad. Chỉ đổi ảnh sau khi lưu, hủy thì giữ ảnh cũ. Nếu ảnh lỗi, hiển thị chữ cái đầu của tên. |
| Phù hiệu | C18, T08, O02 | `badges` gồm 4 ảnh nền nhánh và 31 PNG của Garena. Thử nghiệm chọn 4 nhánh cùng 11 phù hiệu lớn. `crests/nhanh-*.svg` lấy từ vùng tròn trên ảnh nền, `logos` ánh xạ 8 đội ví dụ. Đây là ý tưởng riêng của CustomAOV cho biểu trưng đội. |
| Cờ Liên Quân | C19 | `crests/co-*.svg` lấy vùng 36 px từ 14 ảnh báo trong `identity`. Thử ở cỡ 32 px trên bracket. Cần nguồn nét hơn cho màn hình lớn. Cho phép tải logo riêng. Luôn đi kèm tên đội để nhận biết khi trùng biểu trưng. |

## Bàn giao

- `frames` chứa từng khung SVG. `rank`, `crests` và logo đội dùng ảnh liên kết, độ nét phụ thuộc ảnh gốc. Khi đổi tài nguyên cần dựng lại các khung liên quan.
- `docs/identity-map.json` ghi tên, vùng hiển thị từ ảnh gốc và danh sách mẫu. `docs/sources.csv` và `docs/assets.json` ghi URL trang, URL ảnh, kích thước, SHA-256 và các khung có dùng ảnh. `docs/screen-index.csv` tra mã màn theo trang PDF.
- `skins` chứa 36 tranh trang phục trong bốn nhóm ở trang 108–111. `reference` bổ sung chân dung tướng, tranh tướng và trang bị. Tham khảo `icons`, `lanes`, `ui`, `tokens.json` và `docs/components.md` khi triển khai. Thư mục `fonts` có giấy phép đi kèm.
- Giữ R11 xoay lượt và T15 khóa toàn giải khi mở phòng đầu tiên thành công. Kèo đăng ký là tham gia. Các màn Profile chỉ mô tả giao diện. Tên đội, người chơi, lịch và tỷ số là dữ liệu minh họa.

## Phạm vi sử dụng

Tài liệu này không cấp quyền phát hành hoặc phát sóng. Kiểm tra quyền với từng chủ sở hữu trước khi dùng trong sản phẩm, trên livestream hay repo công khai. Không dùng URL tham khảo làm CDN sản phẩm. Nguồn được liên kết ở trang 112–113.
