# Hướng dẫn gắn nguồn phát OBS — CustomAOV

Tài liệu dành cho chủ phòng và streamer dùng OBS Studio. Các bước có dấu **(chưa thử trên OBS thật)** dựa trên thiết lập mặc định của OBS Browser Source, cần kiểm tra trực tiếp trước buổi phát đầu tiên.

## 1. Dán link vào OBS

1. Mở phòng hoặc giải trên CustomAOV, mở bảng điều khiển OBS và chọn **Tạo link** rồi **Sao chép**. Không gửi link này ra ngoài vì ai có link đều xem được đầu ra.
2. Mở OBS Studio, ở khung **Sources** chọn dấu **+** → **Browser** → đặt tên nguồn (ví dụ `CustomAOV Overlay`) → chọn **OK**.
3. Trong cửa sổ thiết lập nguồn:
   - **URL**: dán link vừa sao chép (`/overlay#...`).
   - **Width**: `1920`, **Height**: `1080`.
   - Bật **Use custom frame rate**, đặt **FPS**: `30`.
   - Bỏ chọn **Shutdown source when not visible**.
   - Bỏ chọn **Refresh browser when scene becomes active**.
   - Chọn **OK**. *(Chưa thử trên OBS thật.)*
4. Đặt nguồn `CustomAOV Overlay` nằm trên lớp ghi hình game trong danh sách **Sources** để khung tỷ số và đội hình không bị che.

## 2. Kiểm tra trước giờ phát

- Trên CustomAOV, kiểm tra mục đầu ra đã báo có kết nối nhận lệnh (không còn trạng thái chưa có đầu ra).
- Chọn cảnh **Chờ trận**, xem trên khung xem trước của OBS thấy hiển thị đủ khung 1920×1080, không bị lệch viền.
- Chọn **Hiện game** (ẩn lớp phủ) và xác nhận màn hình OBS trong suốt hoàn toàn, chỉ còn hình game phía dưới.
- Nhập thử 10 tướng và đường rồi xem trước cảnh **Đội hình xuất trận**; xác nhận ảnh tướng hiện rõ (tướng chưa có ảnh sẽ hiện thẻ tên).
- Không dùng nút đổi link khi đang phát vì link cũ sẽ ngừng ngay lập tức.

## 3. Đường dự phòng nhanh khi lên sóng

Nếu lớp phủ bị kẹt, hiện sai đội hình hoặc mất mạng giữa trận:

1. Chọn **Hiện game** trên bảng điều khiển CustomAOV để cắt ngay lớp phủ.
2. Nếu bảng điều khiển không phản hồi, chọn **biểu tượng con mắt** cạnh nguồn `CustomAOV Overlay` trong khung **Sources** của OBS để ẩn ngay lớp phủ trên luồng phát. *(Chưa thử trên OBS thật.)*
3. Sửa lại dữ liệu trên CustomAOV xong mới bật lại con mắt trong OBS.

## 4. Xử lý sự cố

| Hiện tượng | Nguyên nhân thường gặp | Cách xử lý |
| --- | --- | --- |
| Nút **Phát** bị khóa | Chưa có đầu ra OBS kết nối | Dán link vào OBS và mở nguồn; đợi bảng điều khiển nhận đầu ra rồi phát lại. |
| OBS trắng tinh hoặc không hiện gì | Sai link, link đã đổi hoặc đang ở trạng thái ẩn | Kiểm tra trạng thái trên CustomAOV; nếu vừa đổi link, dán lại **URL** mới vào nguồn **Browser**. |
| Cảnh đội hình biến mất sớm | Mạng chập chờn hơn 9 giây nên đầu ra tự ẩn | Kiểm tra mạng; khi ổn định lại, bấm **Phát** cảnh mới (cảnh phủ kín cũ không tự bật lại). |
| Lệch kích thước hoặc bị cắt chữ | Sai kích thước nguồn hoặc bị kéo méo trong OBS | Đặt lại **Width** `1920`, **Height** `1080`; mở trình đơn của nguồn → **Transform** → **Reset Transform**. *(Chưa thử trên OBS thật.)* |
| Cảnh cũ vẫn còn khi đổi Scene | Đang bật tắt nguồn hoặc tải lại khi đổi cảnh | Bỏ chọn **Shutdown source when not visible** và **Refresh browser when scene becomes active**. |
| Giao diện bị lỗi hiển thị kéo dài | Bộ nhớ đệm trình duyệt OBS bị cũ | Chọn nguồn → **Properties** → **Refresh cache of current page**. *(Chưa thử trên OBS thật.)* |
| Bảng điều khiển báo dữ liệu đã đổi | Chủ phòng vừa sửa đội hình, tỷ số hoặc kết quả | Bấm **Hiện game** nếu kết quả đã đổi, duyệt lại xem trước rồi mới **Phát** lại. |

## 5. Lưu ý phạm vi

- CustomAOV không tự đọc game, không tự đổi cảnh OBS và không ghi tỷ số từ bảng phát.
- Nếu lỡ lộ link, chọn **Đổi link** ngay rồi dán link mới vào **URL** trong OBS.
