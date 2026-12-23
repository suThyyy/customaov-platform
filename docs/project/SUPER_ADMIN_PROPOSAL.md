# Super Admin: khảo sát và đề xuất

Cập nhật: 22/12/2026 · **Owner đã duyệt, đã code xong ở local** (Giai đoạn 3E trong `TASKS.md`), chưa apply Supabase. Mục 1 mô tả hiện trạng trước khi làm. File này mở rộng `PLATFORM_ADMIN_FLOW.md` (chỉ mới có phần cấp quyền Admin, task V4–V5).

**Tóm tắt:** Đưa mọi thứ là *dữ liệu và lựa chọn* (tài khoản, giới hạn, danh mục, chữ, ảnh, màu, thông báo, bật tắt tính năng) vào database, Super Admin sửa ở `/platform-admin`, có hiệu lực không cần build. *Luật chơi, bố cục và bảo mật* vẫn nằm trong code. Làm theo 6 đợt, bắt đầu từ tài khoản và quyền.

Phạm vi khảo sát: source `origin/dev` của hai repo và các trang ở mục 10. Không đọc database thật.

## 1. Hiện trạng dự án

| Mảng | Đang có | Còn thiếu |
|---|---|---|
| Vai trò | Khách, User, Admin, Super Admin; quyền đọc thẳng từ database mỗi lần gọi | Đủ dùng, giữ nguyên |
| Cấp quyền | Hàm `assign_platform_role` và bảng nhật ký `platform_role_audit` | Chỉ chạy được trong SQL Editor; trang `/platform-admin` để trống |
| Khóa tài khoản | Không có | Người phá rối chỉ bị xóa khỏi từng phòng, từng cộng đồng |
| Kiểm duyệt | Báo cáo bài viết, chủ và quản trị cộng đồng xử lý | Chủ cộng đồng vi phạm thì không ai xử lý được |
| Thông báo | Nút chuông luôn có chấm đỏ, bấm vào báo "Sắp có" | Không có bảng dữ liệu nào cho thông báo |
| Danh mục | Tướng: bảng `series_hero_catalog` chỉ có tên. Rank và điểm: viết cứng ở `quick-team/model.ts`. Trang bị, ngọc, phép: JSON trong repo | Game ra tướng mới phải viết SQL (task G7), đổi điểm rank phải build |
| Nội dung | Chữ, ảnh trang chủ, chân trang viết cứng; link Discord, Facebook, YouTube đang là `#` | Mọi thay đổi đều phải build |
| Giao diện | Màu gom về token trong `index.css` | Chưa đổi được lúc chạy; còn 12 dòng ghi thẳng mã màu vàng |

### Vấn đề cần xử lý dù có làm Super Admin hay không

1. **User thường vẫn tạo được giải đấu.** Lệnh `create_tournament` chỉ kiểm tra người gọi là chủ hoặc quản trị *của cộng đồng*, không kiểm tra vai nền tảng (`20261218_16_competition_commands.sql:243`; phía web `/tournaments/new` chỉ cần đăng nhập). Chủ cộng đồng đặt một User làm quản trị là người đó tạo giải được, kể cả Admin đã bị thu quyền. Trái với quyết định 11/12 "chỉ Admin tạo giải".
2. **Số liệu trang chủ là số bịa.** "12.400+ người chơi, 3.800+ phòng, 45 giải" nằm cứng ở `src/mocks/home.ts`. Nên đếm số thật hoặc ẩn đi.
3. **Số migration trong đặc tả cũ đã bị dùng.** `PLATFORM_ADMIN_FLOW.md` đặt tên `_14`, nay `_14`–`_23` thuộc phần giải đấu và phòng. File mới bắt đầu từ `_24`.

## 2. Các sản phẩm khác làm thế nào

