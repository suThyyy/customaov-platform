# GAP — Đối chiếu mock, code và backend

Cập nhật: 10/12/2026 · Claude (Opus 5.5) · Task P0-3

**Kết luận:** Chia đội nhanh đã có phần lõi nhưng gần như mọi bước phải sửa theo mock. Phòng đã có backend v2 cho phần lõi, còn thiếu khoảng 10 RPC và có 13 chỗ mock khác quy tắc backend. Cộng đồng chưa có backend nào, app hiện chỉ là bản demo trên trình duyệt.

Owner cần chọn hướng cho các mục ở phần **Quyết định cần Owner chọn** trước khi làm giai đoạn 1–3, nhất là A, B, D, F, H vì chúng đụng quy tắc Room Modes đã apply. Các bảng phía sau ghi từng màn và hành động: đã có, cần sửa hay làm mới; thuộc FE hay BE; dùng RPC nào. Phần cuối đề xuất sửa `TASKS.md`; tôi chưa sửa file đó.

Cách đọc:

- **Đã có:** app thật làm đúng hành vi mock (có thể khác chữ nhỏ). **Cần sửa:** có chức năng nhưng khác hành vi, chữ hoặc bố cục đáng kể. **Làm mới:** chưa có.
- Đường dẫn FE tính từ `base-frontend-web/src/`. **RMC** = `components/domain/room-modes/RoomModesConsole.tsx`, **RMW** = `components/domain/room-modes/RoomModesWizard.tsx`, **Cm** = `pages/Communities.tsx`.
- SQL ở repo `customAOV`, thư mục `db/migrations/`. **`_0N`** = `20261130_0N_*.sql`, **`_09`** = `20261201_09_admin_result_correction.sql`, **`0123_02`** = `20261123_02_room_role_authorization.sql`.
- Số dòng mock lấy từ `docs/flow-mock/*.html`, chỉ để tra cứu.

## Quyết định cần Owner chọn

### Chia đội nhanh

| # | Câu hỏi | Hướng (a) | Hướng (b) |
|---|---|---|---|
| Q-1 | Thuật toán theo mâm/rank | Thêm cách chia "cân nhất có thể" vào `team-core`, tránh lặp đội lần trước, như mock | Giữ `splitBalanced` hiện tại (ngẫu nhiên trong khoảng 40–60%), chấp nhận chênh lớn hơn |
| Q-2 | Cách chia mặc định khi mở trang | Theo mâm, như mock | Ngẫu nhiên, như app |
| Q-3 | Ô ID phòng trong game | Tự lọc ký tự không phải số, tối đa 10 | Gõ tự do như mock (chỉ bàn phím số) |
| Q-4 | Chữ hộp thoại dán danh sách | Theo mock | Theo `COPY-STANDARD.md` (dòng 292–294 khác mock) |
| Q-5 | Mẫu nội dung chia sẻ | Đúng mock (`ID phòng trong game:482913`, không dấu cách) | Thêm dấu cách sau dấu hai chấm. Cả hai bỏ tiền tố "CustomAOV" của app |
| Q-6 | Dòng "Dữ liệu chỉ ở trang này…" của app | Bỏ cho khớp mock | Giữ |
| Q-7 | Xóa danh sách có xóa ID phòng không | Xóa luôn | Giữ như mock |

### Phòng

Bằng chứng SQL đã kiểm trực tiếp cho A, B, F, H.

