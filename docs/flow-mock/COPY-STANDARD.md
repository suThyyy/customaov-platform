# Chuẩn câu chữ giao diện — Mock luồng CustomAOV

> Tài liệu chuẩn hóa toàn bộ câu chữ hiển thị (UI copy) cho bộ mock tĩnh tại `docs/flow-mock/` (`index.html`, `quick.html`, `room.html`, `community.html`, `kit.js`, `event-demo.js`), đối chiếu với app thật `base-frontend-web/src`, các hệ thống thiết kế chuẩn ngành và sản phẩm tiếng Việt phổ biến.
>
> Nguyên tắc nền: giữ nguyên luồng, quy tắc nghiệp vụ, màu sắc, font chữ và không dùng menu `⋯`. Mọi nhãn mới phải đọc lên tự nhiên như cách game thủ Việt và các ứng dụng lớn vẫn dùng.

---

## Đã chốt 08/12/2026 (thắng các bảng bên dưới nếu khác)

- Thứ tự đăng ký: `Đã đăng ký · số 8`, không dùng "Vị trí" (dễ nhầm với đường đi). Trong câu dùng `10 chỗ ván đầu`.
- `Mức độ: Vui vẻ / Nghiêm túc`, không dùng "Tính chất trận".
- Giữ `Chơi tiếp`, `Giữ đội, chơi tiếp`, `Xác nhận cấu hình`.
- Mô tả BO: `Đội thắng 2 ván trước là thắng`, không dùng "Chạm 2 ván thắng".
- `ID phòng trong game`, không dùng "Mã phòng" (dễ nhầm với mã phòng trên web). Chủ phòng: `Gửi ID`, `Sửa`, `Dùng lại 482913`. Người chơi: `Sao chép`, `Sao chép ID và mở game`.
- `Mở Liên Quân`: nút mở game trên điện thoại, hiện khi ván đã bắt đầu. Không dùng "Vào game" hay "Vào phòng game" vì nút không đưa vào phòng trong game.
- Mục D đã áp dụng vào mock; số dòng ở đó là của bản trước khi sửa.

## Nguồn khảo sát & đối chiếu

### 1. Hệ thống thiết kế (Design Systems & UX Research)

| Nguồn | URL đã mở và kiểm chứng | Nội dung áp dụng chính |
| --- | --- | --- |
| **Atlassian Design System** | `https://atlassian.design/components/button/usage`<br>`https://atlassian.design/components/tooltip/usage`<br>`https://atlassian.design/components/breadcrumbs/usage`<br>`https://atlassian.design/components/modal-dialog/usage`<br>`https://atlassian.design/components/flag/usage`<br>`https://atlassian.design/components/form/usage`<br>`https://atlassian.design/components/empty-state/usage` | Nút bấm bắt đầu bằng động từ rõ hành động; nút trong dialog khớp tiêu đề; tooltip chỉ chứa thông tin phụ, không lặp nhãn; breadcrumb ngắn và không lặp nhãn giữa các cấp; empty state gồm tiêu đề + 1–2 câu + CTA cụ thể. *(Ghi chú: `/content/writing-guidelines` và `/content/writing-style` trả về trang chuyển hướng ngắn 79–95 bytes, không có thân bài trực tiếp.)* |
| **Material Design 3 (Google)** | `https://m3.material.io/foundations/content-design/style-guide/ux-writing-best-practices`<br>`https://m3.material.io/components/tooltips/guidelines`<br>`https://m3.material.io/components/snackbar/guidelines`<br>`https://m3.material.io/components/dialogs/guidelines` | Viết hoa kiểu câu (sentence case); nút 1–3 từ; snackbar/toast cực ngắn và tự đóng nên không chứa yêu cầu bắt buộc; dialog hỏi thẳng hậu quả với cặp nút rõ hành động; phân biệt plain tooltip (nhãn icon) và rich tooltip. |
| **IBM Carbon Design System** | `https://carbondesignsystem.com/guidelines/content/overview/`<br>`https://carbondesignsystem.com/guidelines/content/action-labels/`<br>`https://carbondesignsystem.com/components/tooltip/usage/`<br>`https://carbondesignsystem.com/components/breadcrumb/usage/`<br>`https://carbondesignsystem.com/components/notification/usage/`<br>`https://carbondesignsystem.com/patterns/empty-states-pattern/` | Giọng văn trực diện, gần gũi nhưng không rườm rà; thông tin bắt buộc phải đặt ở helper text hiển thị sẵn, không giấu vào tooltip; breadcrumb khớp chính xác tiêu đề trang đích; empty state hướng về bước tiếp theo thay vì trách người dùng. |
| **Nielsen Norman Group (NN/g)** | `https://www.nngroup.com/articles/tooltip-guidelines/`<br>`https://www.nngroup.com/articles/breadcrumbs/`<br>`https://www.nngroup.com/articles/confirmation-dialog/`<br>`https://www.nngroup.com/articles/error-message-guidelines/` | Quy tắc tooltip trên màn cảm ứng (không dựa vào hover); 11 quy tắc breadcrumb desktop/mobile (không dùng cho trang cấp 1, mobile chỉ hiện 1 cấp cha để tránh xuống dòng, mục cuối không gắn link); tránh lạm dụng dialog xác nhận và ưu tiên hoàn tác (Undo); lỗi nêu rõ nguyên nhân + cách sửa, giữ lại dữ liệu đã nhập. |
| **Microsoft Writing Style Guide & Windows UI Docs** | `https://learn.microsoft.com/en-us/style-guide/welcome/`<br>`https://learn.microsoft.com/en-us/style-guide/capitalization`<br>`https://learn.microsoft.com/en-us/style-guide/procedures-instructions/describing-interactions-with-ui`<br>`https://learn.microsoft.com/en-us/windows/apps/design/controls/tooltips` | Dùng động từ trung lập thiết bị ("Chọn" thay vì "Chạm" hay "Nhấp chuột"); không dùng chỉ hướng vị trí ("bên trái/bên phải") vì sai trên màn hình nhỏ; viết hoa kiểu câu. |
| **Apple HIG & Shopify Polaris** | `https://developer.apple.com/design/human-interface-guidelines/writing`<br>`https://polaris-react.shopify.com/content/actionable-language`<br>`https://polaris-react.shopify.com/content/error-messages` | Đã mở HTTP 200 (nội dung chi tiết render phía client/SPA). Đối chiếu thêm nguyên tắc không chấm câu ở cụm từ ngắn/tooltip, không dùng `OK/Hủy` mơ hồ, toast 2–5 từ. |

### 2. Sản phẩm tiếng Việt cùng loại

| Sản phẩm | URL & trạng thái kiểm chứng | Thuật ngữ tiếng Việt thực tế |
| --- | --- | --- |
| **Zalo Help (chính thức)** | **Đã mở trực tiếp:**<br>`https://help.zalo.me/huong-dan/chuyen-muc/tro-chuyen-nhom/huong-dan-them-xoa-thanh-vien-trong-nhom/`<br>`https://help.zalo.me/huong-dan/chuyen-muc/tro-chuyen-nhom/lam-sao-de-roi-nhom-chat/`<br>`https://help.zalo.me/huong-dan/chuyen-muc/tro-chuyen-nhom/huong-dan-them-truong-nhom-pho-nhom/`<br>`https://help.zalo.me/huong-dan/chuyen-muc/tro-chuyen-nhom/moi-ban-tham-gia-nhom-chat/`<br>`https://help.zalo.me/huong-dan/chuyen-muc/tro-chuyen-nhom/huong-dan-tao-lich-hen-tren-zalo/` | Dùng trực tiếp **`Xóa khỏi nhóm`** (không nói "mời ra"), **`Rời nhóm`**, **`Thêm thành viên`**, **`Mời vào nhóm qua link`**, **`Sao chép`**, **`Trưởng nhóm` / `Phó nhóm`**, **`Nhắc hẹn`** (`Chấp nhận` / `Từ chối`). *(Ghi chú: nhãn `Giải tán nhóm` chưa có bài riêng mở được trực tiếp trên `help.zalo.me`, mới thấy qua tài liệu bên thứ ba — đánh dấu chưa kiểm chứng trực tiếp.)* |
| **Liên Quân Mobile / Garena (chính thức)** | **Đã mở trực tiếp:**<br>`https://lienquan.garena.vn/hoc-vien/che-do-choi/`<br>`https://lienquan.garena.vn/hoc-vien/tuong-skin/`<br>`https://lienquan.garena.vn/realme-dong-hanh-cung-dau-truong-danh-vong-mua-dong-2026-danh-dau-hanh-trinh-thap-ky-nang-tam-esports-viet/` | Dùng **`Chế độ chơi`**, **`5v5`**, **`Tướng/Skin`**, **`Đường giữa`**, **`Giải đấu`**, **`Trận đấu`**. Các nhãn nút bên trong sảnh Đấu tùy chọn trong ứng dụng di động (như `Tạo phòng`, `Mời bạn bè`, `Rời phòng`, `Chủ phòng`) không có tài liệu web riêng của Garena — ghi nhận **chưa kiểm chứng trực tiếp trên web chính thức**. |
| **Facebook Trung tâm trợ giúp (VI)** | **Mở được tiêu đề SSR (thân bài render JS):**<br>`https://vi-vn.facebook.com/help/172944012764072`<br>`https://vi-vn.facebook.com/help/1686671141596230`<br>`https://vi-vn.facebook.com/help/210413455658361` | Xác nhận trực tiếp **`Rời khỏi nhóm`**, **`Quản lý mọi người và nội dung`**, **`Tạo sự kiện`**. Các nhãn nút trong thân bài (`Xóa khỏi nhóm`, `Sẽ tham gia`, `Quan tâm`, `Quyền riêng tư`) không xuất hiện trong HTML tĩnh do render JS — đánh dấu **chưa kiểm chứng trực tiếp trong HTML tĩnh**. |
| **Giải đấu Esports Việt Nam (VIRESA)** | **Đã mở trực tiếp trang chủ:** `https://viresa.org.vn/` | Các thuật ngữ thi đấu phổ thông tại Việt Nam (`ván`, `BO3/BO5/BO7`, `chạm 2/3/4 ván thắng`, `dự bị`, `chủ phòng`) chủ yếu nằm trong tệp điều lệ PDF/tài liệu giải — kiểm chứng gián tiếp qua kết quả tìm kiếm. |
| **Discord Support (VI)** | `https://support.discord.com/hc/vi` — **Không mở trực tiếp được (HTTP 403 Forbidden)** | Các nhãn như `Chuyển quyền sở hữu`, `Trục xuất`, `Rời khỏi máy chủ`, `Sự kiện đã lên lịch`, `Quan tâm` đều ở trạng thái **chưa kiểm chứng trực tiếp**. |
| **Steam Support (VI)** | `https://help.steampowered.com/vi/` — **Không mở được (lỗi phân giải DNS)** | **Chưa kiểm chứng.** |

### 3. Đối chiếu với app thật (`base-frontend-web/src`)