| Sản phẩm | Cách làm | Bài học cho mình |
|---|---|---|
| **Battlefy** | 4 bậc: Owner, Admin, Moderator, Bracket Manager. Admin chỉ cấp được bậc dưới; chỉ Owner cấp Admin và xóa tổ chức | Bậc thang rõ, mỗi bậc chỉ quản bậc dưới |
| **Toornament** | 8 quyền bật tắt riêng; khuyên chỉ một người giữ quyền xóa giải và đổi quyền | Tách quyền nguy hiểm ra khỏi quyền hằng ngày |
| **Challengermode, Melee** | Vai theo việc: Caster, Moderator, Admin; Judge, Scorekeeper, Coverage. Melee: nhân sự cấp tổ chức tự có quyền ở mọi giải | Vai trong giải khác vai nền tảng, đừng gộp |
| **Mastodon** | Vai là *gói quyền* sửa được trên web, mỗi vai có số ưu tiên. Không sửa được vai ngang hoặc cao hơn mình. Đóng băng, hạn chế, đình chỉ; đình chỉ giữ dữ liệu 30 ngày; người bị phạt khiếu nại được trong 20 ngày | Mẫu gần nhất với nhu cầu của mình |
| **Discourse** | Quản trị viên sửa cài đặt, bảng màu, banner, nội dung chữ trên web; điều hành viên chỉ lo người dùng và nội dung; có nhật ký thao tác | Tách "vận hành" khỏi "cấu hình" |
| **CTFd** (nền tảng thi đấu) | Trang cấu hình đổi logo, favicon, màu chủ đạo, giờ mở và đóng, sửa trang; thông báo chọn kiểu toast, hộp thoại hoặc im lặng | Đổi giao diện chỉ cần logo và một màu chính là đủ dùng |
| **Firebase Remote Config** | Mỗi lần lưu là một phiên bản, quay lại được; app luôn có giá trị mặc định; không đổi giao diện khi người dùng đang thao tác | Áp dụng nguyên cho phần cấu hình |

Điểm chung: vai xếp bậc hoặc tách theo việc, quyền nguy hiểm giữ cho ít người. Trong tài liệu đã đọc, không thấy sản phẩm nào cho sửa luật thi đấu lõi từ trang quản trị.

FACEIT và start.gg chặn đọc tự động; kết quả tìm kiếm cho thấy FACEIT cũng có 4 bậc (Owner, Senior Admin, Admin, Editor). Chưa tìm thấy trang nào ở Việt Nam công bố chi tiết phần quản trị để so sánh.

**Tự làm hay dùng công cụ sẵn (Directus, Retool)?** Tự làm. Hai công cụ này nối thẳng vào bảng dữ liệu, trong khi luật của mình nằm trong các hàm SQL (khóa phiên bản, nhật ký, khóa ván đã chốt). Sửa thẳng bảng sẽ bỏ qua các luật đó.

## 3. Vai trò và quyền

### Vai trên toàn web: giữ 3 vai

Owner chốt 22/12/2026: không thêm vai mới (đã bỏ đề xuất Host và Điều hành viên). Super Admin tự xử lý báo cáo và khóa tài khoản.

| Quyền | User | Admin | Super Admin |
|---|---|---|---|
| Tham gia phòng, cộng đồng, giải | ✓ | ✓ | ✓ |
| Tạo phòng, cộng đồng, giải đấu | – | ✓ | ✓ |
| Xử lý báo cáo, ẩn nội dung, khóa tài khoản | – | – | ✓ |
| Thông báo hệ thống, danh mục, cài đặt, giao diện | – | – | ✓ |
| Cấp và thu quyền Admin | – | – | ✓ |

Ba vai cố định nên không cần bảng quyền sửa được trên web, cũng không cần màn "Vai trò".

### Vai trong cộng đồng: giữ 3 vai

Chỉ có hiệu lực trong đúng cộng đồng đó. Code hiện có Chủ, Quản trị, Thành viên, không có vai nào khác.

**Tên mới (Owner chốt 22/12/2026, chưa đổi trong code):** Chủ → **Trưởng cộng đồng**, Quản trị → **Phó cộng đồng**. Chỉ đổi chữ hiển thị, giá trị `owner`, `admin` trong database giữ nguyên. Các bảng dưới đây còn dùng tên cũ cho khớp giao diện hiện tại.