| # | Chỗ khác nhau | Các hướng |
|---|---|---|
| A | **Ai được tạo phòng.** Mock: ai cũng mở được phòng lẻ. Backend: `create_room_v2` gọi `require_room_organizer(null)` (`_05:8`), chỉ vai `organizer`/`admin` nền tảng đã duyệt; FE chặn `/rooms/new` bằng `RequireRole`. | 1) Giữ backend, mock ghi "chỉ tài khoản tổ chức". 2) Mọi tài khoản thường trú tạo được: phải tách kiểm vai nền tảng khỏi kiểm chủ phòng vì `room_v2_lock` gọi cùng hàm ở mọi lệnh; đổi phân quyền, có nguy cơ spam. 3) Ai cũng tạo phòng Riêng tư; phòng Công khai mới cần vai tổ chức. |
| B | **Cấu hình lúc tạo hay trong phòng.** Backend bắt đủ thể thức, BO, quyền riêng tư, mức độ, cách chia khi tạo (`_05:16-20`); `configure_room_v2` chỉ đổi mức độ và cách chia, chỉ khi OPEN/PREPARING (`_07:128-133`). Mock cấu hình trong phòng, bắt buộc chọn. | 1) Giữ màn tạo phòng, trong phòng chỉ "Sửa cấu hình" trước ván 1 (cần RPC đổi thể thức). 2) Tạo phòng chỉ cần tên, thêm trạng thái "chưa cấu hình": đúng mock nhất, phải sửa trigger và máy trạng thái. 3) Tạo với mặc định (Từng ván, Vui vẻ), FE bắt chủ phòng xác nhận cấu hình trước khi chia; "bắt buộc" chỉ chặn ở FE. |
| C | **Đổi Từng ván ↔ BO trong phòng.** `room_mode` cố định; `rotate_normal_match_v2` chỉ cho NORMAL (`_06:9`). Mock đổi trước ván 1 và sau mỗi loạt. | 1) RPC đổi thể thức cho loạt kế tiếp. 2) Gộp NORMAL thành COMPETITIVE BO1: đơn giản máy trạng thái nhưng mất luồng Giữ/Đổi người riêng. 3) Không cho đổi, muốn đổi thì tạo phòng mới. |
| D | **Lên BO cao hơn.** Mock cho nâng **sau khi** đã có đội thắng, giữ tỷ số. `DISCUSSION-02.md` mục G chỉ cho nâng khi loạt **chưa xong**. Backend đặt `complete` khi đủ ván thắng (`_05:118-119`), plan test có ca "không có ván sau khi đã thắng". | 1) Theo mock: mở lại loạt đã xong, đụng toàn vẹn kết quả và xếp hạng. 2) Theo DISCUSSION-02: chỉ nâng khi loạt dở. 3) Bỏ nâng BO, chỉ cho loạt mới từ 0–0. |
| E | **Đổi quyền riêng tư lúc nào cũng được.** Chưa có RPC. | 1) RPC đổi mọi lúc trừ khi đã đóng (rủi ro thấp, `join_open_room` không kiểm quyền riêng tư). 2) Chỉ trước ván 1. 3) Giữ cố định. |
| F | **Match ID.** Backend bắt buộc (`_05:112`), FE bắt buộc (RMC:109). Mock và TASKS: không bắt buộc. | 1) Cho NULL, sửa kèm `admin_correct_game_match_id` (đang đòi mã cũ khác NULL, `_09:68`). 2) Không bắt buộc ở Vui vẻ, bắt buộc ở Nghiêm túc. 3) Giữ bắt buộc, sửa mock. |
| G | **Tướng/đường điền dở.** Backend: đủ 10 người hoặc trống hết (`_05:113`); "Xếp tự động" chỉ một lần mỗi ván (`_05:81`). Mock cho lưu dở, bấm tự động nhiều lần. | 1) Nới cả hai điều kiện. 2) Giữ backend, FE chặn "Xác nhận kết quả" khi điền dở và nói lý do. 3) Khi xác nhận thì tự bỏ phần dở. |
| H | **"Đổi người" ở Từng ván.** Backend `refresh` chuyển người vừa chơi sang `left`, tức ra khỏi phòng (`_06:13-18`), theo quyết định BR-06 đã duyệt. Mock đưa họ về cuối hàng chờ và tự chia lại. | 1) Thêm hành động `requeue`, giữ `refresh`. 2) Đổi hẳn `refresh` (lật BR-06). 3) Giữ backend, sửa chữ mock. |
| I | **"Chơi tiếp" sau khi xong loạt.** Chuẩn bị từ SERIES_COMPLETE không giữ 10 người cũ (`_04:27-35,53`). Mock giữ nguyên hai đội. | 1) Thêm tùy chọn giữ đội cho `prepare_game_v2`. 2) FE tự đưa 10 người vào lại hàng chờ (nhiều lệnh, có khe tranh chấp). 3) Sửa mock. |
| J | **"Xóa khỏi phòng".** Backend: trạng thái `kicked` cấm vào lại, không tự bù chỗ (`_04:62-68`). Mock: chỉ gỡ khỏi danh sách, tự kéo người chờ vào. | 1) FE gọi kick rồi điền chỗ, popup nói rõ người đó không vào lại được. 2) Tách "Chuyển ra" (vào lại được) khỏi "Cấm". 3) Sửa chữ mock. |
| K | **Sáu vai mock, bốn loại người ở backend.** Backend có chủ phòng (đúng `host_user_id` và có vai tổ chức), thành viên đang ở phòng, tài khoản chưa vào (không đọc được phòng), ẩn danh. Không có quản trị viên phòng, nhận quyền chủ phòng hay xem trước. | 1) Giai đoạn 2 làm bốn vai (chủ phòng, người chơi, hàng chờ, người được mời qua RPC xem trước); quản trị viên sang giai đoạn 3; khách phải đăng nhập. 2) Thêm xem trước cho ẩn danh (lộ tên phòng, tên người qua mã mời). 3) Thêm vai đồng điều hành ngay cho phòng lẻ. |
| L | **Chủ phòng tự là người chơi #1.** `create_room_v2` không thêm chủ phòng làm thành viên. | 1) FE gọi `join_open_room` sau khi tạo. 2) `create_room_v2` thêm luôn. 3) Chủ phòng tự chọn tham gia, như hiện nay. |
| M | **Hủy ván không ghi lịch sử.** Backend cấm xóa ván khi kết quả đã khóa (`_09:51-54`). | 1) Hủy mềm, ẩn khỏi lịch sử người dùng, vẫn lưu để kiểm tra. 2) Hiện trong lịch sử với nhãn "Đã hủy". 3) Xóa cứng (phá bất biến, không nên). |

### Cộng đồng (chốt trong C0)