- **Đang khớp và giữ đồng nhất:** `Chia đội nhanh`, `Phòng`, `Cộng đồng`, `Chủ phòng`, `Hàng chờ`, `Vào phòng`, `Vào hàng chờ`, `Rời phòng`, `Đóng phòng`, `Đổi chỗ`, `Vị trí` (`RoomModesConsole.tsx`, `JoinRoom.tsx`), `Mâm 1`–`Mâm 5` (`QuickTeam.tsx`), `Vui vẻ` / `Nghiêm túc` (`RoomModesWizard.tsx`), `Xác nhận kết quả`.
- **Cần lưu ý lệch giữa mock và app thật để đồng bộ sau:**
  - App thật (`ParticipantMenu.tsx`, `RoomModesConsole.tsx`, `Communities.tsx`) hiện vẫn còn `Mời ra khỏi phòng` / `Mời ra` → khi áp chuẩn mới cho app thật cần đổi đồng bộ sang **`Xóa khỏi phòng`** / **`Xóa khỏi cộng đồng`**.
  - App thật đang dùng lẫn lộn `Tier` và `Mâm` (`RoomConfigPanel.tsx`, `RoomModesWizard.tsx`, `QuickTeam.tsx`), `Quyền truy cập` / `Hiển thị phòng` và `Phong cách thi đấu` / `Chế độ chơi` → chuẩn dưới đây chốt 1 từ duy nhất cho từng khái niệm.

---

## A. Giọng văn giao diện

8 quy tắc viết UI copy cho CustomAOV (ngắn, trực diện, đúng ngữ cảnh game thủ Việt, không giọng dịch máy hay hành chính):

1. **Nói thẳng hành động, bỏ cách nói vòng vo lịch sự kiểu AI.**
   - Sai: `Mời ra khỏi phòng` / `Đã mời Minh Anh ra khỏi phòng.`
   - Đúng: `Xóa khỏi phòng` / `Đã xóa Minh Anh khỏi phòng.`
2. **Dùng từ đời thực của app hiện đại và game thủ Việt, bỏ từ cổ/diễn đàn cũ hoặc dịch máy.**
   - Sai: `Báo danh` / `Đã sao chép lời gọi kèm link vào bộ nhớ tạm.`
   - Đúng: `Đăng ký` / `Đã sao chép tin nhắn mời.`
3. **Mỗi khái niệm chỉ dùng một từ xuyên suốt — không đổi từ cho "đỡ lặp".**
   - Sai: Lúc gọi `Chủ kèo`, lúc `Người cầm phòng`, lúc `Đang điều hành`.
   - Đúng: Thống nhất một danh xưng `Chủ phòng`.
4. **Thân thiện, chuyên nghiệp — bỏ khẩu ngữ suồng sã lẫn chữ nghĩa văn chương.**
   - Sai: `...mở ván cho anh em.` / `Phòng sẽ khép lại...` / `Hoàn thiện vài bước nhanh để nhóm bạn vào guồng ngay.`
   - Đúng: `...bắt đầu trận.` / `Phòng sẽ đóng và không thể tạo thêm ván.` / `Thực hiện 3 bước sau để sẵn sàng mở kèo đầu tiên.`
5. **Viết ngắn tối đa — cắt từ thừa, không giải thích điều người dùng đã thấy ngay trước mắt.**
   - Sai: `Đã dừng loạt (1–1). Bạn có thể chơi tiếp hoặc đóng phòng.` (trong toast)
   - Đúng: `Đã dừng loạt (1–1).`
6. **Không dùng từ chỉ thiết bị hoặc vị trí màn hình cố định.**
   - Sai: `Điền đủ 10 người bên trái rồi bấm Chia đội.` / `Chạm tên để sửa Đường / Tướng.`
   - Đúng: `Nhập đủ 10 người rồi bấm Chia đội.` / `Chọn tên để xếp đường và tướng.`
7. **Nhãn nút luôn là động từ thực hiện việc sẽ xảy ra — không nhét trạng thái hay dấu `?` lên nút.**
   - Sai: `Thiếu 3 người` (nút chính đang khóa) / `Mâm ?` / `Đóng ngăn`
   - Đúng: `Chia đội` (trạng thái khóa, kèm dòng chú thích `Thiếu 3 người để đủ 5v5.`) / `Chọn mâm` / `Đóng`
8. **Giữ trung thực ranh giới dữ liệu nhưng diễn đạt tự nhiên, không giọng hành chính.**
   - Sai: `Kết quả do chủ phòng khai báo, chưa xác minh từ trò chơi.` / `Tính theo kết quả chủ phòng khai.`
   - Đúng: `Kết quả do chủ phòng nhập, chưa xác minh từ game.` / `Tính theo kết quả chủ phòng nhập.`

---

## B. Bảng thuật ngữ chuẩn

> Quy tắc cứng: **mỗi khái niệm chỉ dùng ĐÚNG MỘT từ** trong toàn bộ giao diện. Cột *Đề xuất* ghi rõ **GIỮ** nếu giữ nguyên từ trong mock.

| # | Khái niệm | Từ cũ trong mock | Đề xuất (Giữ / Đổi) | Lý do (1 câu) | Nguồn đối chiếu |
| --- | --- | --- | --- | --- | --- |
| 1 | Đăng ký trước cho kèo có lịch hẹn | `Báo danh` (`Đã báo danh`, `Hủy báo danh`) | **Đổi → `Đăng ký`** (`Đã đăng ký`, `Hủy đăng ký`) | "Báo danh" mang mùi diễn đàn cũ/AI dịch RSVP; "Đăng ký" tự nhiên trên mọi nền tảng giải đấu và tách bạch với "Tham gia" (cộng đồng) và "Vào phòng". | Giải đấu Esports VN; `base-frontend-web/src` (`RegistrationProgress.tsx`). |
| 2 | Thứ tự chỗ trong 10 người ván đầu | `Suất` (`suất #1`, `10/10 suất`) | **Đổi → `Vị trí`** (nhãn gọn: `Vị trí #1`; đếm sĩ số dùng `10/10 người`) | "Suất" nghe hành chính như suất ăn/học bổng; "Vị trí" gọn, rõ thứ tự và khớp hoàn toàn với app thật. | `base-frontend-web/src` (`RoomModesConsole.tsx`, `JoinRoom.tsx`). |
| 3 | Người đăng ký sẵn sàng thay khi thiếu | `Dự bị` | **GIỮ: `Dự bị`** (nút chọn ngắn: `Dự bị`, hủy: `Hủy dự bị`) | Là thuật ngữ chuẩn của thể thao và giải đấu Liên Quân Việt Nam, ngắn gọn và chính xác tuyệt đối. | Luật thi đấu Liên Quân VN (gián tiếp); ngôn ngữ game thủ Việt. |
| 4 | Nhóm đăng ký thứ 11 trở đi chờ vào ván sau | `Luân phiên` | **Đổi → `Chờ lượt`** | "Luân phiên" hơi hành chính; "Chờ lượt" nói thẳng trạng thái của người xếp sau 10 vị trí ván đầu và nối mạch tự nhiên sang "Hàng chờ". | NN/g & Material (dùng ngôn ngữ trực diện theo góc nhìn người dùng). |
| 5 | Trạng thái đã vào phòng khi phòng mở | `Có mặt` (`10/10 có mặt`, `Hàng chờ có mặt`) | **Đổi → `Trong phòng`** (hành động: `Đã vào phòng`; đối lập: `Chưa vào`) | "Có mặt" nghe như điểm danh lớp học, đặc biệt phản cảm ở cụm "Hàng chờ có mặt"; "Trong phòng / Chưa vào" tự nhiên và đúng thực tế web. | Ngôn ngữ phòng game trực tuyến (Liên Quân/lobby). |
| 6 | Xóa người chơi khỏi phòng / thành viên khỏi cộng đồng | `Mời ra`, `Mời khỏi phòng`, `Mời ra khỏi cộng đồng` | **Đổi → `Xóa khỏi phòng`** / **`Xóa khỏi cộng đồng`** (nút hàng hẹp: `Xóa`) | "Mời ra" là lối nói vòng vo kiểu AI; các nền tảng Việt phổ biến đều nói thẳng hành động xóa khỏi nhóm/phòng. | Zalo Help chính thức (`Xóa khỏi nhóm` — đã mở); Facebook Help (chưa kiểm chứng trực tiếp HTML). *(Cần đồng bộ app thật sau.)* |
| 7 | Buổi hẹn chơi custom 5v5 của cộng đồng | `Kèo` (`Lịch kèo`, `Tạo kèo`, `Sửa kèo`, `Hủy kèo`) | **GIỮ: `Kèo`** | Từ cửa miệng chuẩn nhất của game thủ Liên Quân Việt; đổi sang "Sự kiện" hay "Phiên đấu" sẽ thành văn dịch máy. | Ngôn ngữ game thủ Việt; `base-frontend-web/src/pages/CommunityLab.tsx`. |
| 8 | Người phụ trách chia đội và nhập kết quả của kèo/phòng | `Chủ kèo` | **Đổi → `Chủ phòng`** | Thống nhất một danh xưng duy nhất từ lúc tạo kèo đến khi vào phòng, tránh người dùng phải phân biệt "chủ kèo" với "chủ phòng". | `base-frontend-web/src/lib/room.ts`; Liên Quân Mobile (chưa kiểm chứng web chính thức). |
| 9 | Quản trị viên nhận quyền thay chủ phòng vắng / chủ phòng vào phòng mở | `Nhận điều hành` / `Vào điều hành` | **Đổi → `Nhận quyền chủ phòng`** / **`Vào phòng`** | "Điều hành" mang sắc thái văn phòng/công ty; vào phòng mình làm chủ chỉ cần `Vào phòng`, còn nhận thay khi chủ chưa vào thì gọi đúng `Nhận quyền chủ phòng`. | Atlassian & Polaris (dùng hành động cụ thể, tránh thuật ngữ quản trị xa lạ). |
| 10 | Cụm từ chỉ người đang giữ quyền chủ phòng | `Cầm phòng`, `Cầm quyền` | **Đổi → `Chủ phòng`** (`Bạn đang là chủ phòng`, `có quyền...`) | Loại bỏ cách nói khẩu ngữ tạo thêm từ đồng nghĩa với "Chủ phòng". | Nguyên tắc 1 khái niệm = 1 từ (Atlassian/Carbon). |
| 11 | Thang 5 bậc trình độ nội bộ (1–5) | `Mâm` (`Mâm 1`–`Mâm 5`, `Theo mâm`) | **GIỮ: `Mâm`** | Rất quen thuộc với game thủ Liên Quân Việt khi cân kèo custom; giữ tiếng Việt tự nhiên thay vì "Bậc kỹ năng" hành chính hay trộn tiếng Anh "Tier". | Cộng đồng Liên Quân VN; `base-frontend-web/src/pages/QuickTeam.tsx`. |
| 12 | Danh sách người xếp lượt vào ván sau trong phòng | `Hàng chờ` (`Vào hàng chờ`, `Cho xuống hàng chờ`) | **GIỮ: `Hàng chờ`** (thao tác: `Vào hàng chờ`, `Chuyển xuống hàng chờ`) | Ngắn, rõ cơ chế xếp lượt FIFO và khớp hoàn toàn với app thật. | `base-frontend-web/src` (`OpenRoomControls.tsx`, `RoomModesConsole.tsx`). |
| 13 | Hai hình thức đấu trong phòng/kèo | `Từng ván` / `Đấu loạt` (`BO3`, `BO5`, `BO7`) | **GIỮ: `Từng ván` / `Đấu loạt`** (nhãn nhóm luôn là **`Thể thức`**, bỏ `Thường` và `Kiểu đấu`) | Nói thẳng luật tính điểm của từng chế độ, xử lý triệt để phản hồi của Owner về "Thường" và "Kiểu đấu". | Thể thức giải đấu Liên Quân VN (`BO3/BO5/BO7`, `ván`); `DISCUSSION-02.md`. |
| 14 | Kết thúc sớm loạt BO chưa có đội thắng chung cuộc | `Dừng loạt` (trạng thái: `Dở dang`) | **GIỮ: `Dừng loạt`** *(đổi trạng thái kết quả `Dở dang` → **`Đã dừng`**)* | Phân biệt rõ dừng sớm giữa chừng với kết thúc trọn loạt; đổi trạng thái thành `Đã dừng` để khớp động từ nút và chuyên nghiệp hơn "dở dang". | Atlassian (trạng thái phản chiếu đúng động từ hành động). |
| 15 | Hủy ván đang đấu (remake/AFK) không tính điểm | `Hủy ván` | **GIỮ: `Hủy ván`** | Trực diện, 2 chữ, game thủ hiểu ngay là bỏ kết quả ván đang đấu. | Ngôn ngữ phòng custom / Esports VN. |
| 16 | Chuyển sang ván hoặc lượt mới sau khi lưu kết quả | `Chơi tiếp` (`Giữ đội, chơi tiếp`, `Chuẩn bị ván tiếp`) | **Đổi → `Đấu tiếp`** (Từng ván: `Giữ đội, đấu tiếp`; giữa loạt BO: `Ván tiếp theo`) | Nhất quán với hệ từ `Đang đấu`, `Đấu loạt`, `Bắt đầu trận`, gọn hơn và mang đúng sắc thái thi đấu. | `base-frontend-web/src` (`Vòng tiếp theo`); tính nhất quán động từ (Carbon). |
| 17 | Xoay người từ hàng chờ vào ván sau | `Đổi người` (bị dùng lẫn với hoán đổi 2 người) | **GIỮ: `Đổi người`** *(chỉ cho xoay lượt sau ván; hoán đổi 2 người giữa đội/hàng chờ thống nhất dùng **`Đổi chỗ`**)* | Tách rạch ròi hai thao tác khác nhau: `Đổi chỗ` (hoán đổi 1-1 ngay trong bản chia đội) và `Đổi người` (xoay lượt từ hàng chờ sang ván sau). | `base-frontend-web/src` (`QuickTeam.tsx`, `RoomModesConsole.tsx` dùng `Đổi chỗ`). |
| 18 | Bước vào phòng đang mở | `Vào phòng` | **GIỮ: `Vào phòng`** | Tự nhiên, rõ hành động và đồng nhất với app thật. | `base-frontend-web/src` (`JoinRoom.tsx`, `lib/room.ts`). |
| 19 | Khép phòng lại, không nhận thêm ván | `Đóng phòng` | **GIỮ: `Đóng phòng`** | Đối xứng trực tiếp với `Mở phòng` / `Phòng đã mở` / `Phòng đã đóng` và khớp hoàn toàn với app thật. | `base-frontend-web/src` (`OpenRoomControls.tsx`, `RoomModesConsole.tsx`). |
| 20 | Tự thoát khỏi phòng | `Rời phòng` | **GIỮ: `Rời phòng`** | Ngắn gọn, đúng chuẩn mọi app nhắn tin và game tại Việt Nam. | `base-frontend-web/src`; Zalo Help (`Rời nhóm`); Facebook Help (`Rời khỏi nhóm`). |
| 21 | Gửi tin nhắn/link rủ người vào kèo hoặc phòng | `Mời người chơi`, `Mời thêm người`, `Gọi anh em` | **Đổi → `Chia sẻ kèo`** (khi kèo hẹn trước) / **`Mời vào phòng`** (khi phòng đã mở) *(mời tài khoản vào cộng đồng giữ **`Mời thành viên`**)* | Phản ánh đúng hành động thực tế (sao chép tin + link gửi Zalo/Discord) thay vì tạo cảm giác gửi thông báo mời nội bộ trong app. | Atlassian & Polaris (nhãn nút mô tả chính xác kết quả khi bấm); Zalo Help (`Mời thành viên vào nhóm`). |
| 22 | Xóa vĩnh viễn cộng đồng | `Giải thể` (`Giải thể cộng đồng`) | **Đổi → `Xóa cộng đồng`** | "Giải thể" là từ hành chính cho tổ chức/doanh nghiệp; "Xóa cộng đồng" nói thẳng hậu quả mất vĩnh viễn dữ liệu theo chuẩn hành động nguy hiểm. | Material 3, Atlassian & Polaris (destructive deletion = `Xóa [đối tượng]`); Discord/Facebook (`Xóa máy chủ` / `Xóa nhóm` — chưa kiểm chứng trực tiếp HTML). |
| 23 | Bàn giao vai trò chủ cộng đồng cho người khác | `Chuyển quyền chủ` | **GIỮ: `Chuyển quyền chủ`** (tiêu đề mục: `Chuyển quyền chủ cộng đồng`) | Ngắn, rõ ràng và khớp trực tiếp với danh xưng `Chủ cộng đồng` đang dùng trên toàn giao diện. | Đồng nhất với vai trò `Chủ cộng đồng`; đối chiếu Zalo (`Chuyển quyền trưởng nhóm`) và Discord (`Chuyển quyền sở hữu` — chưa kiểm chứng trực tiếp). |
| 24 | Mức độ nghiêm túc của buổi đấu (`Vui vẻ` / `Nghiêm túc`) | `Phong cách chơi` | **Đổi → `Tính chất trận`** (rút gọn trong bảng thông tin: `Tính chất`) | "Phong cách chơi" là dịch sát "play style" (trong MOBA dễ nhầm với lối đánh công/thủ); "Tính chất trận" chuẩn tiếng Việt thể thao/Esports. | Ngôn ngữ thể thao/Esports VN; tránh xung đột với `Chế độ chơi` của Liên Quân (`lienquan.garena.vn`). |
| 25 | Thiết lập `Riêng tư` / `Công khai` của phòng | `Quyền vào phòng` *(trước nữa: `Ai vào được`)* | **Đổi → `Quyền riêng tư`** (`Riêng tư` / `Công khai`) | Là nhãn quen thuộc nhất với người dùng Việt khi ghép cặp `Riêng tư` / `Công khai`, không phải học lại khái niệm mới. | Chuẩn giao diện phổ biến tiếng Việt (Facebook/Zalo/Google); thay thế cả `Ai vào được` và `Quyền vào phòng`. |