| Việc | Thành viên | Quản trị | Chủ |
|---|---|---|---|
| Đăng bài, bình luận, đăng ký kèo, xin lập đội | ✓ | ✓ | ✓ |
| Duyệt thành viên, mời, xếp mâm, xóa thành viên thường | – | ✓ | ✓ |
| Duyệt, ghim, ẩn, xóa bài; đăng thông báo | – | ✓ | ✓ |
| Tạo, sửa, hủy kèo; duyệt đội | – | ✓ | ✓ |
| Sửa tên, nội quy, chế độ tham gia | – | ✓ | ✓ |
| Tạo giải đấu | – | ✓ (lỗi ở mục 1) | ✓ |
| Đặt và gỡ Quản trị, xóa Quản trị, xóa cộng đồng | – | – | ✓ |

Ngoài ra có ba **nhiệm vụ gắn với một việc cụ thể**, không phải vai:

| Nhiệm vụ | Phạm vi | Ai giao |
|---|---|---|
| Chủ phòng của kèo | Một kèo: điều hành phòng đó, kể cả khi chỉ là Thành viên | Chủ hoặc Quản trị chọn khi tạo kèo |
| Đội trưởng | Một đội: thêm, xóa người, nhường chức | Người xin lập đội |
| Ban tổ chức | Một giải | Người tạo giải |

Đề xuất không thêm vai nhỏ: cần người giúp một buổi thì giao làm chủ phòng của kèo, cần người giúp lâu dài thì đặt làm Quản trị.

### Quy tắc

| # | Quy tắc |
|---|---|
| R1 | Máy chủ kiểm tra ở mọi lệnh. Ẩn nút chỉ để giao diện gọn. |
| R2 | Super Admin chỉ quản User và Admin. Không ai tự đổi quyền mình. |
| R3 | Super Admin không cấp hay thu được trên web, vẫn làm trong SQL Editor. Đây cũng là đường cứu khi mất tài khoản. |
| R4 | Mọi thao tác có lý do, ghi nhật ký kèm giá trị trước và sau. Nhật ký không sửa, không xóa được. |
| R5 | Vai trong cộng đồng (Chủ, Quản trị) và trong giải (ban tổ chức, đội trưởng) giữ riêng, không gộp vào vai nền tảng. |
| R6 | Super Admin phải bật xác thực hai lớp (mã từ ứng dụng) trước khi vào trang quản trị. |
| R7 | Không làm "đăng nhập thay người khác". Auth0 cũng đã bỏ tính năng này. |

### Cấp tài khoản Admin

| Cách | Khi nào |
|---|---|
| **Tìm tài khoản rồi cấp quyền Admin** | Người đó đã đăng ký. Cách chính. |
| **Link cấp quyền** | Chưa có tài khoản. Super Admin nhập email, nhận link dùng một lần, hạn 7 ngày, tự gửi qua Zalo. Người nhận đăng ký và xác minh đúng email đó, mở link là thành Admin. |

Không làm chức năng tạo tài khoản kèm mật khẩu: người tạo sẽ biết mật khẩu của người khác, và phải dựng thêm máy chủ giữ khóa bí mật của Supabase. Link cấp quyền không cần khóa đó, cũng không phụ thuộc email. Dịch vụ email mặc định của Supabase chỉ gửi 2 thư mỗi giờ và chỉ tới thành viên dự án, nên **đăng ký có mã OTP cũng cần máy chủ email riêng**; cần kiểm tra project đã cài chưa.

### Khóa tài khoản

| Mức | Tác dụng |
|---|---|
| **Cấm đăng** | Vẫn chơi được, không đăng bài, bình luận |
| **Khóa có hạn** (1, 7, 30 ngày) | Chỉ xem, không ghi được gì |
| **Khóa vĩnh viễn** | Như trên, không hạn; mở lại được |