- Ai được tạo cộng đồng: mock và blueprint cho mọi tài khoản, app chỉ cho admin (`App.tsx:44`, Cm:59).
- Ai được mở phòng gắn kèo: mock cho Chủ/Quản trị cộng đồng, và Chủ phòng của kèo là thành viên bất kỳ. Backend chỉ cho vai tổ chức nền tảng (mục A). Đổi `require_room_organizer` là thay đổi bảo mật, cần duyệt riêng.
- Phòng gắn kèo "tự mở trước 15 phút" cần bộ hẹn giờ mà backend chưa có. `DISCUSSION-02.md` đề xuất mở khi người đầu tiên bấm vào phòng, qua một RPC có khóa.
- Giữ hay bỏ những thứ chỉ app có: tab Tổng quan, tab Giải đấu, cờ Công khai/Riêng tư, vai Super Admin.
- Các đề xuất trong `DISCUSSION-02.md` chưa có trong mock có vào MVP không: kèo "Không thành" sau 60 phút, "Gia hạn +30 phút", cảnh báo trùng giờ, ghi "Vắng N kèo", tự đóng phòng sau 2 giờ.
- Số phận nhánh `feat/community_mock_UI` của Huy Hoàng (xem mục Cộng đồng).

## Chia đội nhanh (`/quick-team`, chỉ FE)

App có đủ lõi: nhập 10 tên, chọn mâm/rank, chia, đổi chỗ, báo kết quả cũ, sao chép. Cách thao tác và chữ khác mock ở gần hết các bước. File chính: `pages/QuickTeam.tsx`, `features/quick-team/model.ts`.

| Bước | Hành động trong mock | Trạng thái | Code hiện có | Ghi chú |
|---|---|---|---|---|
| Đầu trang | h1 "Chia đội nhanh", mô tả "Nhập đủ 10 người rồi chia 5v5 ngay…" | Cần sửa | QuickTeam.tsx:28-29 | Khác chữ; app thêm dòng "Dữ liệu chỉ ở trang này…" (Q-6) |
| Chọn cách chia | 3 nút Ngẫu nhiên / Theo mâm / Theo rank | Cần sửa | QuickTeam.tsx:11,34; model.ts:16 | App dùng `<select>` nhãn "Theo Tier", trái COPY-STANDARD mục 11 (Q-2) |
| Chuẩn hóa tên, trùng tên | NFC, bỏ khoảng trắng thừa, so không phân biệt hoa thường, tối đa 60 ký tự | Đã có | model.ts:15-19 | |
| Bảng mâm/rank và điểm | 5 mâm, 32 rank | Đã có | model.ts:4-12; `team-core/src/constants.ts` | |
| Danh sách 10 hàng | Khối liền, số thứ tự, placeholder ở ô trống đầu, chú thích theo cách chia | Cần sửa | QuickTeam.tsx:35-41 | App là lưới 2 cột, nhãn "Người chơi i" |
| Xóa tên từng hàng | Nút ✕ | Làm mới | — | |
| Phím tắt | Enter sang ô sau; Backspace ở ô rỗng về ô trước | Làm mới | — | |
| Dán danh sách | Hộp thoại, đếm N/10, bỏ "1." "-" "•", điền từ ô trống đầu, toast | Làm mới | — | Cần unit test hàm tách dòng (Q-4) |
| Dán nhiều dòng vào một ô | Tự tách và điền | Làm mới | — | |
| Báo tên thừa | Thanh "Đã điền X người… Bỏ qua Y người thừa" | Làm mới | — | |
| Chọn mâm, desktop | 5 nút liền dạng radiogroup, phím mũi tên/số | Cần sửa | QuickTeam.tsx:39 | App dùng `<select>` |
| Chọn mâm, điện thoại | Bảng trượt từ đáy, tự chuyển người kế tiếp | Làm mới | — | Chưa rõ `components/ui/Modal.tsx` làm được kiểu trượt đáy không |
| Chọn rank | Bảng 2 cấp: bậc rồi phân hạng, tự chuyển người kế tiếp | Cần sửa | QuickTeam.tsx:39 | App là `<select>` 32 mục |
| Trùng tên | Viền đỏ và nhãn "Trùng tên" ngay khi gõ | Cần sửa | QuickTeam.tsx:40 | |
| Dòng trạng thái | "N/10 người · Còn X người chưa chọn mâm" / "Sẵn sàng chia đội" | Cần sửa | QuickTeam.tsx:33 | |
| Bấm Chia đội khi chưa hợp lệ | Nút luôn bấm được; toast, đưa con trỏ tới lỗi, mở bảng chọn | Cần sửa | QuickTeam.tsx:18,40,44 | App khóa nút và hiện lỗi dưới cả 10 ô ngay khi mở trang |
| Chia đội | Toast "Đã chia đội.", điện thoại chuyển sang màn kết quả | Cần sửa | QuickTeam.tsx:44; model.ts:24-28 | Thuật toán khác mock (Q-1) |
| Kết quả khi chưa chia | Khung viền đứt, câu hướng dẫn | Cần sửa | QuickTeam.tsx:50,57 | |
| Thanh cân bằng | Điểm Xanh/Đỏ, thanh tỉ lệ, "Cân bằng"/"Chênh Zđ"; ẩn khi ngẫu nhiên | Cần sửa | QuickTeam.tsx:60 | App là một câu chữ, không làm tròn |
| Cột đội | Avatar chữ, tên, mâm/rank, nút "Đổi chỗ" | Cần sửa | QuickTeam.tsx:54-58 | App chỉ hiện tên |
| Đổi chỗ | Bảng chọn người đổi, xem trước chênh lệch | Cần sửa | QuickTeam.tsx:57,61-62; model.ts:30-34 | Dùng lại `swap()` |
| Hoàn tác đổi chỗ | Thanh "Hoàn tác" trong 6 giây | Làm mới | — | |
| Kết quả cũ | "Danh sách đã thay đổi. Bấm Chia lại…", khóa Đổi chỗ và Chia sẻ, Chia lại thành nút chính | Cần sửa | QuickTeam.tsx:19,51,57,62 | Đã khóa đúng, khác chữ |
| Chia lại | Nút ở cả hai khối, tránh ra lại đúng đội lần trước | Cần sửa | QuickTeam.tsx:44 | |
| Xóa danh sách | Popup xác nhận kiểu nguy hiểm, giữ cách chia | Cần sửa | QuickTeam.tsx:20,45,47 | App là "Đặt lại", đưa cách chia về Ngẫu nhiên (Q-7) |
| Chia sẻ đội hình | Hộp thoại: ô ID phòng trong game, xem trước, Đóng/Chia sẻ/Sao chép | Làm mới | — | Thay nút "Sao chép kết quả" (Q-3) |
| Nội dung chia sẻ | "Chia đội nhanh · Theo mâm", ID phòng, "Đội Xanh:" 1–5, "Đội Đỏ:" 1–5 | Cần sửa | model.ts:35-37 | (Q-5) |
| Sao chép | Toast "Đã sao chép đội hình."; lỗi thì bôi đen ô xem trước | Cần sửa | QuickTeam.tsx:21-26 | |
| Web Share | Nút "Chia sẻ" chỉ hiện khi có `navigator.share` | Làm mới | — | |
| Điện thoại: danh sách ↔ kết quả | Sau khi chia chỉ hiện kết quả, có "← Sửa danh sách" | Làm mới | — | |
| Điện thoại: thanh dính đáy | Nút chính dính trên bottomnav | Làm mới | — | |
| Bố cục desktop | 2 cột từ 1024px | Cần sửa | QuickTeam.tsx:30 | App từ 1280px |