---

## C. Chuẩn từng thành phần giao diện

### 1. Button (Nút bấm)
- **Khi nào dùng:** Kích hoạt hành động ngay lập tức hoặc mở hộp thoại thực hiện tác vụ (tối đa 1 nút chính màu vàng đặc mỗi khung nhìn nội dung).
- **Công thức chữ:** `[Động từ hành động]` hoặc `[Động từ] + [Đối tượng]` khi ngữ cảnh cần làm rõ. Không dùng nhãn trạng thái (`Thiếu 3 người`) hoặc nhãn mơ hồ (`OK`, `Xác nhận`, `Đồng ý`).
- **Độ dài:** 1–3 từ (tối đa 4 từ cho thao tác nhạy cảm như `Nhận quyền chủ phòng`, `Xóa khỏi cộng đồng`).
- **Viết hoa:** Kiểu câu (chỉ viết hoa chữ cái đầu tiên và danh từ riêng/tên viết tắt như `BO3`).
- **Dấu chấm câu:** Không có dấu chấm, không có dấu chấm than, không có dấu `?`.
- **Ví dụ trong app:**
  1. Nút chính trên thẻ kèo hẹn trước: `Đăng ký` (nút phụ: `Dự bị`).
  2. Nút hành động trên hàng người chơi đã chia đội: `Đổi chỗ` (nút nguy hiểm trên hàng chờ: `Xóa`, kèm `aria-label="Xóa [Tên] khỏi phòng"`).

### 2. Tooltip (Chú thích nổi)
- **Khi nào dùng:** Chỉ dùng cho (a) nút chỉ có biểu tượng (`✕`, biểu tượng cài đặt), (b) hiển thị tên đầy đủ của chuỗi bị cắt `...` (`title` trên tên phòng/tên người chơi quá dài), hoặc (c) giải thích bổ sung **không bắt buộc** trên máy tính.
- **Quy tắc bắt buộc & màn cảm ứng:**
  - **Cấm** đặt thông tin bắt buộc (điều kiện khóa nút, quy tắc chia đội, yêu cầu nhập liệu, cảnh báo mất dữ liệu) vào tooltip. Mọi thông tin cần để hoàn thành thao tác phải hiện trực tiếp bằng **helper text**.
  - **Không** lặp lại đúng chữ đã hiện sẵn trên nút.
  - **Phương án màn cảm ứng (390px / tablet):** Vì không có hover, mọi giải thích cần đọc được trên điện thoại phải chuyển thành **helper text hiển thị sẵn** bên dưới thành phần, hoặc dùng nút thông tin `(i)` chạm để mở popover/sheet ngắn có nút đóng rõ ràng. Với nút icon, luôn gắn `aria-label` rõ nghĩa.
- **Công thức chữ:** Cụm từ ngắn `[Động từ + Đối tượng]` (với nút icon) hoặc chuỗi nguyên bản (với văn bản bị cắt).
- **Độ dài:** Tối đa 1 dòng (dưới 60 ký tự), không bao giờ tự bị cắt `...`.
- **Viết hoa:** Kiểu câu.
- **Dấu chấm câu:** Không dấu chấm với cụm từ ngắn; có dấu chấm nếu là 1 câu hoàn chỉnh.
- **Ví dụ trong app:**
  1. Nút biểu tượng đóng dialog (`✕`): tooltip / `aria-label` là `Đóng`.
  2. Tên phòng quá dài trên header mobile bị cắt `...`: tooltip `title` là `Kèo tối nay · Giao hữu đầu tuần`.

### 3. Helper text (Chú thích tại chỗ)
- **Khi nào dùng:** Luôn hiển thị cạnh/bên dưới ô nhập liệu, nhóm tùy chọn, hoặc thanh hành động để giải thích định dạng nhập, lý do nút đang bị khóa, hoặc ranh giới dữ liệu (thay thế hoàn toàn việc giấu hướng dẫn vào tooltip).
- **Công thức chữ:** `[Yêu cầu / Quy tắc / Kết quả]` viết trực diện, 1 câu trọn ý. Không lặp lại nguyên xi nhãn của trường.
- **Độ dài:** 1 câu ngắn (tối đa 12–18 từ; tối đa 2 dòng trên mobile 390px).
- **Viết hoa:** Kiểu câu.
- **Dấu chấm câu:** Có dấu chấm cuối câu khi là câu hoàn chỉnh; không dấu chấm nếu là cụm định dạng cực ngắn (`Tối đa 40 ký tự`).
- **Ví dụ trong app:**
  1. Dưới ô dán danh sách (`quick.html`): `Mỗi người một dòng. Tự bỏ số thứ tự và gạch đầu dòng.`
  2. Cạnh nút `Chia đội` đang khóa (`room.html`): `Thiếu 3 người để đủ 5v5.`

### 4. Breadcrumb (Đường dẫn phân cấp)
- **Khi nào dùng:** Giúp người dùng biết mình đang ở tầng nào trong cấu trúc trang và quay ngược lên cấp cha (thể hiện cấu trúc phân cấp, không thể hiện lịch sử bấm nút Back).
- **Quyết định trang nào CẦN / KHÔNG CẦN và đường dẫn cụ thể:**

