# ENTRY_TASKS — Đường vào cho người mới và tiện ích trận đấu

Linear: HUY-100 (cha), HUY-101 đến HUY-109, HUY-113 đến HUY-116, HUY-119 đến HUY-131. File riêng để không đụng `TASKS.md`, `HANDOFF.md`, `WORKLOG.md`, `BUGS.md` mà nhánh Bách khoa (HUY-99) đang sửa.

- Web: nhánh `suThyyy/entry-and-match-tools`, tách từ `origin/dev` 25c0961, đã ghép `origin/dev` ff94057 (PR #52, xử thua) ở 35b124b.
- Backend: nhánh `suThyyy/guest-invite-rpc` trong repo `customAOV`, commit 9333e5e (`_31`), fb082f8 (`_32`), c02199e đổi số từ 29, 30 vì nhánh ảnh đại diện đã dùng. PR customAOV #34.
- Cập nhật: 25/12/2026. Đã merge vào `dev` (PR #55, customAOV #34). Chưa lên `main`, chưa apply migration `_31`, `_32`. Sửa đổi tướng (HUY-122): nhánh `fix/host-hero-swap`.

## Task

| Issue | Việc | Commit | Trạng thái | Còn lại |
|---|---|---|---|---|
| HUY-101 | Khách mở link mời thấy phòng trước khi đăng nhập | ac8a5d2, ed90e1f | `[~]` review | Thử với Supabase thật sau khi apply `_31` |
| HUY-102 | Migration `_31`: khách xem tóm tắt phòng bằng mã mời | 9333e5e (backend) | `[~]` review | Owner chạy trong SQL Editor, rồi chạy postflight |
| HUY-103 | Quên mật khẩu, đăng nhập Google | a92dcad | `[~]` review | Thư thật, Google thật, Redirect URLs |
| HUY-104 | Thẻ xem trước khi gửi link | 5319db7 | `[~]` review | Xem trên Zalo, Facebook sau khi deploy |
| HUY-105 | Bỏ số liệu mẫu ở trang chủ | a92dcad, ac2d689 | `[x]` xong | |
| HUY-106 | Cấm chọn quốc tế trong Quick Pick | 296b976 | `[x]` xong | Owner xác nhận ván 7 của BO7 bỏ giới hạn (25/12/2026) |
| HUY-107 | Ảnh kết quả trận để chia sẻ, cả ván cũ trong Lịch sử ván | e4fffb1, 54f64f8, e75a873 | `[~]` review | Bảng chia sẻ trên điện thoại thật |
| HUY-108 | Sửa giao diện trang cộng đồng, nhãn tiếng Việt | 7e042ee | `[x]` xong | |
| HUY-109 | Ghép, chạy đủ kiểm tra, nghiệm thu | a7f024b, 5ae1d66, 13345db | `[~]` đang làm | Owner bấm thử, duyệt push và PR |
| HUY-113 | Hai đội không chọn trùng tướng (Nghiêm túc và giải) | dbf8527 | `[x]` xong | |
| HUY-114 | Migration `_32`: lưu bên xanh của từng ván giải | fb082f8 (backend) | `[~]` review | Owner chạy trong SQL Editor, rồi chạy postflight |
| HUY-115 | Phòng giải: đổi bên, hiện đội chọn trước | bea0b1b, 0ee9e18 | `[~]` review | Thử với Supabase thật sau khi apply `_32` |
| HUY-116 | Tướng đã dùng theo ván, tab Tất cả, chốt đội hình | f479336, 38bd46b | `[~]` review | Owner bấm thử |
| HUY-119 | Cấm chọn trực tiếp cho host bình luận (cha của 120 đến 124) | | `[~]` đang làm | Owner bấm thử |
| HUY-120 | Màn trình chiếu tự chuyển cảnh | bec608d, 348c92c | `[~]` review | Owner bấm thử |
| HUY-121 | Luật lượt và bốn chế độ | ac07b36 | `[x]` xong | Owner xác nhận thứ tự lượt `Chuẩn giải` (25/12/2026) |
| HUY-122 | Bảng cấm chọn theo lượt cho host | 348c92c, 8744889, ec81dbb | `[~]` review | Owner bấm thử |
| HUY-123 | Cảnh cấm chọn xếp dọc trên trình chiếu | bec608d | `[~]` review | Owner xem |
| HUY-124 | Đội trưởng tự cấm chọn, người xem thấy trong phòng | | `[ ]` chưa duyệt | Cần phần máy chủ |
| HUY-126 | Hai luồng live tách riêng (cha của 128, 129) | | `[ ]` chưa duyệt | |
| HUY-127 | Chế độ đơn giản và chuyên nghiệp cho cả web | | `[ ]` chưa duyệt | Owner duyệt bảng trong issue |
| HUY-128 | Live trên kênh khác qua OBS | | `[ ]` chưa duyệt | |
| HUY-129 | Live ngay trên web | | hủy | Owner bỏ (25/12/2026) |
| HUY-130 | Điều khiển trình chiếu trong phòng, bỏ qua giới thiệu lane, màn tạm nghỉ | baf4df0 | `[~]` review | Owner bấm thử, thử trong OBS Studio |
| HUY-131 | Đổi bên và chọn đội đi trước ở phòng thường | f1bea59 | `[~]` review | Owner bấm thử |

## Kiểm tra (25/12/2026, trên bản ghép với `feat/wiki-tier-list` 5b57f2e)

- Ghép không xung đột, không file nào bị cả hai nhánh sửa.
- Typecheck sạch, lint 0 lỗi và 2 warning cũ, build Mock và build Supabase đạt.
- Unit test: 969/969 trong 94 file (gồm test của Bách khoa).
- Trình duyệt ở Mock và backend giả: `e2e-entry` 296/296 ở 390 và 1280, chạy thêm 768 và 1440 cũng đạt, `e2e-auth`, `e2e-invite`, `e2e-roles` 96, `e2e-quick-pick` 7/7, `e2e-quick-pick-cup`, `e2e-community` 26, `e2e-wiki` 105.
- Backend trên Postgres tạm: `npm test` 47/47, `test:guest-invite-preview` 211, `test:room-flow` 106, `test:room-discovery` đạt.
- Chưa kiểm được: các mục ở cột "Còn lại".

Chạy lại sau HUY-113 đến HUY-116: unit test 985/985 trong 96 file, `e2e-quick-pick` 7/7, `e2e-quick-pick-cup` 9 luồng, typecheck sạch, lint 0 lỗi. Backend: `test:game-sides` 47, `test:community` 139, `test:room-modes` 203, `test:room-flow` 106, `test:release-24-26` 18, `test:platform-admin` 506, `test:guest-invite-preview` 211, `test:room-discovery`, `test:broadcast-v2` đạt. `e2e-entry` 296/296 và build Supabase chạy trước HUY-116. Ghép với `feat/wiki-tier-list` không xung đột, không file nào bị cả hai nhánh sửa.

`e2e-room-flow`, `e2e-quick-team`, `e2e-room-modes-v2` không đạt. Chạy trên đúng `dev` 25c0961 cũng dừng ở cùng chỗ: script cũ hơn giao diện, không do đợt này. Theo dõi ở HUY-111.

### Sau HUY-131 (25/12/2026)

- Unit test 1082/1082 trong 104 file, typecheck sạch, lint 0 lỗi và 2 warning cũ, build Mock và build Supabase đạt.
- Trình duyệt: `e2e-live-draft` ba luồng, `e2e-quick-pick` 7/7, `e2e-quick-pick-cup` 9 luồng, `e2e-entry` 296/296.

### Sau khi ghép `dev` và thêm HUY-130 (25/12/2026)

- Unit test 1079/1079 trong 104 file, typecheck sạch, lint 0 lỗi và 2 warning cũ, build Mock và build Supabase đạt.
- Trình duyệt: `e2e-live-draft` ba luồng (`room`, `cup`, `remote` mới), `e2e-quick-pick` 7/7, `e2e-quick-pick-cup` 9 luồng, `e2e-entry` 296/296. Sau các lượt đủ bộ chỉ đổi CSS thanh điều khiển, đã chạy lại `cup`, `remote`, `e2e-entry` và 58 test của `presentation`.
- Ghép với `feat/wiki-tier-list` không xung đột.
- Chưa kiểm: OBS Studio, Supabase thật.

### Sau khi thêm xóa, đổi tướng và cấm lại (25/12/2026)

- Unit test 1043/1043 trong 101 file, typecheck sạch, lint 0 lỗi và 2 warning cũ, build Mock và build Supabase đạt.
- Trình duyệt: `e2e-live-draft` (thêm xóa, đổi, hoàn tác, cấm lại, đổi khi đã chốt; cả phòng thường và phòng giải), `e2e-quick-pick` 7/7, `e2e-quick-pick-cup` 9 luồng đều đạt.

### Sau HUY-120 đến HUY-123 (25/12/2026)

- Unit test 1035/1035 trong 101 file, typecheck sạch, lint 0 lỗi và 2 warning cũ, build Mock và build Supabase đạt. Sau bản sửa 8744889 chỉ chạy lại 87 test của `live-draft` và `quick-pick`, typecheck, build Mock.
- Trình duyệt: `e2e-live-draft` (mới) đạt ở phòng thường và phòng giải, `e2e-quick-pick` 7/7, `e2e-quick-pick-cup` 9 luồng, `e2e-entry` 296/296.
- `e2e-quick-pick-cup` chạy trước 8744889 (chỉ đổi CSS thanh chế độ trên điện thoại).
- Ghép với `feat/wiki-tier-list` không xung đột. Ghép với `origin/dev` ff94057 (PR #52, xử thua) **xung đột ở** `competition/Room.tsx` và `RoomResultBoard.tsx`, chưa ghép.
- Chưa kiểm: cửa sổ trình chiếu trong OBS Studio, Supabase thật.

## Quyết định còn hiệu lực

- Cấm chọn theo lượt chạy trên máy host, lượt cấm không lưu lên máy chủ. Mặc định là `Nhanh`, giữ nguyên Quick Pick cũ.
- Xóa một lượt thì chỉ lượt đó mở lại, các lượt sau giữ nguyên. Hoàn tác được mọi thao tác, kể cả sau khi tải lại trang.
- Đổi tướng giữa đồng đội: đường đi theo tướng, trừ khi có người đang đúng đường quen từ ván trước thì cả hai giữ đường.
- Đã chốt đội hình thì chỉ còn đổi tướng; muốn xóa hoặc cấm lại phải bấm `Sửa đội hình`, tránh mở lại lượt khi đang lên hình.
- Đồng hồ mỗi lượt chỉ để hiển thị, hết giờ không tự chọn thay host.
- Màn trình chiếu tự chuyển cảnh theo bước của trận, bấm tay vẫn được, phím A để tắt.
- Phòng thường: `Đổi bên` đảo nguyên hai đội, chỉ có trước khi loạt có tỉ số, vì tỉ số gắn với Đội Xanh và Đội Đỏ. Sau đó host chọn đội `Đi trước` ở bước cấm chọn theo lượt; lựa chọn này chỉ nằm trên máy host.
- Phòng giải: máy chủ có `_32` thì dùng `Đổi bên`, chưa có thì hiện `Đi trước`. Không hiện cả hai.
- Web không biết lúc nào game bị pause: host bấm `Tạm nghỉ` (hoặc phím P). Đang nghỉ thì trận sang bước mới vẫn giữ màn nghỉ, bấm `Tiếp tục` mới vào cảnh mới; cảnh cũ chạy tiếp đúng chỗ đã dừng.
- Bấm vào màn hình hoặc phím mũi tên lúc đang nghỉ không thoát nghỉ, chỉ nút hoặc phím chọn cảnh mới thoát.
- Mức giới thiệu lane nhớ theo trình duyệt, áp dụng từ lần chiếu kế tiếp; riêng `Tắt` cắt luôn đoạn đang chạy.
- Khách ở `/rooms/<id>` chỉ thấy lời mời đăng nhập, vì link này không có mã mời. Thông tin phòng chỉ hiện qua `/join/<mã>`.
- Nút Google chỉ hiện khi Supabase Auth báo đã bật Google. Tắt đăng ký ở Super Admin cũng chặn tài khoản Google mới.
- Chỉ tab mở link trong thư mới được form đặt mật khẩu mới. Tài khoản có hai lớp phải nhập mã trước khi đổi.
- Cấm chọn quốc tế: đội không dùng lại tướng của chính mình trong loạt, ván 7 của BO7 về luật thường. Công tắc lưu trên máy chủ phòng, không cần migration.
- Chọn tướng chỉ là lấy tướng về cho đội. Ai cầm tướng nào do một mình host xếp lại, người chơi không thao tác gì trên web (Owner, 25/12/2026).
- Trùng tướng giữa hai đội chỉ chặn ở giao diện: phòng Nghiêm túc và mọi phòng giải; Vui vẻ giữ như cũ. Khai sẵn bị trùng thì chỉ cảnh báo.
- `a`/`b` luôn là đội. Đổi bên chỉ ghi đội nào ở bên xanh của ván đó, không đổi tỉ số. Chưa có `_32` thì ẩn nút Đổi bên, đội `a` ở bên xanh.
- Chốt đội hình chỉ là bước kiểm tra trên màn hình chủ phòng, tướng vẫn tự lưu từng lượt. Không khai tướng vẫn nhập được kết quả.
- Tướng đã dùng không tô mỗi ván một màu: xanh, đỏ là màu đội, vàng là màu nút.
- Ảnh kết quả không có mã mời, mã trận, ID phòng trong game, UID.

## Lỗi đã sửa đáng nhớ

- **Đổi tướng đọc như phải chờ người chơi xác nhận** (Owner báo, HUY-122): bấm ⇄ thì màn hình ghi "Đang giữ… Bấm đồng đội muốn đổi tướng". Thao tác luôn là của host, nhưng câu chữ làm hiểu là người chơi phải bấm. Giờ hỏi "Ai cầm {tướng}?", bấm tên là đổi ngay, hoặc kéo thẻ thả sang đồng đội; dùng được lúc đang cấm chọn, sau khi xong và sau khi chốt. Câu chữ ở màn host phải nói rõ host làm gì.
- **Ảnh kết quả ghi sai đội thắng khi bị xử thua** (do ghép `dev`): ảnh đọc số ván thắng thật thay vì tỉ số chính thức. Mọi chỗ hiện tỉ số loạt phải dùng `officialScore`.
- **CSS trang giải đè lên thanh điều khiển**: `.cup button`, `.cup p` mạnh hơn một class đơn. Component dùng ở cả phòng thường và phòng giải phải có tiền tố lớp cha và được xem ảnh ở cả hai nơi.
- **Chức năng có mà host không thấy** (Owner báo): bản đầu chỉ có `Hoàn tác` lượt cuối, đổi tướng phải tự đoán là bấm vào thẻ, đi hết lượt thì không đổi hay sửa ô cấm được. Trước khi báo xong một màn thao tác, rà từng thao tác theo ba câu: bấm sai thì sửa ở đâu, có nút nhìn thấy không, sau bước kế tiếp còn sửa được không.
- **Thanh chế độ đẩy bảng chọn tướng khỏi màn hình điện thoại** (do HUY-122): cao 169px ở 390. Sửa ở 8744889 còn 66px. Thêm gì phía trên Quick Pick thì chạy `e2e-quick-pick` luồng F.
- **Dấu chốt đội hình của ván trước lọt sang ván mới**: màn trình chiếu nhảy thẳng sang cảnh đội hình. Dấu chốt giờ gắn với mã ván.
- **Hộp thoại không giữ focus** (có từ trước): `Modal.tsx` khai `aria-modal` nhưng Tab chạy ra trang phía sau. Sửa ở 5ae1d66, có unit test và e2e.
- **Nút Chia sẻ ảnh khó thấy và không tải ảnh trên máy tính** (Owner báo): nút nằm dưới mép màn hình; Chrome và Edge trên Windows cũng có `navigator.share` nên mở bảng chia sẻ thay vì tải file. Sửa ở 54f64f8: nút nằm trong thẻ Chiến thắng, chỉ thiết bị cảm ứng mới dùng bảng chia sẻ.
- **Màn trình chiếu mất phím đầu tiên** (có từ trước): thanh nút ẩn sau 2 giây, phím kế tiếp làm React vẽ lại và gỡ đúng listener đang chờ nhận phím đó. Listener trên window phải gắn một lần và đọc hàm mới nhất qua ref.
- **Chọn một tướng là danh sách nhảy về đầu** (Owner báo): mỗi lượt chọn đều đặt lại tab và vị trí cuộn. Giờ chỉ về đầu khi danh sách thật sự đổi.
- **Câu chữ trang chủ hứa quá quyền**: worker viết "Tạo nhóm chơi riêng", trong khi chỉ admin được tạo. Sửa ở ac2d689. Khi review câu chữ, đối chiếu với quyền thật.
- **e2e chạy trên dev server bị ngắt** khi file cấu hình đổi. Chạy trên bản build với `vite preview`.