- Lệnh khóa tài khoản của Supabase không đủ dùng: nó chỉ chặn lần đăng nhập sau, phiên đang mở vẫn chạy. Phải chặn trong database, ở các hàm nhận diện dùng chung (`community_uid`, `require_room_organizer`, `huy9_is_anonymous_session`), kèm test quét hết các hàm mà web gọi được.
- Người bị khóa thấy lý do, thời hạn và cách liên hệ.
- Trước khi khóa hoặc thu quyền, hộp xác nhận liệt kê phòng, cộng đồng, giải họ đang giữ. Giải đấu gắn cứng với một người tổ chức, nên cần thêm thao tác **Gán lại người phụ trách** chỉ dành cho Super Admin; không có nó thì giải bị treo. Người dùng thường vẫn không có chuyển quyền chủ, đúng quyết định 11/12.

## 4. Cái gì đổi được không cần build

| Nhóm | Ví dụ | Có hiệu lực |
|---|---|---|
| **A. Đổi trên web** | Quyền của từng tài khoản, giới hạn, danh mục, thông báo, tên và logo, link mạng xã hội, chữ và ảnh trang chủ, màu, bật tắt tính năng | Lần tải trang kế tiếp; thông báo và bảo trì trong khoảng 1 phút |
| **B. Chọn trong các mẫu có sẵn** | Thứ tự và ẩn hiện khối trang chủ, bộ giao diện, cặp font, thể thức nào được dùng | Như trên. Thêm *mẫu mới* thì phải build |
| **C. Luôn cần code** | Trang mới, bố cục, luật BO, 5v5, thuật toán chia đội, nhánh đấu, luồng phòng, bảo mật | Build và kiểm thử |

Không đưa nhóm C lên web: các luật này liên kết với nhau và với ván đã lưu, đổi một số là hỏng dữ liệu cũ. Cũng không cho nhập CSS hay JavaScript tự do: dán nhầm một đoạn là hỏng web hoặc lộ phiên đăng nhập của mọi người.

### Cách hoạt động

```mermaid
flowchart LR
    A[Super Admin sửa] --> B[Bản nháp]
    B --> C[Xem trước]
    C --> D[Áp dụng: tạo phiên bản mới]
    D --> E[(app_settings)]
    E --> F[Web đọc lúc mở trang]
    E --> G[Hàm SQL đọc khi kiểm tra giới hạn]
    H[Giá trị mặc định trong code] -->|không đọc được máy chủ| F
```

- Mỗi cài đặt khai báo trong code gồm kiểu, giá trị mặc định, khoảng cho phép. Máy chủ từ chối giá trị ngoài khoảng.
- Không đọc được máy chủ thì dùng bản lưu gần nhất, rồi tới mặc định trong code. Web không bao giờ trắng trang vì cấu hình.
- Mỗi lần áp dụng là một phiên bản. **Quay lại bản cũ** tạo phiên bản mới, không xóa lịch sử.
- Giới hạn và bật tắt tính năng phải được kiểm tra trong SQL, không chỉ ẩn trên web.

## 5. Màn quản trị

Khung riêng, có menu trái, dùng component hiện có. Điện thoại dùng được cho việc gấp: khóa tài khoản, đăng thông báo, bật bảo trì. Nạp riêng để người chơi không phải tải thêm.

```
Quản trị nền tảng
├─ Tổng quan     Việc cần xử lý · số liệu thật · thao tác gần đây
├─ Tài khoản     Tìm, lọc, chi tiết · cấp và thu Admin · khóa · link cấp quyền
├─ Kiểm duyệt    Báo cáo · cộng đồng · phòng · giải đấu
├─ Thông báo     Soạn, hẹn giờ, xem trước, lịch sử
├─ Danh mục      Tướng · rank và điểm · mâm · ảnh bìa giải
├─ Giao diện     Logo, màu, trang chủ, chân trang, menu
├─ Cài đặt       Bật tắt tính năng · giới hạn · bảo trì
└─ Nhật ký       Ai, làm gì, lúc nào, trước → sau, lý do
```

### Danh mục

| Danh mục | Sửa được | Khóa lại |
|---|---|---|
| Tướng | Thêm, ảnh, vai trò, tên hiển thị, **Tạm ẩn** (khi game khóa tướng) | Tên gốc và xóa: ván cũ đang lưu theo tên này |
| Rank | Tên, thứ tự, điểm dùng để chia đội | Mã rank |
| Mâm 1–5 | Tên, mô tả, điểm | Số lượng mâm |
| Trang bị, ngọc, phép, phù hiệu | **Nhập file** JSON: kiểm tra, xem khác biệt, rồi áp dụng | Sửa từng dòng: 242 mục, sửa tay dễ sai hơn nhập file |
| Đường | Không | 5 đường là luật game |