| Trang / Màn hình | Cần breadcrumb? | Đường dẫn trên Máy tính (Desktop) | Đường dẫn trên Điện thoại (390px) |
| --- | --- | --- | --- |
| `index.html` (Trang mở đầu mock) | **Không** (trang gốc) | — | — |
| `quick.html` (`Chia đội nhanh`) | **Không** (trang cấp 1 trên điều hướng chính) | — | — |
| `community.html` — Danh sách `Cộng đồng` | **Không** (trang cấp 1 trên điều hướng chính) | — | — |
| `community.html` — `Tạo cộng đồng` | **Có** (cấp 2) | `Cộng đồng` / `Tạo cộng đồng` | `← Cộng đồng` |
| `community.html` — Trang cộng đồng (thành viên & chưa tham gia) | **Có** (cấp 2) | `Cộng đồng` / `Arena After Hours` | `← Cộng đồng` |
| `community.html` — `Thiết lập cộng đồng` | **Có** (cấp 3) | `Cộng đồng` / `Arena After Hours` / `Thiết lập` | `← Arena After Hours` |
| `room.html` — `Phòng lẻ` (cả màn lời mời & trong phòng) | **Có** (cấp 2) | `Phòng` / `Kèo giao hữu tối thứ Sáu` | `← Phòng` |
| `room.html` — `Phòng thuộc cộng đồng` (cả màn lời mời & trong phòng) | **Có** (cấp 3) | `Cộng đồng` / `Arena After Hours` / `Kèo tối nay · Giao hữu đầu tuần` | `← Arena After Hours` |

- **Công thức chữ & kỹ thuật:**
  - Mỗi mục khớp chính xác tên trang đích; **không** thêm chữ thừa `Quay lại` trước tên trang cha (`← Cộng đồng`, không viết `← Quay lại Cộng đồng`).
  - Mục cuối cùng (trang hiện tại) trên desktop gắn `aria-current="page"` và **không bấm được**; dấu phân cách `/` gắn `aria-hidden="true"`.
  - Trên mobile (390px) chỉ hiện duy nhất 1 liên kết về cấp cha trực tiếp (`← [Tên cấp cha]`), tuyệt đối không xuống 2 dòng; nếu tên cấp cha dài thì cắt ngắn `...` ở cuối.
  - Bọc trong `<nav aria-label="Đường dẫn">` (không thay thế TopNav/BottomNav).
- **Độ dài:** Tối đa 3 cấp; mỗi nhãn ≤ 30 ký tự (cắt `...` kèm `title` nếu là tên phòng/cộng đồng do người dùng đặt dài).
- **Viết hoa:** Kiểu câu (hoặc đúng tên riêng của cộng đồng/phòng).
- **Dấu chấm câu:** Không có dấu chấm câu.
- **Ví dụ trong app:**
  1. Thiết lập cộng đồng trên desktop: `Cộng đồng / Arena After Hours / Thiết lập` (mobile: `← Arena After Hours`).
  2. Phòng thuộc cộng đồng trên desktop: `Cộng đồng / Arena After Hours / Kèo tối nay · Giao hữu đầu tuần` (mobile: `← Arena After Hours`).

### 5. Tab (Thẻ chuyển mục)
- **Khi nào dùng:** Chuyển giữa các nhóm nội dung ngang cấp trong cùng một trang (`Lịch kèo / Xếp hạng / Thành viên / Bảng tin`) hoặc bộ lọc phân đoạn (`Sắp tới / Đã đấu`).
- **Công thức chữ:** Danh từ hoặc cụm danh từ song song về mặt ngữ pháp giữa tất cả các tab trong cùng thanh. Số đếm (nếu có) đặt trong ngoặc đơn cách 1 khoảng trắng: `Của tôi (2)`.
- **Độ dài:** 1–2 từ (tối đa 3 từ khi thật cần thiết). Không bị cắt `...` trên mobile.
- **Viết hoa:** Kiểu câu.
- **Dấu chấm câu:** Không có dấu chấm câu.
- **Ví dụ trong app:**
  1. Thanh tab trang cộng đồng: `Lịch kèo` | `Xếp hạng` | `Thành viên` | `Bảng tin`.
  2. Phân đoạn sắp xếp bảng xếp hạng: `Thắng nhiều` | `Nhiều ván` (song song nhau, thay cho `Thắng nhiều` | `Chăm nhất`).

### 6. Badge trạng thái (Nhãn trạng thái)
- **Khi nào dùng:** Gắn nhanh trạng thái hiện tại, vai trò hoặc thuộc tính ngắn lên thẻ, tiêu đề, hoặc dòng danh sách (không dùng làm nút bấm).
- **Công thức chữ:** Tính từ/cụm trạng thái tĩnh (`Phòng đã mở`, `Đang đấu · Ván 1`, `Chờ duyệt`) hoặc danh từ ngắn (`BO3`, `Chủ`, `Quản trị`, `Khách`, `Chỉnh tay`).
- **Độ dài:** 1–3 từ (tối đa ~20 ký tự). Không xuống dòng.
- **Viết hoa:** Kiểu câu (trừ mã/tên viết tắt như `BO3`, `AD`, `SP`).
- **Dấu chấm câu:** Không có dấu chấm cuối; nếu ghép 2 ý ngắn thì dùng dấu chấm giữa `·` (`Đang đấu · Ván 1`).
- **Ví dụ trong app:**
  1. Thẻ kèo đang diễn ra: `Đang đấu · Ván 1` và `BO3`.
  2. Kết quả chia đội có điều chỉnh thủ công: `Theo mâm` và `Chỉnh tay` (thay cho `Đã đổi tay`).

### 7. Dialog xác nhận (Hộp thoại xác nhận)
- **Khi nào dùng:** Chỉ dùng cho thao tác có rủi ro lớn, khó hoặc không thể hoàn tác (`Xóa khỏi phòng`, `Xóa cộng đồng`, `Dừng loạt`, `Hủy ván`, `Chuyển quyền chủ`, `Đóng phòng`). Với thao tác dễ hoàn tác (như đổi chỗ 2 người), ưu tiên **thanh Hoàn tác (Undo)** thay vì chặn bằng dialog.
- **Công thức chữ:**
  - **Tiêu đề:** Câu hỏi trực tiếp nêu rõ `[Động từ] + [Đối tượng cụ thể]?` (không hỏi chung chung *"Bạn có chắc không?"*).
  - **Nội dung:** 1–2 câu nêu thẳng hậu quả thực tế và điều gì còn được giữ lại.
  - **Nút xác nhận:** Lặp lại đúng động từ ở tiêu đề (`Xóa khỏi phòng`, `Xóa cộng đồng`, `Dừng loạt`). Không dùng `OK` hay `Xác nhận` chung chung.
  - **Nút thoát:** Dùng `Hủy`. **Ngoại lệ bắt buộc:** khi nút xác nhận bắt đầu bằng chữ `Hủy` (`Hủy kèo`, `Hủy ván`), nút thoát phải đổi thành **`Quay lại`** để tránh cặp nút gây nhầm `Hủy` | `Hủy kèo`.
- **Độ dài:** Tiêu đề ≤ 1 dòng (≤ 8 từ); nội dung 1–2 câu (≤ 30 từ).
- **Viết hoa:** Kiểu câu.
- **Dấu chấm câu:** Tiêu đề có dấu `?`; nội dung có dấu `.`; nút không dấu chấm câu.
- **Ví dụ trong app:**
  1. Xóa thành viên phòng: Tiêu đề `Xóa Minh Anh khỏi phòng?` · Nội dung `Minh Anh sẽ bị xóa khỏi danh sách hiện tại của phòng.` · Nút: `Hủy` | `Xóa khỏi phòng`.
  2. Hủy ván đang đấu: Tiêu đề `Hủy ván 2?` · Nội dung `Ván này không tính điểm và không lưu vào lịch sử. Hai đội hình được giữ nguyên.` · Nút: `Quay lại` | `Hủy ván`.

### 8. Toast (Thông báo nhanh)
- **Khi nào dùng:** Xác nhận ngắn gọn sau thao tác vừa hoàn tất (lưu, sao chép, xóa, hoàn tác) hoặc báo kết quả tức thời không làm gián đoạn luồng. Không dùng toast cho lỗi biểu mẫu phức tạp cần người dùng sửa nhiều trường.
- **Công thức chữ:** `Đã + [động từ] + [đối tượng].` (câu khẳng định ngắn, 1 ý duy nhất). Nếu có nút đi kèm (như thanh Hoàn tác), chỉ gắn đúng 1 nút 2 từ (`Hoàn tác`).
- **Độ dài:** 3–8 từ (1 dòng ngắn đọc lướt trong dưới 2 giây).
- **Viết hoa:** Kiểu câu.
- **Dấu chấm câu:** Có dấu chấm cuối câu (nhất quán toàn app).
- **Ví dụ trong app:**
  1. Sau khi chia đội: `Đã chia đội.` (thay cho `Đã chia đội xong.`).
  2. Sau khi sao chép tin mời kèo: `Đã sao chép tin nhắn mời.` (thay cho `Đã sao chép lời gọi kèm link vào bộ nhớ tạm.`).

### 9. Empty state (Trạng thái trống)
- **Khi nào dùng:** Khi danh sách, bảng xếp hạng, lịch sử ván hoặc kết quả tìm kiếm chưa có dữ liệu.
- **Công thức chữ:**
  - **Tiêu đề:** Nêu thẳng tình trạng hiện tại, trung lập (`Chưa có kèo đã đấu`, `Không tìm thấy cộng đồng phù hợp`).
  - **Mô tả:** 1 câu giải thích ngắn lý do hoặc bước tiếp theo mang lại lợi ích gì. Không dùng câu sáo rỗng ("Hãy mở lời đầu tiên").
  - **CTA (tùy chọn):** Tối đa 1 nút hành động cụ thể giải quyết trạng thái trống (`Tạo kèo đầu tiên`, `Xóa tìm kiếm`).
- **Độ dài:** Tiêu đề ≤ 7 từ; mô tả 1 câu (≤ 20 từ).
- **Viết hoa:** Kiểu câu.
- **Dấu chấm câu:** Tiêu đề không dấu chấm; mô tả có dấu chấm cuối câu.
- **Ví dụ trong app:**
  1. Chưa có bảng xếp hạng (`community.html`): Tiêu đề `Chưa có bảng xếp hạng` · Mô tả `Bảng xếp hạng tự cập nhật sau khi có kết quả kèo đầu tiên.` · Nút: `Tạo kèo đầu tiên`.
  2. Chưa có bình luận (`community.html`): `Chưa có bình luận.` (1 dòng gọn, không cần tiêu đề hay nút thừa).

### 10. Lỗi (Thông báo lỗi & xác thực)
- **Khi nào dùng:** Khi người dùng nhập thiếu/sai định dạng, trùng tên, chưa đủ điều kiện chia đội, hoặc thao tác hệ thống thất bại (như trình duyệt chặn clipboard). Đặt ngay sát trường/khu vực phát sinh lỗi, giữ nguyên toàn bộ dữ liệu người dùng đã nhập.
- **Công thức chữ:** `[Vấn đề cụ thể]. [Cách khắc phục ngắn].` Không dùng từ kỹ thuật (`invalid`, `clipboard`), không đổ lỗi và không xin lỗi rườm rà.
- **Độ dài:** 1–2 câu ngắn (≤ 20 từ).
- **Viết hoa:** Kiểu câu.
- **Dấu chấm câu:** Có dấu chấm cuối câu; riêng badge lỗi gắn trên từng dòng (`Trùng tên`) không dấu chấm.
- **Ví dụ trong app:**
  1. Lỗi trùng tên khi bấm Chia đội (`quick.html`): `Có tên trùng nhau. Hãy sửa lại trước khi chia đội.`
  2. Lỗi không tự sao chép được (`quick.html` / `room.html`): `Không thể tự sao chép. Nội dung đã chọn sẵn — hãy sao chép thủ công.`

---

## D. Bảng sửa đầy đủ theo file và dòng