**`team-core`:** đủ cho cách ngẫu nhiên (`splitRandom`). `splitBalanced` (`packages/team-core/src/split.ts:88-154`) chỉ lấy ngẫu nhiên một phương án trong khoảng 40–60%, không tìm phương án chênh nhỏ nhất như mock. Tổng điểm, xem trước chênh lệch, đổi chỗ, hoàn tác không thuộc `team-core`. Luồng Phòng (`features/team-split/teamSplit.ts`) cũng gọi `splitTeams5v5` với mức `'60-40'`, nên nếu chọn Q-1(a) thì thêm tùy chọn mới, không đổi mặc định.

Test hiện có `pages/QuickTeam.test.tsx` tìm theo chữ cũ ("Đặt lại", "Sao chép kết quả"); phải cập nhật theo hành vi mới, không xóa.

## Phòng (`/rooms/new`, `/rooms/:roomId`, `/join/:inviteCode`)

Phòng v2 ở cả hai mode render RMC, một bảng điều khiển dạng form gọi đúng RPC nhưng chưa theo bố cục, chữ và từng bước của mock. Store mock `mocks/roomModes.ts` mô phỏng **luật backend**, không phải luật flow-mock (ví dụ bắt Match ID ở dòng 121).

| Nhóm | Hành động | Vai | Trạng thái | Phần | Code FE | RPC dùng / thiếu | Ghi chú |
|---|---|---|---|---|---|---|---|
| Tạo/vào | Mở phòng trống rồi cấu hình trong phòng | Mock: ai cũng tạo | Cần sửa | FE+BE | RMW:11-40; CreateRoom.tsx; App.tsx:41-43 | `create_room_v2` | Mục A, B |
| | Chủ phòng là người #1 | Chủ phòng | Cần sửa | FE hoặc BE | RMC:89 | `join_open_room` | Mục L |
| | Link mời, sao chép | Mọi vai trong phòng | Cần sửa | FE | RMC:88 (chỉ chủ phòng) | `read_room_state_v2` | |
| | Màn mời: tên phòng, chủ phòng, thể thức, số người | Người được mời | Làm mới | FE+BE | JoinRoom.tsx:71-113 | Thiếu RPC xem trước | Người chưa vào không đọc được phòng |
| | "Vào hàng chờ với tên X" / "Dùng tên khác" | Người được mời | Đã có (chức năng) | FE | JoinRoom.tsx:24-69 | `join_open_room` | Sửa chữ, bố cục |
| | "Xem phòng trước"; khách xem rồi "Đăng nhập để vào hàng chờ" | Người được mời, khách | Làm mới | FE+BE | — | Thiếu | Mục K |
| Cấu hình | Thẻ "Cấu hình trận" bắt buộc chọn, popup xác nhận | Chủ phòng | Làm mới | FE+BE | — | `configure_room_v2` thiếu đổi thể thức | Mục B, C |
| | Thanh bước Cấu hình → Chia đội → Đang đấu → Kết quả | Mọi vai | Làm mới | FE | RMC:84 | Suy từ `phase_v2` | |
| | Sửa cấu hình trước ván 1 | Chủ phòng | Cần sửa | FE+BE | RMC:96 | Một phần | |
| | Đổi mức độ | Chủ phòng | Đã có (chức năng) | FE | RMC:96 | `configure_room_v2` | |
| | Đổi cách chia, popup nếu đã chia | Chủ phòng | Cần sửa | FE | RMC:96 | `configure_room_v2` (xóa đội đã chia) | |
| | Đổi quyền riêng tư | Chủ phòng | Làm mới | FE+BE | — | Thiếu | Mục E |
| Gom người | 10 người "Ván này", còn lại hàng chờ, đếm x/10 | Mọi vai | Cần sửa | FE | RMC:112 | `read_room_state_v2` | |
| | Thêm khách bằng tên | Chủ phòng | Đã có (chức năng) | FE | RMC:113 | `add_room_player_v2` | |
| | Dán nhiều tên → "Thêm N khách" | Chủ phòng | Làm mới | FE | — | Gọi `add_room_player_v2` N lần | Không nguyên tử |
| | Tìm thành viên cộng đồng (CRE-13) | Chủ phòng | Làm mới | FE+BE | — | Thiếu; chỉ thêm được khách | Phụ thuộc CB1 |
| | Chọn mâm/rank từng người | Chủ phòng | Cần sửa | FE | RMC:102 (ô "Điểm Tier") | `save_preparation_lineup_v2` | |
| | Chuyển xuống hàng chờ | Chủ phòng | Làm mới | FE+BE | — | Thiếu (`host_requeue_room_member` cũ bị chặn với v2) | |
| | Xóa khỏi phòng, tự kéo người chờ vào | Chủ phòng | Cần sửa | FE (+BE) | RMC:116 | `kick_room_member_v2` không tự bù | Mục J |
| | "Mời vào phòng" (sao chép tin thiếu N người) | Chủ phòng | Làm mới | FE | — | — | |
| | Thẻ "Bạn": số N, thứ N trong hàng chờ, đội nào | Người chơi, hàng chờ | Cần sửa | FE | RMC:89 | `read_room_state_v2` | |
| | Rời phòng, vào lại | Người chơi, hàng chờ | Cần sửa | FE | RMC:89,123; api/roomModes.ts:63-66 | `leave_open_room`, `join_open_room` | **Nghi lỗi** (chưa chạy thử): vào lại cần đọc `invite_code` nhưng đã rời thì không đọc được |
| Chia đội | Một nút "Chia đội" | Chủ phòng | Cần sửa | FE | RMC:92-93 | `prepare_game_v2` + `save_preparation_lineup_v2` | |
| | Chia lại | Chủ phòng | Đã có (chức năng) | FE | RMC:60-69 | `save_preparation_lineup_v2` | |
| | Đổi chỗ Xanh↔Đỏ, đội↔hàng chờ, hoàn tác | Chủ phòng | Cần sửa | FE | RMC:114-115 | `swap_preparation_players_v2` | Hoàn tác = đổi ngược |
| | Chia sẻ đội hình | Chủ phòng | Làm mới | FE | — | — | |
| | Popup "Bắt đầu ván N?" khóa đội hình | Chủ phòng | Cần sửa | FE | RMC:93 (không popup) | `start_game_v2` | |
| Đang đấu | Xếp đường và tướng từng người | Chủ phòng | Cần sửa | FE | RMC:103,107 | `assign_game_v2` | |
| | Xếp tự động nhiều lần, Xóa hết | Chủ phòng | Cần sửa | FE+BE | RMC:107 | Tự động chỉ một lần (`_05:81`) | Mục G |
| | Người chơi xem đội, đường, tướng của mình | Người chơi | Cần sửa | FE | RMC:103 | `read_room_state_v2` | |
| | ID phòng trong game: gửi, sửa, dùng lại, sao chép; chỉ chủ phòng + 10 người thấy | Chủ phòng, đội hình | Làm mới | FE+BE | — | Thiếu | Lưu bảng riêng, không để trong `games` vì mọi thành viên đọc được |
| | Mở Liên Quân / Sao chép ID và mở game | Đội hình | Làm mới | FE | — | — | Chờ Owner thử `ngame1137://` |
| | Hủy ván, quay về Chia đội giữ hai đội | Chủ phòng | Làm mới | FE+BE | — | Thiếu | Mục M |
| Kết quả | Nhập kết quả, Match ID không bắt buộc | Chủ phòng | Cần sửa | FE+BE | RMC:108-109 | `confirm_game_result_v2` bắt buộc mã (`_05:112`) | Mục F, G |
| | Màn kết quả: tỷ số, đội, đường, tướng | Mọi vai | Cần sửa | FE | RMC:97-104 | `read_room_state_v2` | |
| | Từng ván: Giữ đội, chơi tiếp | Chủ phòng | Đã có (chức năng) | FE | RMC:94 | `rotate_normal_match_v2` keep | |
| | Từng ván: Đổi người (về cuối hàng chờ) | Chủ phòng | Cần sửa | FE+BE | RMC:94 | `refresh` đưa người ra khỏi phòng | Mục H |
| | Từng ván: Đổi thể thức | Chủ phòng | Làm mới | FE+BE | — | Thiếu | Mục C |
| | BO: Ván tiếp theo | Chủ phòng | Đã có (chức năng) | FE | RMC:92 | `prepare_game_v2` | |
| | Dừng loạt | Chủ phòng | Làm mới | FE+BE | — | Thiếu | |
| | Xong loạt: Chơi tiếp, lên BO cao hơn, thể thức mới | Chủ phòng | Làm mới | FE+BE | RMC:92 (chỉ loạt mới cùng BO) | Thiếu | Mục D, I |
| | Đóng phòng | Chủ phòng | Đã có (chức năng) | FE | RMC:95 | `close_room_v2` | |
| | Lịch sử ván, nhãn "chưa xác minh" | Mọi vai trong phòng | Cần sửa | FE | RMC:118-120 | `read_room_history_v2`, `read_game_detail_v2` | Lịch sử đang gồm cả ván chưa xong |
| Thông tin & vai | Khối Thông tin phòng, cột Hàng chờ, breadcrumb, badge | Mọi vai | Cần sửa / Làm mới | FE | RMC:84,112 | Có | |
| | Thanh nút dính đáy trên điện thoại | Chủ phòng, người chơi | Làm mới | FE | — | — | |
| | Quản trị viên "Nhận quyền chủ phòng" | Quản trị cộng đồng | Làm mới | FE+BE | — | Thiếu | Giai đoạn 3 |
| | Phòng kèo: badge Khách, @handle, link cộng đồng | Mọi vai | Làm mới | FE+BE | — | Thiếu | Phụ thuộc CB1–CB4 |