Phần nhập file thay đổi quyết định D2 và mục 5 của `GAME_DATA.md` (dữ liệu, ảnh nằm trong repo). **Nên chốt trước khi làm G2**, vì G2 sẽ tải 878 ảnh vào repo. Đề xuất: bộ ảnh hiện tại vẫn vào repo như đã chốt; chỉ ảnh thêm sau đưa lên Supabase Storage.

### Giao diện

| Cho sửa | Cách làm |
|---|---|
| Logo, favicon, ảnh nền trang chủ | Tải lên; giới hạn loại file và dung lượng |
| Màu nhấn | Chọn một màu, hệ thống tự sinh các sắc độ; không cho lưu nếu chữ khó đọc (tương phản dưới 4.5:1) |
| Bộ giao diện | 3–4 bộ dựng sẵn |
| Giao diện sự kiện | Bộ giao diện kèm ngày bắt đầu và kết thúc, hết hạn tự về cũ (Tết, chung kết giải) |
| Trang chủ | Tiêu đề, mô tả, thứ tự và ẩn hiện khối |
| Chân trang, menu | Link mạng xã hội, nhãn, ẩn hiện mục |

Khóa màu đội xanh, đỏ và màu báo lỗi, thành công vì chúng mang nghĩa. Tailwind v4 xuất token thành biến CSS nên đổi được lúc chạy, không phải viết lại component. **Làm sau khi Owner chốt giao diện mới**, nếu không sẽ làm hai lần.

**Cập nhật 22/12:** `dev` đã có giao diện Thiên Quang (`thienQuang.css`). Bản này đổi màu bằng cách ghi đè biến CSS, đúng cơ chế đề xuất ở trên. Ảnh từng trang nằm trong `src/lib/thienQuangArt.json`, muốn đổi phải build, nên thêm mục **Ảnh từng trang** vào màn Giao diện. Còn hơn 100 mã màu ghi thẳng trong các file CSS khác, phải gom về biến trước khi cho đổi màu.

### Thông báo

| Loại | Ai tạo | Hiện ở đâu |
|---|---|---|
| **Thông báo hệ thống** | Super Admin | Thanh trên cùng hoặc hộp thoại, và lưu trong chuông |
| **Thông báo cá nhân** | Tự động: được cấp quyền Admin, được duyệt vào cộng đồng, kèo sắp mở, trận sắp đấu | Chuông |
| **Bảo trì** | Super Admin | Thanh đếm ngược, sau đó chặn thao tác ghi; người đang đấu vẫn nhập được kết quả |

Thông báo hệ thống có: tiêu đề, nội dung, mức (Tin tức, Lưu ý, Khẩn cấp), người nhận (mọi người, theo vai, theo cộng đồng), giờ hiện và ẩn, link, cho tắt hay không. Tối đa một thanh cùng lúc, ưu tiên mức cao. Hộp thoại chỉ dành cho Khẩn cấp. Email và thông báo đẩy để sau.

### Cài đặt

- **Bật tắt tính năng:** đăng ký tài khoản, Chia đội nhanh, tạo phòng, cộng đồng, tạo giải, từng thể thức giải, phát sóng OBS. Tắt là chặn *tạo mới*, việc đang diễn ra vẫn chạy tới hết.
- **Giới hạn:** số phòng mở cùng lúc của mỗi Admin, giờ mở phòng trước kèo (đang là 15 phút), thời gian chờ đổi UID (30 ngày), độ dài bài viết. Giới hạn đã nằm trong cấu trúc bảng (bài 2000 ký tự, hàng chờ 50 người) chỉ hạ xuống được, muốn nâng phải có migration.

### Kiểm duyệt