> Chỉ liệt kê các chuỗi cần sửa. Các chuỗi đã đạt chuẩn, comment trong code và dữ liệu mẫu do người dùng tự viết (tên kèo, bio, nội dung bài viết/bình luận mẫu) không liệt kê. Các chuỗi lặp giống nhau trong cùng một file được gom chung một dòng.

### 1. `docs/flow-mock/index.html`

| File:dòng | Chữ hiện tại | Chữ mới | Loại thành phần |
| --- | --- | --- | --- |
| `index.html:21` | `Nhóm chơi lâu dài: hẹn kèo, báo danh, tới giờ tự có phòng.` | `Nhóm chơi lâu dài: hẹn kèo, đăng ký trước, tới giờ tự mở phòng.` | Mô tả thẻ |
| `index.html:24` | `Lịch kèo và báo danh.` | `Lịch kèo và đăng ký tham gia.` | Mục danh sách |
| `index.html:25` | `Phòng tự mở trước giờ hẹn, vào phòng là có mặt.` | `Phòng tự mở trước giờ hẹn, tự ghi nhận khi vào phòng.` | Mục danh sách |

### 2. `docs/flow-mock/kit.js`

| File:dòng | Chữ hiện tại | Chữ mới | Loại thành phần |
| --- | --- | --- | --- |
| `kit.js:12` | `Mỗi ván tính riêng, xong ván là có thể đổi người.` | `Mỗi ván tính riêng, đổi người sau mỗi ván.` | Helper text (thẻ chọn thể thức) |
| `kit.js:13` | `Cộng tỷ số, đội đủ số ván thắng trước sẽ thắng.` | `Tính tỷ số cả loạt, chạm mốc thắng trước là thắng.` | Helper text (thẻ chọn thể thức) |
| `kit.js:32` | `aria-label="Điều hướng mobile"` | `aria-label="Điều hướng di động"` | `aria-label` |
| `kit.js:50` | `Hủy` *(cố định cho mọi dialog `shell.confirm`, kể cả `Hủy kèo`, `Hủy ván`)* | Cho phép tham số `cancelLabel` (mặc định `Hủy`; đổi thành `Quay lại` khi `action` bắt đầu bằng `Hủy`) | Button (dialog xác nhận) |

### 3. `docs/flow-mock/event-demo.js`

| File:dòng | Chữ hiện tại | Chữ mới | Loại thành phần |
| --- | --- | --- | --- |
| `event-demo.js:9` | `19:50 · Hẹn trước (14 báo danh, 3 dự bị)` | `19:50 · Hẹn trước (14 đăng ký, 3 dự bị)` | Option thanh Mock (trùng thuật ngữ) |
| `event-demo.js:10` | `20:15 · Phòng tự mở (3 có mặt)` | `20:15 · Phòng tự mở (3 trong phòng)` | Option thanh Mock (trùng thuật ngữ) |
| `event-demo.js:11` | `20:28 · Đang gom (9 có mặt)` | `20:28 · Chờ đủ người (9 trong phòng)` | Option thanh Mock (trùng thuật ngữ) |
| `event-demo.js:12` | `20:32 · Đủ người (12 có mặt, 2 chưa tới)` | `20:32 · Đủ người (12 trong phòng, 2 chưa vào)` | Option thanh Mock (trùng thuật ngữ) |
| `event-demo.js:13` | `20:45 · Đang đánh ván 1` | `20:45 · Đang đấu ván 1` | Option thanh Mock (trùng thuật ngữ) |
| `event-demo.js:14` | `22:30 · Đã chơi xong (3 ván)` | `22:30 · Đã kết thúc (3 ván)` | Option thanh Mock (trùng thuật ngữ) |
| `event-demo.js:19`, `20`, `21` | `Thắng 2/3/4 ván trước là thắng` | `Chạm 2/3/4 ván thắng` | Mô tả thể thức (`MODE_META`) |

### 4. `docs/flow-mock/quick.html`

| File:dòng | Chữ hiện tại | Chữ mới | Loại thành phần |
| --- | --- | --- | --- |
| `quick.html:852` | `Đã hoàn tác đổi người.` | `Đã hoàn tác đổi chỗ.` | Toast |
| `quick.html:937`, `1500` | `Mâm ?` | `Chọn mâm` | Button (chip chọn mâm mobile) |
| `quick.html:944`, `1503` | `Rank ?` | `Chọn rank` | Button (chip chọn rank) |
| `quick.html:971` | `Có tên bị trùng` | `Có tên trùng nhau` | Trạng thái danh sách |
| `quick.html:974` | `Còn ${missCount} người chưa có ${...}` | `Còn ${missCount} người chưa chọn ${...}` | Trạng thái danh sách |
| `quick.html:1055` | `Mỗi người một dòng (tự bỏ số thứ tự và gạch đầu dòng)` | Nhãn: `Danh sách tên` · Helper text: `Mỗi người một dòng. Tự bỏ số thứ tự và gạch đầu dòng.` | Nhãn trường + Helper text |
| `quick.html:1058`, `1074` | `Dán tối đa 10 người. Nếu nhiều hơn sẽ lấy 10 người đầu và báo phần thừa.` | `Tối đa 10 người. Nếu dán nhiều hơn, chỉ lấy 10 người đầu.` | Helper text (dialog dán) |
| `quick.html:1077` | `Nhận ${parsed.length} tên — sẽ điền 10 người đầu và bỏ qua ${parsed.length - 10} người thừa.` | `Có ${parsed.length} tên — chỉ điền 10 người đầu, bỏ qua ${parsed.length - 10} người thừa.` | Trạng thái (dialog dán) |
| `quick.html:1080` | `Đã nhận ${parsed.length} tên hợp lệ.` | `Hợp lệ: ${parsed.length}/10 người.` | Trạng thái (dialog dán) |
| `quick.html:1130`, `1203` | `Hàng ${idx + 1}/10 · Còn ${remaining} người chưa có mâm/rank` | `Người ${idx + 1}/10 · Còn ${remaining} người chưa chọn mâm/rank` | Helper text (sheet chọn mức) |
| `quick.html:1226` | `Chọn bậc rank ở trên. Bậc có nhiều phân hạng sẽ hiện thêm một hàng chọn nhanh.` | `Chọn bậc rank ở trên để chọn phân hạng.` | Helper text (sheet chọn rank) |
| `quick.html:1272`, `1273` | `Sau đổi: cân bằng` / `Sau đổi: chênh ${fmtNum(diff)}đ` | `Cân bằng` / `Chênh ${fmtNum(diff)}đ` | Nhãn phụ ứng viên đổi chỗ |
| `quick.html:1299` | `Đổi với ${side === 'blue' ? 'Đội Đỏ' : 'Đội Xanh'} (5 người)` | `Đổi chỗ với ${side === 'blue' ? 'Đội Đỏ' : 'Đội Xanh'}` | Tiêu đề nhóm (sheet đổi chỗ) |
| `quick.html:1343` | `Đã đổi ${me.name} và ${targetName}.` | `Đã đổi chỗ ${me.name} và ${targetName}.` | Thanh Hoàn tác (Undo) |
| `quick.html:1354` | `· Đã đổi thủ công` | `· Chỉnh tay` | Văn bản chia sẻ |
| `quick.html:1373`, `1681` | `Gửi đội hình` | `Chia sẻ đội hình` | Tiêu đề dialog / Button |
| `quick.html:1384` | `Không sao chép tự động được — nội dung đã được chọn sẵn, bạn hãy sao chép tay.` | `Không thể tự sao chép. Nội dung đã chọn sẵn — hãy sao chép thủ công.` | Lỗi (fallback clipboard) |
| `quick.html:1437` | `Có tên bị trùng — sửa để tránh nhầm khi chia đội.` | `Có tên trùng nhau. Hãy sửa lại trước khi chia đội.` | Toast lỗi |
| `quick.html:1440` | `Còn thiếu ${10 - info.filledCount} người để đủ 10.` | `Thiếu ${10 - info.filledCount} người để đủ 10.` | Toast lỗi |
| `quick.html:1448` | `Còn ${info.missingLevelAll} người chưa có ${...}.` | `Còn ${info.missingLevelAll} người chưa chọn ${...}.` | Toast lỗi |
| `quick.html:1468` | `Đã chia đội xong.` | `Đã chia đội.` | Toast |
| `quick.html:1486` | `Mâm 1 mạnh nhất · 5 mới chơi` | `Mâm 1 mạnh nhất · Mâm 5 mới chơi` | Helper text (đầu bảng danh sách) |
| `quick.html:1489` | `Không cần chọn mức` | `Chia ngẫu nhiên 5v5` | Helper text (đầu bảng danh sách) |
| `quick.html:1612` | `Điền đủ 10 người bên trái rồi bấm Chia đội. Sau khi chia, bạn có thể chạm vào từng người để đổi đội và gửi đội hình ngay.` | `Nhập đủ 10 người rồi bấm Chia đội. Sau đó có thể đổi chỗ và chia sẻ đội hình.` | Empty state |
| `quick.html:1643` | `Đổi` | `Đổi chỗ` | Button (hàng kết quả) |
| `quick.html:1659` | `Đã đổi tay` | `Chỉnh tay` | Badge trạng thái |
| `quick.html:1663` | `Danh sách đã thay đổi — bấm Chia lại để cập nhật đội hình mới.` | `Danh sách đã thay đổi. Bấm Chia lại để cập nhật đội hình.` | Thông báo trạng thái |
| `quick.html:1760` | `Tên người chơi, mức đã chọn và kết quả hiện tại sẽ bị xóa sạch.` | `Toàn bộ tên, mâm/rank và kết quả chia đội sẽ bị xóa.` | Nội dung dialog xác nhận |

### 5. `docs/flow-mock/room.html`

