# UI-D02 — Phản biện luồng Hẹn kèo → Phòng tự mở & Đổi kiểu đấu

> Giữ bất biến `BR-03` (khóa đội hình sau `START`) và `BR-11` (kết quả ván đã xác nhận là bất biến). Mọi đề xuất cần API/DB mới đều gắn **[Cần backend mới]**. Nguyên tắc chung: luật nào người chơi không cần nhớ thì máy tự xếp và chỉ hiện lựa chọn hợp lệ.

## 1. Phản biện mục A–G

### A. Kèo = Phòng ở hai thời điểm, bỏ tab Phòng — **Đồng ý hướng cốt lõi, sửa 2 điểm**
- **Bỏ tab Phòng là đúng:** Gộp vòng đời `Hẹn trước → Phòng đã mở → Đang đánh → Đã chơi / Không thành` giữ trang cộng đồng ở đúng 4 tab hiện tại (`Lịch kèo / Xếp hạng / Thành viên / Bảng tin`) và dẹp hẳn câu hỏi "Kèo khác gì Phòng?".
- **Gộp nút mở kèo:** Trên thanh `Lịch kèo`, chỉ đặt **1 nút `+ Tạo kèo`** (bên trong chọn nhanh `Mở ngay | Hẹn giờ`) thay vì nhồi 2 nút cạnh nhau gây chật 390px và nhân đôi khái niệm.
- **Hai kèo trùng giờ:** Không cấm trùng giờ (hội 50+ người tối cuối tuần hay tách 2 phòng Vui vẻ + Tryhard), chỉ cảnh báo nhẹ trong form nếu trùng khung ±30 phút. Sửa giả định `1 activeRoom/hội` trong `community.html`: **mọi kèo đang `Phòng đã mở` hoặc `Đang đánh` đều nổi lên đầu tab `Lịch kèo`**; thanh xanh đầu trang ở các tab khác hiện `2 phòng đang mở · Xem lịch kèo` nếu có từ 2 phòng. **[Cần backend mới]:** 1-1 `community_events.room_id` hỗ trợ nhiều phòng song song.

### B. Tự mở trước 15 phút (lazy creation) — **Đồng ý cơ chế, thêm 2 van an toàn**
- **Mốc 15 phút hợp lý** với thói quen Liên Quân VN (vào sớm gọi mic, mở sảnh game), và tạo lười khi người đầu tiên bấm vào tránh cron. Tuy nhiên, nếu anh em tụ đủ từ `T−25p`, quản lý vẫn cần lối **`Mở phòng sớm`** (trong menu `⋯` của thẻ kèo) để không bị máy nhốt ngoài cửa.
- **Chủ hội muốn tắt tự mở:** Không đặt công tắc rườm rà trên từng kèo bắt chủ hội chọn lại mỗi lần hẹn. Đặt **1 tùy chọn duy nhất trong `Thiết lập hội`**: *"Tự mở phòng trước giờ hẹn 15 phút"* (mặc định **Bật**). Hội streamer muốn lên live mới mở thì tắt một lần dùng mãi; còn kèo lẻ bị hủy thì bấm `Hủy kèo` là không tự mở.
- **[Cần backend mới]:** RPC `enter_event_room(event_id)` idempotent có lock theo `event_id` (tránh 5 người bấm cùng giây sinh 5 phòng) và cho thành viên thường kích hoạt tạo phòng nhưng vẫn gán `host_user_id = người hẹn kèo` (không phá `BR-14`).

### C. Vào phòng = điểm danh, giữ suất tới T+5 phút — **Đồng ý bỏ tick tay, PHẢN ĐỐI giữ suất cứng**
- **Bỏ bảng tick tay (`openCheckinDialog`) là nâng cấp lớn.** Nhưng nếu **khóa cứng suất giữ chỗ tới `T+5p` sẽ gây chờ vô ích**: 19:58 đã có 10 người có mặt (9 người báo danh + 1 dự bị), còn ông suất #4 nhắn Zalo *"bận rồi đánh trước đi"*, mà máy bắt cả 10 người ngồi đợi tới 20:05 mới cho chia đội là hỏng trải nghiệm.
- **Phương án — Giữ suất mềm + quản lý chốt sớm:**
  - Mốc **5 phút là vừa đủ** để mở app/vào sảnh. Từ `T−15p` đến `T+5p`, người đã báo danh 1–10 chưa vào hiện mờ ở cuối khung 10 suất (*"Chưa vào · giữ tới 20:05"*).
  - Nếu **đã đủ 10 người CÓ MẶT**, hiện 1 dòng gọn cho quản lý: *"Đủ 10 người có mặt (1 người báo danh chưa vào)"* kèm nút **`Chia luôn với người có mặt`** — chốt sớm được ngay mà không cần chờ hết 5 phút.
  - Quá `T+5p`, suất chưa vào tự nhả; máy tự xếp 10 suất đầu theo đúng 4 tầng ưu tiên của Lead (**báo danh 1–10 → báo danh 11+ → dự bị → vào tự do**, theo thứ tự có mặt trong từng nhóm). Người chơi **không phải nhớ 4 tầng luật này** — chỉ thấy vị trí `#N` của mình; người tới trễ vào hàng chờ bình thường.
