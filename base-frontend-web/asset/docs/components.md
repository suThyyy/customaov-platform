# Thiên Quang · Quy cách thành phần

## Lưới

Kích thước trong SVG là tọa độ trên khung thiết kế. Nội dung thực phải co giãn, không dùng ảnh chụp toàn trang làm nền thao tác. Dùng D03 làm chuẩn, kiểm thử các ngưỡng dưới đây khi triển khai.

| Chiều rộng | Quy tắc dự kiến |
|---|---|
| Từ 1600 | 12 cột, tối đa 1920, lề 60–72, khoảng cách 24. Hai bên đội hình rộng bằng nhau |
| 1280–1599 | Lề 32, rãnh 16. Header 64, dòng 60, banner 112, chân thao tác 76. Ưu tiên 10 người và nút ghi kết quả trong chiều cao 768 |
| 768–1279 | Lề 24. Đưa tìm kiếm và lệnh phụ vào menu. Đưa hàng chờ vào ngăn mở. Bracket có cuộn ngang và nhảy vòng |
| Dưới 768 | Lề 16–20. Danh sách theo chiều dọc, bảng theo vòng. V02 giữ hai người đối xứng, đường ở giữa. Danh sách quản trị dài cần kiểm thử riêng |
| Trình chiếu | Khung riêng 16:9. 1920 × 1080 hoặc thu đồng tỷ lệ xuống 1280 × 720. Giữ chữ và tỷ số trong vùng 1728 × 972 ở giữa |

## Kiểm tra thành phần

| Thành phần | Quy cách và hành vi |
|---|---|
| Tiêu đề | Barlow Condensed Bold Italic cho tên giải và đối đầu. Chừa khoảng cho dấu tiếng Việt. Inter cho chữ nhập và label. Không ép chữ nghiêng cho đoạn dài |
| Hành động | Nền accent, chữ canvas. Dùng một hành động chính cho vùng đang thao tác. Có nhãn chờ và khóa bấm lặp khi ghi. Nút phụ có viền. Tiêu điểm 3 px blue, cách nút 2 px |
| Nhập liệu | Nhãn luôn hiện. Ô trống có gợi ý, lỗi kèm thông báo gần trường và di chuyển tiêu điểm về lỗi đầu tiên. Ô tìm xóa được. Không chỉ báo lỗi bằng màu |
| Hộp thoại | Giữ tiêu điểm trong hộp. Esc và Hủy quay về nút gọi nếu chưa ghi. Khi xử thua, ưu tiên chọn Hủy mặc định. Xóa cộng đồng chỉ bật khi tên nhập khớp |
| Người chơi | Avatar 54–60 px. Ảnh tướng 58–74 px. Dòng 72–82 px. Nếu chiều rộng thiếu, ẩn metadata phụ rồi rút gọn tên một dòng. Nhấn hoặc focus để xem đầy đủ. Không cắt số ván và tỷ số |
| Thiếu ảnh | Avatar dùng tối đa hai chữ đầu của tên. Logo dùng mã đội. Tướng chưa gán dùng dấu cộng có nhãn, không lấy ảnh người chơi. Ảnh lỗi vẫn giữ tên tướng |
| Đường | `lanes/*.svg` viewBox 24, màu currentColor, đi cùng nhãn. Chuỗi caesar, jungle, mid, dragon, support chỉ dùng trong mẫu. Đối chiếu enum thật trước khi tích hợp |
| Nhánh | Đội thắng hiển thị tỷ số đậm. Đội đang theo dõi có cả viền và đường sáng. Nét đứt chỉ chuyển nhánh. Giữ mức zoom khi mở chi tiết và quay lại. Không thu nhỏ đến mức không đọc được tên |
| Chạm và bàn phím | Vùng chạm từ 44 px. Nút dấu ba chấm có tên truy cập gồm hành động và người. Tab theo trình tự hiển thị. Enter chọn, Esc thoát. Luôn có cách thay thế kéo thả |
| Tải dữ liệu | Khung tải giữ kích thước thật. Danh sách trống gợi ý đúng quyền. Lỗi giữ bộ lọc, trạng thái đã lưu và nút thử lại. Không làm mất vị trí đang chọn |
| Chuyển động | Focus 120 ms, hộp thoại 180 ms, đổi hàng 220 ms. Gợi ý ease-out. Tỷ số 350 ms chỉ chạy khi nhận xác nhận mới. Giảm chuyển động dùng cập nhật tức thì, không chạy stinger tự động |
| Nội dung trên ảnh | Nền tối tăng dần về phía chữ, tránh chồng lên mặt. Kiểm tra ít nhất 4,5:1 cho chữ thường, 3:1 cho chữ lớn khi đưa lên môi trường thật. Màu muted chỉ dành cho phụ trợ |

## Chuyển giao dữ liệu

- Đối chiếu cấu trúc hiện hành của người chơi, đội, trận, ván, trạng thái khóa, quyền và kết nối. Mọi ID trong fixture chỉ dùng cho ví dụ.
- Không gắn cứng tên tướng, phần trăm hay thành tích của mockup vào UI. Thiếu dữ liệu thì dùng trạng thái thiếu. Thay URL tham chiếu bằng ảnh được phép.
- Tên giải và đội minh họa ngắn. Kiểm thử tên tiếng Việt có dấu, ký tự kiểu game, tên không có khoảng trắng, thiếu avatar và hai người trùng tên. Trong hộp thoại xác nhận phải phân biệt được bằng đội và vị trí.
- Thiết kế được duyệt ở cấp hướng mỹ thuật. Các chức năng phát sóng riêng, điều khiển cảnh, phục hồi xung đột, thống kê nâng cao và mẫu mobile là đề xuất giao diện cần đối chiếu khả năng hiện hành. Chưa có kiểm thử tương tác trên ứng dụng thật.
