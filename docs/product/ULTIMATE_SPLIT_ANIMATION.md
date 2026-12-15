# Đề xuất animation “Đại chiêu chia đội”

> Trạng thái: bản khảo sát và demo độc lập. Chưa tích hợp vào Quick Team, Phòng hoặc route sản phẩm.

## 1. Hiện trạng

- `TeamReveal.tsx` là lớp trình diễn thuần cho đội hình đã được chốt. Component lập kế hoạch bằng `revealPlan.ts`, hỗ trợ roulette và meteor, kết thúc bằng timer, có “Bỏ qua”, tôn trọng `prefers-reduced-motion` và chỉ phát một lần theo `sessionStorage`.
- `revealPlan.ts` sắp thứ tự xen kẽ hai đội hoặc theo điểm, tạo reel ổn định và tính tổng thời lượng. Nó không chia đội, đổi slot, tướng hoặc đường.
- Quick Team dùng `splitOptimal5v5` trong `src/features/quick-team/model.ts`. Sau khi bấm chia, `QuickTeam.tsx` chuyển thẳng sang hai cột Đội Xanh/Đội Đỏ, tổng điểm, chênh lệch, đổi chỗ và chia sẻ. Chưa có lớp công bố kết quả.
- `RoomDetail.tsx` có mục công cụ “Chế độ trình chiếu - Hiện kết quả toàn màn hình”, nhưng hiện chưa có luồng trình chiếu toàn màn hình tương ứng.

## 2. Khái niệm preset “kiểu đại chiêu”

Preset chỉ quyết định cách trình diễn một kết quả đã có. Mỗi preset đi qua bốn pha:

1. **Vận chiêu:** tạo điểm tập trung và báo hiệu sắp công bố.
2. **Giáng hoặc bắn:** hiệu ứng đi từ tâm sân khấu tới các slot.
3. **Lộ diện:** tên và mâm của từng slot hiện theo thứ tự đã lập.
4. **Chốt VS:** khóa hai đội, hiện dấu VS và tổng điểm.

| Preset | Vận chiêu | Giáng/bắn | Nhịp 10 slot | Lộ diện | Chốt | Tổng |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Thần trận · Ilumia | 480ms | 420ms | 9 × 70ms | 360ms | 520ms | 2.410ms |
| Triệu hồi hắc ám · Evita | 620ms | 260ms | 9 × 160ms | 360ms | 480ms | 3.160ms |

Ilumia cho cảm giác gần đồng thời: 10 pháp trận vàng giáng xuống với độ lệch rất ngắn. Evita tạo một lõi tím ở giữa rồi lần lượt phóng Ma vật tới từng slot. Cả hai dùng cùng đội hình và cùng cấu trúc slot.

## 3. Nguyên tắc bắt buộc

- Tổng thời lượng mỗi preset không quá khoảng 4 giây.
- Luôn có nút “Bỏ qua” khi đang chạy. Bỏ qua chỉ kết thúc phần nhìn và đưa focus về vùng kết quả.
- Với `prefers-reduced-motion: reduce`, hiện kết quả ngay, không vận chiêu, không chờ timer.
- Animation không chặn dữ liệu hoặc thao tác nghiệp vụ. Nó chỉ chạy sau khi kết quả hợp lệ đã tồn tại.
- Không gọi mutation, không chia lại đội, không sửa authoritative state và không dùng kết quả animation để quyết định đội.
- Chỉ animate `transform` và `opacity`; bố cục có kích thước ổn định để tránh giật trang.
- Vùng kết quả có `aria-live` thông báo bắt đầu, hoàn tất hoặc bỏ qua. Phần hiệu ứng trang trí ẩn khỏi accessibility tree.

## 4. Tài sản và bản quyền

- Hiệu ứng được tự vẽ bằng CSS hoặc SVG hình học đơn giản.
- Không dùng artwork, icon kỹ năng, model, animation, video hay âm thanh chính thức của game.
- “Ilumia” và “Evita” chỉ xuất hiện dưới dạng chữ để mô tả preset tham chiếu.
- Demo không phát âm thanh. Nếu bổ sung âm thanh tự sản xuất sau này, phải mặc định tắt và có điều khiển riêng.

## 5. Demo kỹ thuật

- Component: `src/components/domain/ultimate-split/UltimateSplitDemo.tsx`, default export, nhận `className?` và `autoplay?`.
- Kế hoạch thuần: `ultimatePlan.ts`. Danh sách 10 người cố định được chia thật bằng `splitOptimal5v5`, mode `tier`, `DEFAULT_TIER_SCORES` và RNG có seed.
- URL quay tự động: `/gioi-thieu?ultimate=ilumia&autoplay=1` hoặc `/gioi-thieu?ultimate=evita&autoplay=1`.
- `autoplay=1` chỉ phục vụ quay demo. Trải nghiệm thường phải đợi người dùng bấm “Tung chiêu”.

## 6. Đề xuất tích hợp sau

- **Quick Team:** sau khi `generate()` trả kết quả, mở lớp reveal ngay trong vùng kết quả. Khi bỏ qua hoặc xong thì giữ nguyên các nút đổi chỗ, chia sẻ và chia lại.
- **Phòng:** bọc snapshot đội hình authoritative đã lưu. Khóa phát theo receipt/version tương tự `TeamReveal`, tránh phát lại khi reconnect.
- **Chế độ trình chiếu:** dùng cùng preset trong layout toàn màn hình, chữ lớn hơn nhưng chung `ultimatePlan`; không tạo thuật toán chia đội thứ hai.
- Nên lưu lựa chọn preset theo thiết bị, còn quyền bật/tắt trình diễn thuộc người chủ trì. Người xem vẫn có quyền giảm chuyển động cục bộ.

Preset tương lai có thể tham chiếu **Krixi - Bão lá**, **Tulen - Lôi điểu**, **Lorion - Hắc vực** hoặc **D'Arcy - Ma trận thứ nguyên**. Mỗi preset mới phải giữ cùng hợp đồng pha, thời lượng và reduced motion, không sao chép hình ảnh chính thức.

## 7. Rủi ro và accessibility

- Nhiều glow, blur hoặc phần tử cùng lúc có thể tốn GPU trên máy yếu. Giới hạn số lớp, ưu tiên transform/opacity và đo trên mobile thật.
- Chớp sáng mạnh có thể gây khó chịu. Không dùng flash trắng toàn màn hình, không đổi sáng tối nhanh quá ba lần mỗi giây.
- Màu đội không được là tín hiệu duy nhất: luôn có nhãn “Đội Xanh”, “Đội Đỏ”, số slot và tên.
- Tên dài phải xuống dòng, không ép hai cột tràn ngang ở 390px.
- Focus không được rơi về `body` khi nút “Bỏ qua” biến mất.
- Cần kiểm thử screen reader, keyboard, 390/768/1280/1440, reduced motion và hiệu năng trước khi tích hợp sản phẩm.

Đây là đề xuất trải nghiệm và proof of concept, chưa phải cam kết tích hợp hoặc acceptance cho Quick Team, Phòng hay hosted Preview/Production.