- **Ranh giới bấm nhầm:** Thành viên đã báo danh bấm `Vào phòng` → vào thẳng và tính có mặt (1 chạm, bỏ màn xem trước thừa). Người chưa báo danh bấm `Vào hàng chờ` (nghe rõ ý định tham gia; ai chỉ muốn ngó thì xem danh sách trên thẻ kèo hoặc bấm `Rời phòng` bên trong). **[Cần backend mới]:** Trạng thái `rsvp_status + checked_in_at` và ưu tiên 10 suất có chốt sớm.

### D. Người điều hành & Nhận điều hành — **Đồng ý, bổ sung lối thoát cho hội chỉ có 1 chủ**
- Giữ quy tắc: người hẹn kèo là điều hành mặc định; quản trị viên khác vào trước thấy nút **`Nhận điều hành`** (có xác nhận ngắn để tránh tranh quyền) và thông báo cả phòng biết ai đang cầm. Khi chưa có ai điều hành, hiện rõ *"Đang chờ Linh hoặc quản trị viên vào để chia đội"*.
- **Lỗ hổng thực tế:** Nhiều hội bạn bè chỉ có đúng 1 Chủ hội (không có Quản trị viên). Chủ bận đột xuất là cả 10 người kẹt cứng. **Bổ sung:** Trong form `Hẹn kèo / Sửa kèo`, cho phép chọn tùy chọn **`Người cầm kèo`** là bất kỳ thành viên nào (chỉ có quyền điều hành riêng phòng đó, không phải nâng lên Admin hội). **[Cần backend mới]:** RPC `claim_room_host(room_id)` kiểm tra vai trò hội hoặc `delegated_host_id` của kèo.

### E. Thiếu người & mốc 60 phút "Không thành" — **Đồng ý, sửa 2 mép của mốc 60 phút**
- **Đồng ý** hiển thị `Thiếu N` + nút **`Gọi thêm người`** (chép mẫu tin kèm sĩ số và link vào phòng cho Zalo/Discord) + nút **`Thêm khách`** cạnh nhau.
- **Mốc 60 phút:** Chấp nhận làm mặc định, nhưng (1) phút 50 hiện nhắc nhẹ trong phòng kèm nút **`Gia hạn +30 phút`** cho quản lý (tránh đang gom 9/10 bị đóng ngang), và (2) nếu quá `T+60p` mà **chưa ai từng bấm mở phòng**, thẻ kèo cũng tự chuyển thành **`Không thành`** để không treo mãi ở tab `Sắp tới`. Kèo `Không thành` hiển thị gọn 1 dòng mờ trong `Đã chơi` và không cộng vào chỉ số `kèo tháng này`. **[Cần backend mới]:** Tự hết hạn lazy khi đọc kèo/phòng + gia hạn phòng chưa có ván.

### F. "Kết thúc buổi" & tự vào Đã chơi / Xếp hạng — **Đồng ý chữ, bổ sung tự đóng khi quên**
- Đổi `Đóng phòng` → **`Kết thúc buổi`** rất tự nhiên; đặt thêm nút phụ nhẹ **`Kết thúc buổi`** ngay bước `3. Kết quả` (thay vì giấu kín trong `Thông tin phòng`).
- **Phản biện quên đóng phòng:** 90% chủ hội đánh xong ván cuối lúc đêm muộn sẽ thoát app đi ngủ. Nếu đợi bấm `Kết thúc buổi` mới đổ điểm thì `Xếp hạng` bị kẹt và kèo treo xanh tới sáng. **Sửa:** (1) Mỗi ván ngay sau khi **`Xác nhận kết quả`** tự cập nhật luôn vào `Đã chơi` và `Xếp hạng`; (2) Phòng rảnh (không `IN_GAME`) quá **2 giờ** sau ván cuối → tự động `Kết thúc buổi`; nếu kẹt `IN_GAME` quá **3 giờ** → hiện nhắc trên thẻ kèo cho quản lý nhập kết quả hoặc hủy ván dở. **[Cần backend mới]:** Ghi nhận `Xếp hạng` ngay tại `confirm_game_result_v2` + auto-close phòng rảnh.