| File:dòng | Chữ hiện tại | Chữ mới | Loại thành phần |
| --- | --- | --- | --- |
| `room.html:1311` | `Thể thức, phong cách` | `Thể thức, tính chất` | Mô tả bước (stepper) |
| `room.html:1312` | `Gom và xếp 5v5` | `Đủ 10 người, chia 5v5` | Mô tả bước (stepper) |
| `room.html:1314` | `Ghi nhận và ván tiếp` | `Lưu kết quả, đấu tiếp` | Mô tả bước (stepper) |
| `room.html:1317` | `Xếp ngẫu nhiên đều hai bên` | `Chia ngẫu nhiên hai đội 5v5` | Mô tả công cụ chia đội |
| `room.html:1325`, `1326`, `1327` | `Thắng 2/3/4 ván trước là thắng` | `Chạm 2/3/4 ván thắng` | Mô tả thể thức (`MODE_INFO`) |
| `room.html:1830`, `1832` | `Xác nhận cấu hình?` / `Xác nhận` | `Lưu cấu hình phòng?` / `Lưu cấu hình` | Tiêu đề & Button dialog xác nhận |
| `room.html:1851` | `Chọn đủ hai mục rồi xác nhận. Trong lúc này mọi người vẫn vào phòng được (${...} người đã vào).` | `Chọn thể thức và tính chất trận. Mọi người vẫn có thể vào phòng trong lúc này (${...} người trong phòng).` | Helper text (cấu hình trận) |
| `room.html:1858`, `1859`, `2699`, `4250` | `2. Phong cách chơi` / `Phong cách chơi` / `phong cách chơi` | `2. Tính chất trận` / `Tính chất trận` / `tính chất trận` | Nhãn trường / `aria-label` / Hint |
| `room.html:1929` | `Đã hoàn tác đổi người.` | `Đã hoàn tác đổi chỗ.` | Toast |
| `room.html:2095` | `Loạt sẽ ghi là dở dang, các ván đã xác nhận vẫn được giữ và tính vào xếp hạng. Sau đó bạn có thể chơi tiếp hoặc đóng phòng.` | `Loạt được ghi nhận là đã dừng; các ván đã lưu vẫn giữ nguyên và tính vào xếp hạng. Sau đó bạn có thể đấu tiếp hoặc đóng phòng.` | Nội dung dialog xác nhận |
| `room.html:2104` | `Đã dừng loạt (${score}). Bạn có thể chơi tiếp hoặc đóng phòng.` | `Đã dừng loạt (${score}).` | Toast |
| `room.html:2111`–`2114` | `Hủy ván ${state.gameNo}?` với nút thoát `Hủy` từ `kit.js` | Đổi nút thoát của dialog này thành `Quay lại` (giữ nút đỏ `Hủy ván`) | Button (dialog xác nhận) |
| `room.html:2148` | `Đã cho ${p.name} xuống hàng chờ.` | `Đã chuyển ${p.name} xuống hàng chờ.` | Toast |
| `room.html:2155`–`2157` | `Nhận điều hành phòng này?` / `${...} chưa vào phòng. Bạn sẽ cầm quyền chia đội, bắt đầu trận và nhập kết quả.` / `Nhận điều hành` | `Nhận quyền chủ phòng?` / `${...} chưa vào phòng. Bạn sẽ có quyền chia đội, bắt đầu trận và nhập kết quả.` / `Nhận quyền chủ phòng` | Dialog xác nhận |
| `room.html:2174` | `Bạn (${state.hostName}) đang điều hành phòng này.` | `Bạn đang là chủ phòng.` | Toast |
| `room.html:2183` | `Đã sao chép lời gọi thiếu ${need} người kèm link phòng.` | `Đã sao chép tin nhắn mời kèm link phòng.` | Toast |
| `room.html:2206` | `Đổi cách chia sẽ xóa bản chia đội hiện tại và đưa 10 người về danh sách để chia lại.` | `Bản chia đội hiện tại sẽ bị xóa để chia lại 10 người.` | Nội dung dialog xác nhận |
| `room.html:2340` | `Đã mời ${p.name} ra khỏi phòng.` | `Đã xóa ${p.name} khỏi phòng.` | Toast |
| `room.html:2348`–`2350` | `Mời ${p.name} ra khỏi phòng?` / `Mời ra` | `Xóa ${p.name} khỏi phòng?` / `Xóa khỏi phòng` | Dialog xác nhận |
| `room.html:2532`, `2608` | `Còn ${remaining} người chưa có mâm/rank` | `Còn ${remaining} người chưa chọn mâm/rank` | Helper text (sheet chọn mức) |
| `room.html:2666`, `2667` | `Loạt đã xong. Bấm Chơi tiếp để đánh lên hoặc đổi thể thức.` / `Loạt đã dừng. Bấm Chơi tiếp để chọn thể thức khác.` | `Loạt đã xong. Bấm Đấu tiếp để nâng BO hoặc bắt đầu lượt mới.` / `Loạt đã dừng. Bấm Đấu tiếp để chọn thể thức mới.` | Helper text (Thông tin phòng) |
| `room.html:2690`, `2701` | `Chưa xác nhận cấu hình.` / `Chủ phòng đang cấu hình.` | `Chưa cấu hình.` / `Chủ phòng đang thiết lập.` | Trạng thái (Thông tin phòng) |
| `room.html:2707`, `2710` | `Quyền vào phòng` | `Quyền riêng tư` | Nhãn trường / `aria-label` |
| `room.html:2714` | `Ai cũng thấy phòng và vào được.` / `Chỉ thành viên cộng đồng và người có link vào được.` / `Chỉ người có link mời vào được.` | `Mọi người đều thấy và vào được.` / `Chỉ thành viên cộng đồng hoặc người có link mời mới vào được.` / `Chỉ người có link mời mới vào được.` | Helper text (Quyền riêng tư) |
| `room.html:2775` | `Đã đổi phong cách sang ${...}.` | `Đã đổi tính chất trận sang ${...}.` | Toast |
| `room.html:2836` | `Thiếu mức` | `Thiếu mâm` hoặc `Thiếu rank` (theo `state.tool`) | Nhãn phụ ứng viên đổi chỗ |
| `room.html:2841`, `2842` | `Sau đổi: cân bằng` / `Sau đổi: chênh ${fmtNum(diff)}đ` | `Cân bằng` / `Chênh ${fmtNum(diff)}đ` | Nhãn phụ ứng viên đổi chỗ |
| `room.html:2853`, `3968` | `Vào ván này` / `Vào ván` | `Ván này` | Badge trạng thái |
| `room.html:2863`, `2877`, `2884` | `Đổi với Đội Đỏ/Xanh` / `Đổi` / `Đổi với hàng chờ` | `Đổi chỗ với Đội Đỏ/Xanh` / `Đổi chỗ` / `Đổi chỗ với hàng chờ` | Tiêu đề nhóm & nhãn phụ |
| `room.html:2914`, `2929` | `Thay chỗ` | `Thay vào` | Nhãn phụ (đồng nhất dòng 2896, 4381) |
| `room.html:2959` | `Cho xuống hàng chờ` | `Chuyển xuống hàng chờ` | Button (sheet người chơi) |
| `room.html:2964` | `Mời khỏi phòng` | `Xóa khỏi phòng` | Button (sheet người chơi) |
| `room.html:2965` | `Bạn đang cầm phòng nên không thể mời chính mình ra.` | `Bạn đang là chủ phòng.` | Helper text (sheet người chơi) |
| `room.html:3020` | `Bấm lần nữa để mời ${p.name} ra` | `Bấm lần nữa để xóa ${p.name}` | Button xác nhận 2 chạm |
| `room.html:3085` | `Lưu người cuối` / `Lưu và sang người tiếp theo` | `Hoàn tất` / `Lưu & tiếp theo` | Button (sheet đường/tướng) |
| `room.html:3150` | `Sau khi bắt đầu, đội hình và hai bên sẽ khóa cố định — không đổi người được nữa.` | `Đội hình hai bên sẽ khóa sau khi bắt đầu và không thể đổi người.` | Cảnh báo (dialog bắt đầu) |
| `room.html:3212`, `4292`, `4306` | `Gửi đội hình` | `Chia sẻ đội hình` | Tiêu đề dialog / Button |
| `room.html:3223` | `Không sao chép tự động được — nội dung đã được chọn sẵn, bạn hãy sao chép tay.` | `Không thể tự sao chép. Nội dung đã chọn sẵn — hãy sao chép thủ công.` | Lỗi (fallback clipboard) |
| `room.html:3288` | `VD: 7731 0458 2210 (để trống nếu không cần)` | `VD: 7731 0458 2210` | Placeholder (đã có badge `Không bắt buộc`) |
| `room.html:3292`, `3385`, `4219` | `Kết quả do chủ phòng khai báo, chưa xác minh từ trò chơi.` / `Chủ phòng khai báo, chưa xác minh từ trò chơi.` | `Kết quả do chủ phòng nhập, chưa xác minh từ game.` | Checkbox / Helper text |
| `room.html:3455`, `4342` | `Chơi tiếp` | `Đấu tiếp` | Tiêu đề dialog / Button |
| `room.html:3460` | `Đánh tiếp loạt này` | `Nâng loạt hiện tại` | Tiêu đề nhóm (dialog đấu tiếp) |
| `room.html:3467` | `Xác nhận` | `Bắt đầu` | Button (dialog đấu tiếp) |
| `room.html:3513`, `3514` | `...được lưu trong Đã chơi...` / `Phòng sẽ khép lại và không mở thêm ván.` | `...được lưu trong Đã đấu...` / `Phòng sẽ đóng và không thể tạo thêm ván.` | Nội dung dialog xác nhận |
| `room.html:3572`, `3973`, `4695` | `Đang gom người` | `Chờ đủ người` | Badge / `aria-label` / Option thanh Mock |
| `room.html:3575` | `Vừa xong ván` | `Đã xong ván` | Badge trạng thái |
| `room.html:3585` | `đủ 10 suất` | `đủ 10 người` | Thông tin màn lời mời |
| `room.html:3590`–`3592`, `3640`–`3645` | `← ${communityName}` / `← Phòng` (giống nhau trên desktop và mobile) | Desktop: Breadcrumb `Cộng đồng / ${communityName} / ${roomName}` hoặc `Phòng / ${roomName}` · Mobile: giữ `← ${communityName}` hoặc `← Phòng` | Breadcrumb |
| `room.html:3607` | `Chủ kèo` | `Chủ phòng` | Nhãn thông tin (màn lời mời) |
| `room.html:3657` | `Đã kết thúc` | `Đã đóng` | Badge trạng thái (đồng nhất dòng 3571) |
| `room.html:3679`, `3684` | `Nhận điều hành phòng` / `Nhận điều hành` | `Nhận quyền chủ phòng` | `aria-label` / Button |
| `room.html:3682` | `Là quản trị viên, bạn có thể nhận điều hành để chia đội và mở ván cho anh em.` | `Bạn có thể nhận quyền chủ phòng để chia đội và bắt đầu trận.` | Helper text (banner quản trị) |
| `room.html:3692` | `Đang chờ ${hostWaitName} vào chia đội. Khi có mặt, quản trị viên cũng có thể nhận điều hành thay.` | `Đang chờ ${hostWaitName} vào phòng. Quản trị viên cũng có thể nhận quyền chủ phòng thay.` | Thông báo trạng thái |
| `room.html:3747` | `Bạn đã có mặt · suất #${pos + 1}` | `Bạn đã vào phòng · Vị trí #${pos + 1}` | Tiêu đề thẻ trạng thái `Bạn` |
| `room.html:3750` | `Đã đủ 10 người có mặt — chờ chia đội.` / `Đang gom người có mặt (thiếu ${...} người).` | `Đã đủ 10 người — chờ chia đội.` / `Chờ đủ 10 người (thiếu ${...}).` | Mô tả thẻ `Bạn` |
| `room.html:3754` | `Đang gom người — bạn chờ lượt sau.` | `Chờ đủ người — bạn ở hàng chờ lượt sau.` | Mô tả thẻ `Bạn` |
| `room.html:3773` | `Chờ chủ phòng chuẩn bị ván tiếp.` / `Chờ chủ phòng chơi tiếp hoặc đóng phòng.` | `Chờ chủ phòng mở ván tiếp theo.` / `Chờ chủ phòng đấu tiếp hoặc đóng phòng.` | Mô tả thẻ `Bạn` |
| `room.html:3779` | `Chủ phòng đang chia đội cho 10 người có mặt đầu tiên.` | `Chủ phòng đang chia đội cho 10 người vào sớm nhất.` | Mô tả thẻ `Bạn` |
| `room.html:3872` | `Tìm thành viên, gõ tên khách hoặc dán danh sách…` | `Tìm thành viên, nhập tên khách hoặc dán danh sách…` | Placeholder |
| `room.html:3900` | `Đang loạt ${...} — giữ hai bên, dùng Đổi từng người nếu cần` | `Đang trong loạt ${...}. Giữ nguyên hai đội, bấm Đổi chỗ nếu cần thay người.` | Helper text |
| `room.html:3902`, `3980` | `${inGame.length}/10 có mặt` / `${inGame.length}/10 suất` | `${inGame.length}/10 người` | Badge đếm người |
| `room.html:3925`, `4365` | `Mâm ?` | `Chọn mâm` (riêng dòng 4365 hiển thị tĩnh trên hàng chờ: `Chưa chọn mâm`) | Button / Nhãn phụ |
| `room.html:3930`, `4367` | `Rank ?` | `Chọn rank` (riêng dòng 4367 hiển thị tĩnh trên hàng chờ: `Chưa chọn rank`) | Button / Nhãn phụ |
| `room.html:3968`, `4382` | `Mời ra` | `Xóa` *(kèm `aria-label="Xóa ${esc(p.name)} khỏi phòng"`)* | Button (hàng người chơi / hàng chờ) |
| `room.html:3976`, `3977` | `Thiếu ${need} người để đủ 10 vào ván. Mời thêm thành viên hoặc gõ tên khách bên dưới.` / `Mời thêm người` | `Thiếu ${need} người để đủ 5v5. Mời thêm hoặc nhập tên bên dưới.` / `Mời vào phòng` | Thông báo thiếu người / Button |
| `room.html:3985` | `10 người có mặt vào ván này` / `10 người đầu vào ván này` | `Danh sách ván này (${inGame.length}/10)` | Tiêu đề bảng gom người |
| `room.html:3986` | `Báo danh sớm → dự bị → vào tự do` | `Ưu tiên: đăng ký sớm → dự bị → vào sau` | Helper text |
| `room.html:3988` | `Chưa có ai có mặt trong phòng.` | `Chưa có ai trong phòng.` | Empty state |
| `room.html:4027` | `Đổi` | `Đổi chỗ` | Button (hàng đội hình) |
| `room.html:4194`, `4208` | `Loạt ${...} dở dang (...)` / `Dở dang` | `Loạt ${...} đã dừng (...)` / `Đã dừng` | Tiêu đề kết quả / Badge trạng thái |
| `room.html:4236` | `...vào mục Đã chơi và cập nhật bảng Xếp hạng...` | `...vào mục Đã đấu và cập nhật Xếp hạng...` | Mô tả phòng đã đóng |
| `room.html:4264` | `Thiếu ${need} người` *(nhãn nút chính khi khóa)* | Giữ nhãn nút là `Chia đội` (trạng thái `disabled`) | Button |
| `room.html:4266`, `4269` | `Cần thêm ${need} người có mặt nữa để chia 5v5.` / `Đã đủ 10 người có mặt. Bấm Chia đội để xếp ngay 5v5.` | `Thiếu ${need} người để đủ 5v5.` / `Đã đủ 10 người. Bấm Chia đội để xếp 5v5.` | Helper text (thanh hành động) |
| `room.html:4303` | `Chạm tên để sửa Đường / Tướng. Xong ván thì nhập kết quả.` | `Chọn tên để xếp đường và tướng. Xong ván thì nhập kết quả.` | Helper text (thanh hành động) |
| `room.html:4324` | `Giữ đội, chơi tiếp` | `Giữ đội, đấu tiếp` | Button |
| `room.html:4333` | `Chuẩn bị ván tiếp` | `Ván tiếp theo` | Button |
| `room.html:4339` | `...Đánh tiếp lên ${...}, đổi thể thức hoặc đóng phòng.` | `...Nâng lên ${...}, đổi thể thức hoặc đóng phòng.` | Helper text |
| `room.html:4390`, `4392`, `4393` | `Người báo danh chưa tới` / `Chưa tới (${...})` / `Không chiếm 10 suất` | `Đã đăng ký, chưa vào phòng` / `Chưa vào (${...})` / `Không giữ chỗ ván đầu` | `aria-label` / Tiêu đề / Helper text |