### RPC còn thiếu hoặc phải đổi

Mọi lệnh mới phải đi qua `room_v2_receipt`, `room_v2_lock`, `room_v2_finish` (kiểm chủ phòng, khóa hàng, so `version`, chạy lại an toàn theo `command_id`), tăng `version`, và không ghi vào ván đã có `ended_at` hay xóa ván khi kết quả đã khóa (`_09`). Migration mới đánh số sau `_09`.

| RPC đề xuất | Mục đích | Phụ thuộc quyết định |
|---|---|---|
| `set_room_visibility_v2` | Đổi Công khai/Riêng tư | E |
| `set_game_lobby_code_v2`, `read_game_lobby_code_v2` | ID phòng trong game theo ván, chỉ chủ phòng và người trong `game_players` đọc được | — |
| `cancel_game_v2` | Hủy ván, về PREPARING với 10 người cũ. Phải hủy mềm (thêm `cancelled_at`), tính lại giới hạn số ván 1–7 | M |
| `abort_series_v2` | Dừng loạt khi giữa các ván; IN_GAME phải hủy ván trước | — |
| `set_room_format_v2` | Đổi Từng ván ↔ BO cho loạt kế tiếp | B, C |
| `upgrade_series_best_of_v2` | Nâng BO | D |
| Sửa `prepare_game_v2` | Giữ 10 người khi bắt đầu loạt mới | I |
| `requeue_room_member_v2` | Chuyển xuống cuối hàng chờ, từ chối khi IN_GAME | J |
| Sửa `rotate_normal_match_v2` | Thêm hành động `requeue` | H |
| Sửa `confirm_game_result_v2`, `admin_correct_game_match_id` | Match ID không bắt buộc | F |
| Nới `_05:81`, `_05:113` | Xếp tự động nhiều lần, điền dở | G |
| `read_room_invite_preview_v2` | Xem trước qua mã mời, không trả danh sách thành viên | K |
| `create_room_v2` | Ai được tạo; cấu hình lúc tạo; thêm chủ phòng làm người chơi | A, B, L |