### G. Kiểu đấu "Từng ván" vs BO3/5/7 & đổi giữa các ván — **Đồng ý đổi tên & Dừng loạt, PHẢN ĐỐI nâng BO sau khi đã thắng**
- **Đổi "Thường" → "Từng ván" rất tốt:** Giải quyết dứt điểm việc Owner không hiểu "Thường" là gì. Khi hẹn kèo chỉ cần chọn 1 hàng pill gọn: `Từng ván` (mặc định) | `BO3` | `BO5` | `BO7`; trong phòng, trước ván 1 của mỗi lượt mới đều đổi tự do giữa 4 lựa chọn này (`Từng ván → BO` luôn bắt đầu `0–0`, không tính ngược ván cũ).
- **Nâng BO giữa chừng (`1–0`, `1–1` của BO3 → BO5/BO7): Đồng ý.** Chỉ hiện nút **`Nâng BO`** với các mốc cao hơn (`BO5`, `BO7`) nên người dùng không cần học luật "không được hạ".
- **PHẢN ĐỐI "Đánh tiếp thành BO5" sau khi BO3 đã chốt 2–1:** Đội thắng 2–1 đã chính thức thắng kèo (có thể đã chốt kèo nước hoặc có người rời phòng). Mở ngược loạt đã xong thành BO5 làm đội thắng bị tước kết quả chung cuộc, rất dễ cãi nhau và phá tính sạch của lịch sử. **Phương án:** Đã chạm mốc thắng (`2–1`) thì loạt **khóa xong hẳn**; thanh hành động chỉ có **`Lượt mới`** (`0–0`, chọn lại `Từng ván` hoặc `BO3/5/7`) và **`Kết thúc buổi`**. *(Chỉ khi Owner cực kỳ muốn chiều kèo cay cú mới giấu `Nâng lên BO5` vào menu `⋮` kèm cảnh báo hỏi ý kiến đội thắng).*
- **Đổi người giữa BO khi có hàng chờ:** `BR-07` đã cho đổi người giữa các ván BO và tỷ số tính theo **phe Xanh–Đỏ** (sửa câu mô tả cũ sai luật trong `community.html`: *"Giữ nguyên đội hình xuyên suốt loạt"*). **Hai điều chỉnh UI bắt buộc:** (1) Giữa các ván của 1 loạt BO, **ẩn nút `Chia lại` toàn bộ 10 người** (chỉ giữ `Đổi` từng người để thay người bận — tránh xáo trộn Xanh/Đỏ làm tỷ số `1–1` mất nghĩa); (2) Thẻ `Bạn` của người ở hàng chờ ghi rõ *"Đang loạt BO5 (1–1) · Bạn vào khi xong loạt hoặc có người nghỉ"*. Xếp hạng cá nhân tính theo từng ván từ `game_players` nên công bằng cho người vào thay.
- **`Dừng loạt`:** **Đồng ý hoàn toàn** — mở cả ở bước `3. Kết quả` và bước `1. Chia đội` của ván tiếp theo (khi thiếu người do có bạn về), ghi loạt **`Dở dang (1–1)`**, giữ nguyên mọi ván đã xác nhận và mở khóa `Kết thúc buổi` / `Lượt mới`. **[Cần backend mới]:** Tách kiểu đấu xuống cấp lượt `room_series`, thêm `upgrade_series_best_of_v2` và `abort_series_v2`.

## 2. Xử lý người đang trong trận ở phòng khác
- Một tài khoản **không thể nằm trong 10 suất `IN_GAME` của 2 phòng cùng lúc**, nhưng **vẫn được vào Hàng chờ** của phòng thứ 2 để đánh xong phòng 1 sang tiếp.
- Khi quản lý tìm thêm người hoặc kiểm tra đội hình trước `START`, ai đang `IN_GAME` ở phòng khác hiện nhãn vàng **`Đang đấu phòng khác`**: không cho đưa vào 10 suất chính (tự xếp xuống hàng chờ hoặc báo đổi người trước khi `START`). **[Cần backend mới]:** Kiểm tra active `IN_GAME` xuyên phòng theo `user_id`.

## 3. Bảng trạng thái thẻ kèo theo vai (mỗi ô đúng MỘT nút chính)

