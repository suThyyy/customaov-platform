# Cấp quyền Admin, và thẻ "Tạo phòng nhanh"

Cập nhật: 11/12/2026 · Đặc tả cho task V4, V5, V6 trong `TASKS.md`. Chưa có code.

**Tóm tắt:** Super Admin có trang `/platform-admin` để tìm tài khoản, cấp hoặc thu quyền Admin, và xem lịch sử. Thẻ "Tạo phòng nhanh" ở trang chủ đổi thành "Tham gia kèo" vì người mới không tạo được phòng.

## 1. Vai trò

| Vai trên web | Giá trị trong `profiles.role` | Làm được |
|---|---|---|
| Super Admin | `admin` | Quản lý hệ thống, cấp quyền Admin; có mọi quyền của Admin |
| Admin | `organizer` | Tạo phòng, cộng đồng, giải đấu |
| User | `player` | Đăng ký, đăng nhập, tham gia, đề xuất kèo |

Tên trên web và trong database lệch nhau: `admin` trong database là **Super Admin**. Quyền chỉ có hiệu lực khi `role_approved_at` khác null.

## 2. Hiện trạng

- `/platform-admin` đã có route, chỉ Super Admin vào được, nội dung đang để trống.
- `assign_platform_role(...)` đã có và ghi nhật ký vào `platform_role_audit`, nhưng chỉ người vận hành database gọi được. Giữ nguyên hàm này và bảng nhật ký.
- Web chưa có RPC nào để liệt kê tài khoản hay đổi quyền.

## 3. Luồng

1. Super Admin mở menu tài khoản, chọn **Quản trị nền tảng**.
2. Tìm theo tên hiển thị hoặc tên trong game, lọc **Tất cả / Admin / User**.
3. Bấm **Cấp quyền Admin** hoặc **Thu quyền Admin**, nhập lý do, xác nhận.
4. Danh sách và lịch sử cập nhật. Máy chủ áp quyền mới ngay; giao diện của người kia đổi ở lần làm mới quyền kế tiếp.

## 4. Quy tắc

| # | Quy tắc |
|---|---|
| A1 | Chỉ Super Admin đã duyệt gọi được. Máy chủ kiểm tra, không dựa vào việc ẩn nút. |
| A2 | Web chỉ đổi giữa User và Admin. Không cấp, không thu Super Admin, không tự đổi quyền mình. Super Admin vẫn do người vận hành database đặt. |
| A3 | Lý do bắt buộc, 3–200 ký tự. |
| A4 | Gửi kèm vai đang thấy; nếu người khác vừa đổi thì báo `role_changed` và tải lại. |
| A5 | Tài khoản ẩn danh không hiện và không cấp quyền được. |
| A6 | Không trả email về web. Phân biệt người trùng tên bằng tên trong game. |
| A7 | Thu quyền Admin: họ mất quyền điều hành các phòng thường đang mở, kể cả phòng đang đấu. Hộp xác nhận phải ghi rõ số phòng đang mở. Cộng đồng họ làm chủ và phòng của kèo không bị ảnh hưởng. |

## 5. Màn hình `/platform-admin`

```
Quản trị nền tảng
Cấp hoặc thu quyền Admin. Admin tạo được phòng, cộng đồng và giải đấu.

[ Tìm theo tên hoặc tên trong game ]
[Tất cả] [Admin] [User]

┌ Minh Anh   minhanh.aov    [User]    [Cấp quyền Admin] ┐
├ Huy        huyaov         [Admin]   [Thu quyền Admin] ┤
├ suthy      suthy (Bạn)    [Super Admin]               ┤
└────────────────────────────────────── [Xem thêm] ─────┘

Lịch sử gần đây
11/12 10:30 · suthy cấp quyền Admin cho Huy · Lý do: tổ chức giải
```

- Dưới 768px mỗi người là một thẻ, nút xuống dòng riêng.
- Có đủ trạng thái đang tải, lỗi kèm Thử lại, không tìm thấy.

| Chỗ | Chữ |
|---|---|
| Xác nhận cấp | `Cấp quyền Admin cho [Tên]?` · `[Tên] sẽ tạo được phòng, cộng đồng và giải đấu.` |
| Xác nhận thu | `Thu quyền Admin của [Tên]?` · `[Tên] không tạo mới được nữa và mất quyền điều hành [N] phòng đang mở.` Nếu N = 0 thì bỏ vế sau. |
| Toast | `Đã cấp quyền Admin cho [Tên].` · `Đã thu quyền Admin của [Tên].` |
| Lỗi `role_changed` | `Quyền của người này vừa thay đổi. Hãy xem lại danh sách.` |