## Cộng đồng (`/communities`, `/communities/:communityId`, `/communities/new`)

**Backend chưa có gì:** 27 migration không có bảng hay RPC nào cho cộng đồng, kèo, bài viết, xếp hạng; `rooms` chưa có `community_id` hay `event_id`. App hiện là bản demo lưu localStorage: `api/sources.ts` không có khóa cho cộng đồng, ở mode supabase `actor` luôn null (Cm:30) nên chỉ đọc dữ liệu mẫu. Mọi dòng dưới đây đều cần backend mới (CB1–CB4), trừ khi ghi khác.

| Nhóm | Hành động | Vai | Trạng thái | Phần | Code FE | Ghi chú |
|---|---|---|---|---|---|---|
| Khám phá & Của tôi | Hai tab Của tôi / Khám phá có số đếm, tab mặc định theo việc đã tham gia chưa | Khách, User | Cần sửa | FE | Cm:75 (dropdown) | Khách bấm Của tôi thấy "Đăng nhập để xem…" |
| | Tìm, xóa ô tìm, trạng thái trống | Tất cả | Đã có | FE | Cm:75-77 | App có thêm lọc và sắp xếp |
| | Thẻ cộng đồng: thành viên, "N kèo tháng này", chế độ tham gia, phòng đang mở | User | Cần sửa | FE+BE | Cm:76 | |
| | Khung "Lời mời đang chờ" | User | Làm mới | FE+BE | — | MEM-05 |
| | Trang khi chưa tham gia: giới thiệu, nội quy, chủ, kèo gần nhất; ẩn thành viên, bài viết | Khách, User | Cần sửa | FE+BE | Cm:60-70 | App ẩn theo cờ `private`; mock luôn ẩn với người ngoài |
| Tạo / tham gia | Tạo cộng đồng: tên ≤80, mô tả ≤500, nội quy ≤2000, 3 chế độ tham gia, bật duyệt bài | Mọi user | Cần sửa | FE+BE | Cm:59,82-88; App.tsx:44 | App chỉ cho admin tạo, dùng cờ `private` |
| | Mỗi tài khoản làm chủ tối đa 1 cộng đồng | User | Làm mới | FE+BE | — | COM-BR-02 |
| | Tham gia ngay | User | Đã có (demo) | FE+BE | Cm:61 | |
| | Cần duyệt: gửi yêu cầu, hủy yêu cầu, gửi lại sau khi bị từ chối | User | Cần sửa | FE+BE | Cm:61-62 | App chưa có Hủy yêu cầu |
| | Chỉ qua lời mời; chấp nhận / từ chối lời mời | User | Làm mới | FE+BE | — | |
| | Thẻ "3 việc đầu tiên" cho chủ mới | Chủ | Làm mới | FE | — | Chỉ mock có, blueprint không có |
| Bảng tin | Bài ghim → thông báo → bài mới | Thành viên | Cần sửa | FE+BE | `CommunityAnnouncements.tsx`:16-31 | App chỉ có thông báo |
| | Đăng bài ≤2000, chờ duyệt nếu bật | Thành viên | Làm mới | FE+BE | — | |
| | Đăng thông báo, tự ghim | Chủ, Quản trị | Cần sửa | FE+BE | Cm:73 | App giới hạn 1000 ký tự |
| | Duyệt, ghim, ẩn, xóa bài; báo cáo; thích; bình luận ≤500 | Theo vai | Làm mới / Cần sửa | FE+BE | CA:24 (chỉ xóa thông báo) | |
| | Hộp "Cần xử lý" (yêu cầu, bài chờ duyệt, bị báo cáo) | Chủ, Quản trị | Làm mới | FE+BE | — | CRE-03 |
| Lịch kèo (tab mặc định) | Kèo gần nhất có đếm ngược, các kèo sau | Thành viên | Làm mới | FE+BE | — | |
| | Tạo kèo hẹn giờ (chủ phòng là thành viên bất kỳ, thể thức, lặp tuần), sửa, hủy | Chủ, Quản trị | Làm mới | FE+BE | — | |
| | Tạo kèo "Chơi ngay", mở phòng sớm | Chủ, Quản trị | Làm mới | FE+BE | — | Vướng quyền `create_room_v2` (mục A) |
| | Đăng ký (1–10 vào ván đầu, từ 11 chờ lượt), dự bị, hủy đăng ký | Thành viên | Làm mới | FE+BE | — | |
| | Chia sẻ kèo, link `/c/:id/:event` | Thành viên | Làm mới | FE | — | Chưa có route |
| | Phòng tự mở trước 15 phút | Hệ thống | Làm mới | BE | — | Chưa có bộ hẹn giờ |
| | Vào phòng theo tư cách thành viên, nhận quyền chủ phòng khi chủ vắng | Thành viên, Quản trị | Làm mới | FE+BE | — | Hiện chỉ vào bằng mã mời |
| Thành viên & quản trị | Danh sách kèm rank, đường, mâm, vai | Thành viên | Cần sửa | FE+BE | Cm:69 | `game_profiles` có rank, đường; mâm theo cộng đồng chưa có |
| | Hồ sơ trong cộng đồng, xếp mâm 1–5 | Thành viên, Quản trị | Làm mới | FE+BE | — | |
| | Đặt/gỡ Quản trị, chuyển quyền chủ, mời ra | Chủ | Cần sửa | FE+BE | Cm:69 | App dùng vai `manager`, chưa có chuyển quyền |
| | Duyệt yêu cầu tham gia | Chủ, Quản trị | Đã có (demo) | FE+BE | Cm:73 | |
| | Mời thành viên, thu hồi lời mời | Chủ, Quản trị | Làm mới | FE+BE | — | CRE-07 |
| | Thiết lập, xóa cộng đồng, rời cộng đồng | Theo vai | Cần sửa / Làm mới | FE+BE | Cm:63-65,73 | |
| Xếp hạng & Đã đấu | Xếp hạng tháng / toàn thời gian, dòng của mình bám màn | Thành viên | Làm mới | FE+BE | — | Kết quả ván chưa gắn cộng đồng |
| | Danh sách buổi đã chơi, chi tiết từng ván | Thành viên | Làm mới | FE+BE | — | `read_room_history_v2` chỉ tra theo phòng |