### 6. `docs/flow-mock/community.html`

| File:dòng | Chữ hiện tại | Chữ mới | Loại thành phần |
| --- | --- | --- | --- |
| `community.html:406`, `407`, `408` | `Thắng 2/3/4 ván trước là thắng` | `Chạm 2/3/4 ván thắng` | Mô tả thể thức (`EVENT_MODE_META`) |
| `community.html:446` | `2. Có mặt trong phòng trước giờ hẹn 10 phút khi đã nhận kèo.` | `2. Vào phòng trước giờ hẹn 10 phút khi đã đăng ký kèo.` | Mẫu nội quy mặc định (`DEFAULT_RULES`) |
| `community.html:1699` | `Chọn một tài khoản để báo danh kèo, xem bảng xếp hạng hoặc tạo cộng đồng.` | `Chọn tài khoản để đăng ký kèo, xem bảng xếp hạng hoặc tạo cộng đồng.` | Mô tả dialog đăng nhập |
| `community.html:1769`, `3489`, `3529` | `Số trận` / `Trận` / `${myRow.games} trận` | `Số ván` / `Ván` / `${myRow.games} ván` | Nhãn chỉ số / Tiêu đề cột bảng xếp hạng |
| `community.html:1831` | `Kèo sắp đi` | `Kèo đã đăng ký` | Tiêu đề mục (hồ sơ) |
| `community.html:1842`, `3297`, `3313`, `3411` | `Đã báo danh · suất ${...}` | `Đã đăng ký · Vị trí #${...}` | Badge / Trạng thái đăng ký |
| `community.html:1845` | `Chưa báo danh kèo nào sắp tới.` | `Chưa đăng ký kèo nào.` | Empty state (hồ sơ) |
| `community.html:1950`, `1952` | `Mời ra sẽ xóa ${acc.name} khỏi danh sách thành viên và các kèo sắp tới của cộng đồng.` / `Mời ra khỏi cộng đồng` | `${acc.name} sẽ bị xóa khỏi cộng đồng và các kèo đã đăng ký.` / `Xóa khỏi cộng đồng` | Helper text / Button (quản lý thành viên) |
| `community.html:2011`, `2013`, `2026`, `4948`, `4950`, `4963` | `Mời ${...} ra khỏi cộng đồng?` / `Mời ra` / `Đã mời ${...} ra khỏi cộng đồng.` | `Xóa ${...} khỏi cộng đồng?` / `Xóa khỏi cộng đồng` / `Đã xóa ${...} khỏi cộng đồng.` | Dialog xác nhận & Toast |
| `community.html:2136`, `2145` | `Chủ kèo` / `Người chia đội và nhập kết quả cho kèo này. Chọn thành viên nào cũng được.` | `Chủ phòng` / `Người chia đội, bắt đầu trận và nhập kết quả. Có thể chọn bất kỳ thành viên nào.` | Nhãn trường & Helper text (Tạo kèo) |
| `community.html:2155` | `Ví dụ: Vào sớm 15 phút để gom người và chia mâm cân bằng.` | `Ví dụ: Vào phòng sớm 15 phút để đủ người và chia mâm cân bằng.` | Placeholder (Ghi chú kèo) |
| `community.html:2226` | `Phòng mở chơi ngay cho anh em trong hội.` | `Phòng mở ngay cho thành viên cộng đồng.` | Ghi chú mặc định (Chơi ngay) |
| `community.html:2299`, `2300` | `(${presentCount}/10 có mặt).\nAnh em vào phòng ngay...` / `...người báo danh... Báo danh giữ lượt tại:` | `(${presentCount}/10 trong phòng).\nVào phòng ngay để đủ 10 chia đội:` / `...người đăng ký... Đăng ký tham gia tại:` | Mẫu tin nhắn chia sẻ |
| `community.html:2307` | `Mời người chơi` | `${status === 'open' ? 'Mời vào phòng' : 'Chia sẻ kèo'}` | Tiêu đề dialog |
| `community.html:2311`, `2316`, `2321` | `Chép đoạn tin kèm link bên dưới để gửi vào nhóm Zalo hoặc Discord của cộng đồng.` / `Sao chép tin & link` / `Đã sao chép lời gọi kèm link vào bộ nhớ tạm.` | `Sao chép tin nhắn kèm link để gửi vào Zalo hoặc Discord.` / `Sao chép tin nhắn` / `Đã sao chép tin nhắn mời.` | Helper text / Button / Toast |
| `community.html:2461` | `Đóng ngăn` | `Đóng` | Button (empty state Cần xử lý) |
| `community.html:2597` | `Tìm một hội hợp nhịp chơi ở mục Khám phá hoặc lập cộng đồng riêng cho nhóm bạn.` | `Tìm cộng đồng phù hợp ở mục Khám phá hoặc tạo cộng đồng mới.` | Empty state |
| `community.html:2635` | `đang chơi · ${...} người` | `${c.activeRoom.status === 'ingame' ? 'đang đấu' : 'đang mở'} · ${...} người` | Trạng thái phòng trên thẻ |
| `community.html:2642`, `2645` | `Đã báo danh` / `Chưa báo danh` | `Đã đăng ký` / `Chưa đăng ký` | Trạng thái kèo trên thẻ |
| `community.html:2701` | `Tìm hội chơi cố định, hẹn kèo đều đặn và lưu lại bảng xếp hạng qua từng kèo.` | `Hẹn kèo 5v5 định kỳ, chia đội nhanh và theo dõi xếp hạng cùng cộng đồng.` | Mô tả trang |
| `community.html:2758`, `2775`, `2794` | `Quay lại Cộng đồng` | Desktop: Breadcrumb `Cộng đồng / Tạo cộng đồng` · Mobile: `← Cộng đồng` | Breadcrumb |
| `community.html:2762` | `Bạn cần đăng nhập để lập hội riêng, hẹn lịch kèo và mời đồng đội tham gia.` | `Đăng nhập để tạo cộng đồng, hẹn kèo và mời thành viên.` | Empty state |
| `community.html:2782` | `...chuyển quyền chủ hoặc giải thể cộng đồng hiện tại trong phần Thiết lập.` | `...chuyển quyền chủ hoặc xóa cộng đồng hiện tại trong Thiết lập.` | Thông báo giới hạn |
| `community.html:2817` | `Đã điền sẵn gợi ý, bạn có thể sửa cho hợp với hội mình.` | `Đã điền sẵn mẫu, có thể chỉnh sửa lại.` | Helper text |
| `community.html:2890` | `Cộng đồng này chỉ nhận thành viên khi có lời mời từ người quản lý.` | `Cộng đồng này chỉ tham gia qua lời mời.` | Helper text |
| `community.html:2898`, `3891` | `Cộng đồng` *(chỉ nút quay lại)* | Desktop: Breadcrumb `Cộng đồng / ${c.name}` · Mobile: giữ `← Cộng đồng` | Breadcrumb |
| `community.html:2917` | `Nhịp hoạt động` | `Hoạt động` | Nhãn chỉ số |
| `community.html:2922`, `3257`, `3390`, `3391` | `người báo danh` | `người đăng ký` | Bộ đếm người đăng ký |
| `community.html:2955`, `2956` | `3 việc đầu tiên để bắt đầu` / `Hoàn thiện vài bước nhanh để nhóm bạn vào guồng ngay.` | `Bắt đầu với cộng đồng mới` / `Thực hiện 3 bước sau để sẵn sàng mở kèo đầu tiên.` | Tiêu đề & Mô tả onboarding |
| `community.html:2964` | `1. Mời người` | `1. Mời thành viên` | Tiêu đề bước onboarding |
| `community.html:2977`, `2979` | `Đặt ngày giờ kèo đầu để mọi người báo danh.` / `Hẹn kèo ngay` | `Đặt lịch kèo đầu tiên để thành viên đăng ký.` / `Tạo kèo` | Mô tả & Button onboarding |
| `community.html:3022`, `3023` | `Có mặt trong phòng (${...})` / `Ưu tiên báo danh sớm → dự bị → vào tự do` | `Trong phòng (${...})` / `Ưu tiên: đăng ký sớm → dự bị → vào sau` | Tiêu đề nhóm & Helper text |
| `community.html:3031` | `Hàng chờ có mặt (${...})` | `Hàng chờ (${...})` | Tiêu đề nhóm danh sách |
| `community.html:3036` | `Đã báo danh nhưng chưa tới (${...})` | `Đã đăng ký, chưa vào (${...})` | Tiêu đề nhóm danh sách |
| `community.html:3049`, `3050`, `3054` | `Đánh ván đầu (${...}/10)` / `Theo thứ tự báo danh sớm nhất` / `Chưa có ai báo danh.` | `Ván đầu (${...}/10)` / `Theo thứ tự đăng ký` / `Chưa có ai đăng ký.` | Tiêu đề / Helper text / Empty state |
| `community.html:3059` | `Luân phiên (${...})` | `Chờ lượt (${...})` | Tiêu đề nhóm danh sách |
| `community.html:3083`, `3165`, `3182` | `Đã chơi (${...})` / `Đã chơi` | `Đã đấu (${...})` / `Đã đấu` | Tab phân đoạn & văn bản dẫn chiếu |
| `community.html:3094` | `Chưa có kèo nào đã hoàn thành` | `Chưa có kèo đã đấu` | Empty state |
| `community.html:3116` | `Mới xong tối nay` | `Mới kết thúc` | Badge trạng thái |
| `community.html:3164` | `${...} đã chơi xong (${...} ván)` | `${...} đã kết thúc (${...} ván)` | Tiêu đề banner kết thúc |
| `community.html:3181` | `Tạo kèo đầu tiên để thành viên vào báo danh và giữ chỗ.` | `Tạo kèo đầu tiên để thành viên đăng ký tham gia.` | Empty state |
| `community.html:3209` | `10 người báo sớm nhất đánh ván đầu, còn lại luân phiên.` | `10 người đăng ký sớm nhất vào ván đầu, người đăng ký sau chờ lượt.` | Helper text quy tắc kèo |
| `community.html:3217`, `3218` | `${...}/10 có mặt · ${...} chưa tới` / `${...}/10 có mặt` | `${...}/10 trong phòng · ${...} chưa vào` / `${...}/10 trong phòng` | Bộ đếm người trong phòng |
| `community.html:3240` | `Đang đánh ván ${...}` | `Đang đấu ván ${...}` | Helper text |
| `community.html:3242`, `3243` | `${...} đang điều hành. 10 suất luôn dành cho người có mặt theo thứ tự báo danh.` / `Đang chờ ${...} vào chia đội. 10 suất luôn dành cho người có mặt.` | `Chủ phòng: ${...}. 10 vị trí ván đầu ưu tiên người đã vào phòng theo thứ tự đăng ký.` / `Đang chờ ${...} vào phòng. 10 vị trí ván đầu ưu tiên người đã vào phòng.` | Helper text |
| `community.html:3271`, `3272` | `Nhận điều hành` / `Vào điều hành` | `Nhận quyền chủ phòng` / `Vào phòng` | Button chính trên thẻ kèo |
| `community.html:3275` | `Mời người chơi` *(khi phòng đã mở)* | `Mời vào phòng` | Button phụ |
| `community.html:3279` | `Suất #${heroStatus.slot}` | `Vị trí #${heroStatus.slot}` | Nhãn trạng thái |
| `community.html:3304`, `3323`, `3418` | `Báo danh` | `Đăng ký` | Button |
| `community.html:3307` | `Mời người chơi` *(khi hẹn trước)* | `Chia sẻ kèo` | Button chính (quản lý) |
| `community.html:3319`, `3415` | `Báo danh chính thức` | `Đăng ký chính thức` | Button (từ dự bị lên chính thức) |
| `community.html:3324`, `3419` | `Đăng ký dự bị` | `Dự bị` | Button phụ (cạnh nút `Đăng ký`) |
| `community.html:3332` | `Đang đánh · Ván ${...}` | `Đang đấu · Ván ${...}` | Badge trạng thái |
| `community.html:3348`, `3404` | `Chủ kèo:` | `Chủ phòng:` | Dòng thông tin kèo |
| `community.html:3367`, `3426` | `Hủy báo danh` | `Hủy đăng ký` | Button |
| `community.html:3451` | `Hẹn kèo đầu tiên` | `Tạo kèo đầu tiên` | Button (đồng nhất `Tạo kèo`) |
| `community.html:3468` | `Chăm nhất` | `Nhiều ván` | Tab phân đoạn (Xếp hạng) |
| `community.html:3519` | `Tính theo kết quả chủ phòng khai. Khách không được tính.` | `Tính theo kết quả chủ phòng nhập. Không tính người chơi khách.` | Helper text (Xếp hạng) |
| `community.html:3701` | `Bấm từng người để xem hồ sơ hoặc xếp mâm chia đội.` / `Bấm tên bạn để cập nhật rank và đường sở trường.` | `Chọn thành viên để xem hồ sơ hoặc xếp mâm.` / `Chọn tên bạn để cập nhật rank và đường sở trường.` | Helper text (Thành viên) |
| `community.html:3703` | `Sửa rank & đường của tôi` | `Cập nhật hồ sơ` | Button |
| `community.html:3757` | `Viết bài cho cộng đồng...` | `Viết bài mới…` | Nút mở khung đăng bài |
| `community.html:3833`, `3859`, `4834`, `4836`, `4843` | `Gỡ` / `Gỡ bài chờ duyệt` / `Gỡ bài viết này?` / `Gỡ bài` / `Đã gỡ bài viết.` | `Xóa` / `Xóa bài chờ duyệt` / `Xóa bài viết này?` / `Xóa bài` / `Đã xóa bài viết.` | Button / Dialog xác nhận / Toast |
| `community.html:3851` | `Chưa có bình luận nào. Hãy mở lời đầu tiên.` | `Chưa có bình luận.` | Empty state |
| `community.html:3916` | `đang đánh ván ${...}` / `đã mở · ${...}/10 có mặt` | `đang đấu ván ${...}` / `đã mở · ${...}/10 trong phòng` | Thanh phòng đang mở |
| `community.html:3934` | `Điền một lần để lần sau chia đội khỏi nhập lại.` | `Lưu một lần để tự động áp dụng khi chia đội.` | Helper text (nhắc hồ sơ) |
| `community.html:4001` | `Quay lại ${esc(c.name)}` | Desktop: Breadcrumb `Cộng đồng / ${c.name} / Thiết lập` · Mobile: `← ${c.name}` | Breadcrumb |
| `community.html:4062`, `4063`, `4065`, `4997`, `4999`, `5010` | `Giải thể cộng đồng` / `Giải thể sẽ xóa...` / `Giải thể ${c.name}?` / `Giải thể` / `Đã giải thể cộng đồng ${name}.` | `Xóa cộng đồng` / `Toàn bộ lịch kèo, bảng xếp hạng, bài viết và thành viên của ${c.name} sẽ bị xóa vĩnh viễn.` / `Xóa ${c.name}?` / `Xóa cộng đồng` / `Đã xóa cộng đồng ${name}.` | Tiêu đề / Helper / Button / Dialog / Toast |
| `community.html:4569` | `Đã báo danh · suất ${slot} (ván đầu).` / `Đã báo danh · suất ${slot} (luân phiên).` | `Đã đăng ký · Vị trí #${slot} (ván đầu).` / `Đã đăng ký · Vị trí #${slot} (chờ lượt).` | Toast |
| `community.html:4586` | `Đã đăng ký dự bị. Thiếu người thì bạn được vào thay.` | `Đã đăng ký dự bị.` | Toast |
| `community.html:4603` | `Đã rút tên khỏi kèo này.` | `Đã hủy đăng ký.` | Toast |
| `community.html:4642`–`4647` | `Kèo đang có ${ev.going.length} người báo danh...` *(kèm nút thoát `Hủy` từ `kit.js`)* | `Kèo đang có ${ev.going.length} người đăng ký...` và đổi nút thoát thành `Quay lại` (giữ nút đỏ `Hủy kèo`) | Dialog xác nhận |
| `community.html:4709`–`4712` | `Nhận điều hành phòng này?` / `Chủ kèo chưa có mặt. Bạn sẽ cầm quyền chia đội và bắt đầu trận cho tới khi chuyển lại hoặc đóng phòng.` / `Nhận điều hành` | `Nhận quyền chủ phòng?` / `Chủ phòng chưa vào. Bạn sẽ có quyền chia đội và bắt đầu trận cho tới khi đóng phòng.` / `Nhận quyền chủ phòng` | Dialog xác nhận |