Super Admin thấy mọi báo cáo, kể cả báo cáo về chính cộng đồng. Thao tác: ẩn nội dung, khóa cộng đồng, đóng phòng, hủy giải. **Không sửa kết quả ván tại đây**; giữ quy trình sửa kết quả riêng đang có. Điều này đổi quyết định 4 của `COMMUNITY_SCOPE.md` (Super Admin không có quyền riêng trong cộng đồng).

## 6. Kỹ thuật

| Bảng mới | Dùng cho |
|---|---|
| `platform_role_invites` | Link cấp quyền (chỉ lưu mã băm, email, hạn) |
| `account_restrictions` | Cấm đăng, khóa, thời hạn, lý do |
| `app_settings`, `app_setting_revisions` | Cài đặt và lịch sử phiên bản |
| `game_ranks`; thêm cột cho `series_hero_catalog` | Danh mục |
| `announcements`, `announcement_reads`, `notifications` | Thông báo |
| `admin_audit` | Nhật ký chung; `platform_role_audit` giữ nguyên |

- Thêm hàm `require_super_admin()` cho mọi lệnh quản trị. Các hàm kiểm tra vai đang có giữ nguyên; kiểm tra vai Admin còn thiếu ở `create_tournament` làm sau (Q2).
- Khi S2 chặn tài khoản bị khóa trong `require_room_organizer` (migration `_12` viết lại, `_18` vá thêm), phải giữ cả hai ngoại lệ: chủ phòng của kèo và ban tổ chức giải.
- Tiếp tục đọc quyền từ database, không đưa vào token đăng nhập như hướng dẫn mẫu của Supabase: vai trong token chỉ đổi khi token làm mới, nên người bị thu quyền vẫn còn quyền một lúc.
- Bảng mới không cấp quyền đọc ghi trực tiếp cho web, chỉ đi qua hàm SQL như phần Cộng đồng. Riêng cấu hình công khai và thông báo có hàm đọc cho khách.
- Mode `mock` có dữ liệu mẫu riêng cho mọi màn. Mode `supabase` chưa có hàm thì báo chưa sẵn sàng.
- Migration đã apply giữ nguyên. Apply từng đợt cần Owner duyệt riêng.

## 7. Thứ tự làm

| Đợt | Nội dung | Phụ thuộc | Xong khi |
|---|---|---|---|
| **S1. Tài khoản và quyền** | V4–V5 (trang Tài khoản, cấp và thu quyền Admin) thêm Nhật ký | – | Cấp và thu quyền trên web, không cần SQL Editor |
| **S2. An toàn** | Xác thực hai lớp, khóa tài khoản, kiểm duyệt, gán lại người phụ trách | S1 | Người bị khóa không ghi được gì, kể cả khi đang mở sẵn web |
| **S3. Cài đặt và thông báo** | Khung cấu hình có phiên bản, bật tắt tính năng, bảo trì, thông báo hệ thống, chuông thật | S1 | Đăng thông báo và tắt một tính năng không cần build |
| **S4. Danh mục** | Tướng, rank, mâm, nhập file | S3 | Thêm tướng mới từ web, chọn được trong phòng; thay G7 |
| **S5. Giao diện và nội dung** | Logo, màu, trang chủ, chân trang, giao diện sự kiện | S3, giao diện mới được chốt | Đổi màu và ảnh trang chủ, quay lại bản cũ được |
| **S6. Mở rộng** | Link cấp quyền, thông báo cá nhân tự động, số liệu tổng quan | S2, S3 | Từng phần duyệt riêng |

S1 đi trước vì mọi đợt sau cần kiểm tra quyền. S2 đi trước S3 vì càng nhiều thứ đổi được từ một tài khoản thì tài khoản đó càng phải an toàn.

## 8. Cần Owner chốt