**App có, mock không có:** tab Tổng quan, tab Nội quy riêng, tab Giải đấu, lọc Công khai/Riêng tư, ô chọn danh tính quản trị (mock), nút khôi phục dữ liệu mẫu, vai Super Admin.

**Blueprint MVP có, mock chưa có:** ảnh cộng đồng (CRE-01, CRE-02), nhật ký hoạt động của chủ (CRE-14), một chỗ xem trạng thái các yêu cầu (MEM-04). Blueprint còn để mở chế độ "Xem với tư cách thành viên" và cách thông báo cho thành viên.

**Mock lệch blueprint:** mock gộp quản lý vào trang cộng đồng thay vì Creator Workspace riêng; chọn Lịch kèo làm tab mặc định; coi thông báo là loại bài tự ghim; đã chốt quyền Quản trị; có Mâm, Kèo, đăng ký, Xếp hạng mà blueprint không nhắc (blueprint để tính điểm ngoài MVP).

**Nhánh `feat/community_mock_UI` (Huy Hoàng):** một commit `735fd3a` ngày 07/12, chưa merge, 8 file, thêm trang `CommunityLab` theo blueprint (Creator workspace, bảng tin, sảnh phòng riêng cho CRE-13), không có kèo, mâm, xếp hạng. Nhánh sửa `App.tsx` để thay `Communities` bằng `CommunityLab` ở mock localhost, nên chắc chắn xung đột với C1–C5. Thông tin lấy từ ref local, chưa fetch.