*(Tổng cộng 192 nhóm mục sửa — tương ứng 290 vị trí dòng trên 6 file mock.)*

---

## E. Các điểm cần Owner quyết (5 điểm)

1. **Từ thay thế cho `Báo danh` trên thẻ kèo hẹn trước:**
   - Lựa chọn: `Đăng ký` | `Sẽ tham gia` (giống sự kiện Facebook) | `Nhận kèo`.
   - **Đề xuất:** **`Đăng ký`** — ngắn (2 từ), tách biệt hoàn toàn với `Tham gia` (cộng đồng) và `Vào phòng`, ghép cặp tự nhiên với `Đã đăng ký` / `Hủy đăng ký`.
2. **Thống nhất `Mâm` hay `Tier` giữa mock và app thật (`base-frontend-web/src`):**
   - Lựa chọn: Thuần Việt **`Mâm`** (`Mâm 1`–`Mâm 5`, `Theo mâm`) | Giữ tiếng Anh **`Tier`** (`Tier 1`–`Tier 5`, `Theo Tier`).
   - **Đề xuất:** **Giữ `Mâm`** trên toàn bộ giao diện tiếng Việt vì game thủ Liên Quân dùng hằng ngày; đồng thời cập nhật lại `base-frontend-web/src` để bỏ tình trạng trộn `Tier` và `Mâm`.
3. **Nhãn hành động xóa vĩnh viễn cộng đồng (thay cho `Giải thể cộng đồng`):**
   - Lựa chọn: **`Xóa cộng đồng`** | **`Giải tán cộng đồng`**.
   - **Đề xuất:** **`Xóa cộng đồng`** — nói thẳng hậu quả mất toàn bộ dữ liệu vĩnh viễn theo chuẩn UX (Material/Atlassian/Discord/Facebook). Chỉ chọn `Giải tán cộng đồng` nếu Owner muốn ưu tiên sắc thái quen thuộc của Zalo hơn mức cảnh báo xóa dữ liệu.
4. **Nhãn và cặp giá trị cho `Phong cách chơi` (`Vui vẻ` / `Nghiêm túc`):**
   - Lựa chọn nhãn: **`Tính chất trận`** | Giữ **`Phong cách chơi`**. Lựa chọn giá trị: **`Vui vẻ` / `Nghiêm túc`** | **`Giao lưu` / `Tryhard`**.
   - **Đề xuất:** Nhãn **`Tính chất trận`** với cặp **`Vui vẻ` / `Nghiêm túc`** — đúng tiếng Việt thể thao, không trộn Anh–Việt và khớp sẵn với `RoomModesWizard.tsx` của app thật.
5. **Thống nhất `Chủ phòng` cho cả kèo hẹn trước hay giữ riêng `Chủ kèo` ở tab Lịch kèo:**
   - Lựa chọn: Thống nhất một từ **`Chủ phòng`** xuyên suốt | Giữ **`Chủ kèo`** ở thẻ kèo trước khi mở phòng và **`Chủ phòng`** khi phòng đã mở.
   - **Đề xuất:** Thống nhất **`Chủ phòng`** xuyên suốt để người chơi chỉ cần nhớ đúng 2 tầng vai trò (`Chủ cộng đồng` và `Chủ phòng`), đồng thời bỏ hoàn toàn `cầm phòng` và `điều hành`.