| Trạng thái thẻ kèo | Quản lý | Đã báo danh *(đi / dự bị)* | Chưa báo danh |
| --- | --- | --- | --- |
| **Hẹn trước** *(trước T−15p)* | **Gọi anh em** *(chép link; phụ: Báo danh / Mở sớm)* | **Xem danh sách** *(nhãn `Suất #N` / `Dự bị`; phụ: Đổi ý)* | **Báo danh** *(phụ: Dự bị nếu thiếu)* |
| **Phòng đã mở** *(T−15p, gom/chia)* | **Vào điều hành** *(hoặc **Nhận điều hành** nếu trống host)* | **Vào phòng** *(1 chạm tự điểm danh có mặt)* | **Vào hàng chờ** *(xếp sau nhóm đã báo danh)* |
| **Đang đánh** *(hiện Ván N / tỷ số)* | **Vào phòng** *(sửa Đường–Tướng / nhập kết quả)* | **Vào phòng** *(xem vị trí & đội hình)* | **Xem phòng** *(vào hàng chờ ván sau bên trong)* |
| **Đã chơi** *(mục Đã chơi)* | **Xem các ván** *(mở rộng lịch sử, không nút vàng)* | **Xem các ván** | **Xem các ván** |
| **Không thành** *(>60p không đánh)* | **Hẹn lại kèo** *(nhân bản nhanh sang giờ mới)* | **Xem chi tiết** *(1 dòng gọn mờ)* | **Xem chi tiết** *(1 dòng gọn mờ)* |

## 4. Năm tình huống chúng ta đang bỏ sót
1. **Remake / hủy ván sau khi đã `START`:** Vào sảnh Liên Quân bị lỗi mạng hoặc có người AFK phút 2 không có thắng/thua → hiện không thể thoát `IN_GAME` mà không bịa kết quả. Cần **`Hủy ván (không tính điểm)`** trong menu `⋮` (có xác nhận, lưu vết `cancelled`, quay về `Chia đội` — vẫn giữ bất biến ván đã xác nhận). **[Cần backend mới]**
2. **Bấm `Vào phòng` rồi AFK/ngủ quên nhưng vẫn mất mạng khi chuyển app:** Không được dùng trạng thái mất WebSocket để tự đá người (vì sang app Liên Quân là trình duyệt nền bị ngắt). Thay vào đó, cần nút 1 chạm **`Đẩy xuống hàng chờ`** trên từng người ở bước `Chia đội` (hiện `BR-08` chỉ có Swap cần sẵn người chờ và `BR-09` Kick đuổi hẳn). **[Cần backend mới]**
3. **Bắt buộc `Match ID` 12 số ở kèo hội vui vẻ:** Ép chủ hội gõ mã trận sau mỗi ván thường khiến họ gõ bừa `1111` cho qua màn. Nên cho `Match ID` là **tùy chọn** ở phòng cộng đồng (vẫn giữ khóa bất biến kết quả sau xác nhận `BR-11`). **[Cần backend mới]**
4. **Kèo lặp hằng tuần (`recurring`):** Cần tự sinh kỳ tuần sau (danh sách báo danh trống) ngay khi kỳ hiện tại mở phòng hoặc kết thúc, để anh em đánh xong tối nay bấm `Báo danh` luôn cho tuần tới. **[Cần backend mới]**
5. **Báo danh rồi bùng kèo lặp lại (`no-show`):** Không cần phạt tự động gây nặng nề, chỉ ghi thụ động `Vắng N kèo gần đây` trong hồ sơ nội bộ (chỉ quản lý thấy) để chủ hội biết đường chốt sớm khi người đó chưa vào. **[Cần backend mới]**

## 5. Phản đối mạnh nhất
1. **Giữ suất cứng tới `T+5p` (Mục C):** Bắt 10 người đã có mặt ngồi chờ 1 người báo danh bận việc là gây ức chế trực tiếp — bắt buộc cho quản lý nút **`Chia luôn với người có mặt`**.
2. **Mở ngược BO3 đã chốt 2–1 thành BO5 (Mục G):** Tước chiến thắng chung cuộc của đội thắng dễ gây cãi vã và làm rối lịch sử; chỉ nên cho nâng BO khi loạt **chưa kết thúc** (`1–0`, `1–1`).
3. **Thiếu van thoát cho 3 cảnh đời thực:** Hội chỉ có 1 chủ vắng mặt (cần `Người cầm kèo` ở D), chủ quên bấm `Kết thúc buổi` (cần tự cộng xếp hạng & tự đóng sau 2 giờ ở F), và ván remake sau `START` (cần `Hủy ván không tính điểm`).