## Đề xuất sửa `TASKS.md` (chưa áp dụng, chờ Owner duyệt)

Giai đoạn 1:

- **Q1** thêm tiêu chí: dán thẳng nhiều dòng vào ô, thanh báo tên thừa, nút ✕, phím Enter/Backspace, kiểm tra khi bấm thay cho khóa nút, bảng chọn mâm trượt đáy và bảng rank 2 cấp, Xóa danh sách có popup, chữ "mâm" thay "Tier". Unit test hàm tách dòng.
- Thêm **Q2a** (`team-core`): cách chia cân nhất, tránh lặp đội lần trước, có test, không đổi mặc định của Phòng. Chỉ làm nếu Owner chọn Q-1(a).
- **Q2** thêm: thanh cân bằng, bảng đổi chỗ có xem trước chênh lệch, hoàn tác 6 giây, nhãn "Chỉnh tay", bố cục điện thoại danh sách ↔ kết quả và thanh dính đáy.
- **Q3** thêm: đúng mẫu nội dung chia sẻ có unit test, Web Share chỉ hiện khi máy hỗ trợ, sao chép lỗi thì bôi đen ô xem trước.
- Cả ba: cập nhật `QuickTeam.test.tsx` theo hành vi mới, không xóa test.

Giai đoạn 2:

- Thêm **RB0**: Owner chọn hướng A–M ở trên. RB1 làm sau RB0.
- Tách **RB1a** (ít rủi ro: quyền riêng tư, ID phòng trong game, chuyển xuống hàng chờ, Match ID không bắt buộc, xem trước qua mã mời) và **RB1b** (đụng máy trạng thái: hủy ván, dừng loạt, đổi thể thức, nâng BO, giữ đội loạt mới, `requeue`, nới tướng/đường).
- **RB2** thêm test: chạy lại cùng `command_id`, khác payload, sai version, đổi người khi IN_GAME bị từ chối, ván hủy không đổi tỷ số, người hàng chờ không đọc được ID phòng trong game, BO7 có ván hủy vẫn chơi tiếp được.
- **R1** thêm `/rooms/new` vào phạm vi; nội dung tùy mục B.
- **R2** bỏ "tìm thành viên cộng đồng" sang giai đoạn 3; thêm kiểm tra nghi lỗi Rời/Vào lại phòng.
- Tách **R7a** (nối RPC sẵn có, làm cùng R1–R6) và **R7b** (nối RPC mới sau RB3). Nhiều phần R3–R5 đã có RPC thật.
- Store `mocks/roomModes.ts` sửa theo contract RB1 đã duyệt, không theo flow-mock, để hai mode không lệch.
- **R6** giảm còn bốn vai nếu chọn K.1.

Giai đoạn 3:

- **C0** thêm các điểm ở mục "Cộng đồng (chốt trong C0)" phía trên.
- **CB1** ghi rõ: giới hạn 1 cộng đồng mỗi chủ, chuyển quyền chủ, xóa cộng đồng, hủy yêu cầu, thu hồi lời mời, thiết lập (duyệt bài, tự mở phòng), mâm theo cộng đồng, RLS cho người chưa tham gia.
- Tách **CB3a** (kèo, đăng ký, dự bị, thứ tự ưu tiên, kèo lặp) và **CB3b** (gắn `community_id`, `event_id` vào `rooms`, RPC vào phòng kèo có khóa, thành viên vào không cần mã mời, thêm thành viên bằng tài khoản). CB3b đụng SQL Room Modes nên cần migration mới và Owner duyệt riêng.
- **CB4** ghi phụ thuộc CB3b, "tháng" tính theo giờ Việt Nam.
- **C1** thêm: bỏ `RequireRole` ở trang tạo, thay cờ `private` bằng 3 chế độ tham gia. **C3** thêm route chia sẻ kèo. **C6** thêm khóa `communities` vào `api/sources.ts`.

## Giới hạn của bảng này

- Đối chiếu bằng cách đọc mã mock, code và SQL; chưa bấm thử mock hay app trên trình duyệt, chưa chạy SQL cho từng hành động.
- Đã kiểm trực tiếp trong SQL các điểm A, B, F, H. Các số dòng khác do đọc nguồn, có thể lệch vài dòng.
- Nghi lỗi "Vào lại phòng" chưa tái hiện.