## 6. Contract kỹ thuật

Migration mới: `20261211_14_platform_role_admin.sql`. Chỉ phụ thuộc `20261123_01`, `20261123_02` và bảng phòng, nên có thể apply độc lập với `_10`–`_12`. Apply cần Owner duyệt riêng.

| RPC | Trả về |
|---|---|
| `list_platform_accounts(p_query text, p_role text, p_limit int, p_offset int)` | `{ total, items: [{ user_id, display_name, handle, avatar_url, role, is_self, open_rooms }] }`, tối đa 50 mỗi lần |
| `set_platform_role(p_target uuid, p_expected_role text, p_role text, p_reason text)` | `void` |
| `list_platform_role_audit(p_limit int)` | `[{ changed_at, actor_name, target_name, old_role, new_role, reason }]`, mới nhất trước, tối đa 50 |

- Cả ba: SECURITY DEFINER, chủ là `postgres`, đặt `search_path`, chỉ cấp EXECUTE cho `authenticated`. Kiểm quyền bằng helper `require_super_admin()` không cấp cho client, khóa `for share` dòng `profiles` của người gọi như `require_room_organizer`.
- `set_platform_role` khóa dòng đích, so `p_expected_role`, rồi gọi `assign_platform_role` với operator `super_admin:<uid>`. `assign_platform_role` là SECURITY INVOKER và đòi `current_user = 'postgres'`; gọi từ hàm DEFINER của `postgres` thì điều kiện này đúng. **Phải có test chứng minh.** Không nới quyền hàm cũ.
- `actor_name` lấy từ uid trong `operator_reference`; dòng cũ do database ghi hiện **Hệ thống**.
- Mã lỗi: `not_super_admin`, `cannot_target_super_admin`, `cannot_target_self`, `role_changed`, `not_found`, `invalid_input`.

**Mode mock:** danh sách tài khoản mẫu ở `src/mocks/platformAccounts.ts`, lưu localStorage. Cấp quyền trong mock chỉ đổi danh sách này, không đổi ô "Vai trò kiểm thử". Mode `supabase` chưa có RPC thì báo chưa sẵn sàng, không thay bằng dữ liệu mẫu.

## 7. Thẻ "Tạo phòng nhanh" ở trang chủ

`HomeGuest.tsx:176` dẫn khách tới đăng nhập rồi `/rooms/new`, User sẽ gặp thông báo không có quyền.

| Chỗ | Hiện tại | Đổi thành |
|---|---|---|
| Thẻ tính năng | `Tạo phòng nhanh` → đăng nhập → `/rooms/new` | `Tham gia kèo` · `Vào cộng đồng, đăng ký kèo có sẵn hoặc đề xuất kèo của bạn.` → `/communities` |
| Biểu tượng | `SquarePlus` | `UsersRound` |
| Bước hướng dẫn (dòng 41) | `Tạo phòng & mời bạn` | `Vào phòng & gọi bạn bè` |
| Câu mở đầu (dòng 153), dashboard (`HomeUser.tsx:126`) | Bắt đầu bằng `Tạo phòng, ...` | Bắt đầu bằng `Vào phòng, ...` |
| `/rooms/new` khi không đủ quyền | `Bạn không có quyền truy cập chức năng quản trị này.` | Giữ câu này, thêm nút `Về trang chủ` |

Chữ "đề xuất kèo" trong thẻ chỉ đúng khi V3 xong. Nếu V6 làm trước, dùng `Vào cộng đồng và đăng ký kèo có sẵn.`

## 8. Tiêu chí nghiệm thu

1. Admin, User, khách và phiên ẩn danh gọi cả ba RPC đều bị từ chối.
2. Super Admin cấp rồi thu quyền: người kia tạo được rồi không tạo được phòng, kiểm tra ở máy chủ.
3. Đổi quyền Super Admin khác, đổi quyền chính mình, cấp Super Admin: đều bị từ chối.
4. Thiếu lý do hoặc sai vai đang thấy: bị từ chối, không ghi nhật ký.
5. Mỗi lần đổi thành công có đúng một dòng nhật ký, đúng người thực hiện.
6. Gọi trực tiếp `assign_platform_role` từ web vẫn bị từ chối.
7. Trang chạy ở 390/768/1280/1440, không tràn ngang, dùng được bằng bàn phím.
8. User bấm hết các thẻ ở trang chủ không gặp trang báo thiếu quyền.