| # | Câu hỏi | Đề xuất |
|---|---|---|
| Q1 | ~~Thêm vai mới?~~ | **Đã chốt 22/12: không, giữ 3 vai** |
| Q2 | Quản trị cộng đồng mà chỉ là User có được tạo giải không? | **Đã chốt 22/12: sẽ chặn, nhưng làm sau**, chưa xếp đợt |
| Q3 | Super Admin được can thiệp vào mọi cộng đồng? | **Đã chốt 22/12: có**, chỉ để xử lý vi phạm, có lý do và nhật ký |
| Q4 | Làm S1 trước G2–G4 và V2–V3? | **Đã chốt 22/12: có** |
| Q5 | Ai là Super Admin thứ hai? Tài liệu tháng 11 ghi mới có một | **Đã chốt 22/12: Huy Hoàng**. Chưa cấp; cấp bằng SQL Editor khi Owner yêu cầu |
| Q6 | Tách trang quản trị thành web riêng? | Không. Cùng app, đường dẫn `/platform-admin`, khung riêng, nạp riêng bằng `React.lazy`. Xét lại khi có đội vận hành riêng hoặc cần giới hạn theo mạng nội bộ |

## 9. Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Mất tài khoản Super Admin là mất cả hệ thống | Hai lớp xác thực, hai người giữ, đường cứu bằng SQL Editor |
| Cấu hình sai làm hỏng web | Khoảng giá trị cho phép, xem trước, quay lại phiên bản cũ |
| Quá nhiều nút, không ai nhớ | Chỉ thêm cài đặt khi đã có người cần đổi thật; bỏ cờ của tính năng đã ổn định |
| Pháp lý | Nghị định 147/2024 yêu cầu mạng xã hội xác thực tài khoản bằng số điện thoại hoặc số định danh mới được đăng bài, và gỡ nội dung vi phạm trong 24 giờ khi cơ quan chức năng yêu cầu. Chưa rõ dự án có thuộc diện này không, cần hỏi người có chuyên môn. Phần kiểm duyệt ở S2 giúp đáp ứng yêu cầu gỡ bài |

## 10. Nguồn

- Nền tảng giải đấu: [Battlefy](https://help.battlefy.com/en/articles/2616693-what-can-my-staff-do-for-my-organization), [Toornament](https://help.toornament.com/organizer/manage-your-admins-permissions), [Challengermode](https://support.challengermode.com/en/organizing-tournaments1/tournament-roles), [Melee](https://help.melee.gg/docs/staffing/), [FACEIT](https://support.faceit.com/hc/en-us/articles/115000014624-Organizer-admin-permissions) (chỉ đọc được qua kết quả tìm kiếm)
- Cộng đồng: [Mastodon vai trò](https://docs.joinmastodon.org/admin/roles/), [Mastodon kiểm duyệt](https://docs.joinmastodon.org/admin/moderation/), [Discourse quản trị](https://meta.discourse.org/t/site-management-index/308032), [Discourse quyền](https://meta.discourse.org/t/trust-level-permissions-reference/224824)
- Cấu hình: [CTFd giao diện](https://docs.ctfd.io/docs/settings/themes), [CTFd thông báo](https://docs.ctfd.io/docs/notifications/overview), [Remote Config phiên bản](https://firebase.google.com/docs/remote-config/templates), [Remote Config cách nạp](https://firebase.google.com/docs/remote-config/loading), [Feature Toggles](https://martinfowler.com/articles/feature-toggles.html), [Tailwind theme](https://tailwindcss.com/docs/theme)
- Bảo mật: [Supabase phân quyền](https://supabase.com/docs/guides/database/postgres/custom-claims-and-role-based-access-control-rbac), [Supabase quản lý người dùng](https://supabase.com/docs/guides/auth/auth-user-management), [Supabase xác thực hai lớp](https://supabase.com/docs/guides/auth/auth-mfa), [Supabase email](https://supabase.com/docs/guides/auth/auth-smtp), [OWASP phân quyền](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [Auth0 về đăng nhập thay](https://community.auth0.com/t/auth0-user-impersonation/81821/2)
- Pháp lý: [VOV về Nghị định 147](https://vov.vn/xa-hoi/tu-hom-nay-nguoi-dung-mxh-phai-xac-thuc-moi-duoc-dang-bai-binh-luan-post1144421.vov), [VietNamNet về gỡ nội dung](https://vietnamnet.vn/nguoi-dung-mang-xa-hoi-phai-khoa-go-bo-thong-tin-vi-pham-khi-co-yeu-cau-2346475.html)
