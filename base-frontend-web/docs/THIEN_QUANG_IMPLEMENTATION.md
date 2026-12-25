# Thiên Quang 2.2

Tài liệu triển khai đồng hành với [PDF Thiên Quang 2.1](./CustomAOV-Thien-Quang-V2.1.pdf) và [mục lục khung thiết kế](../asset/docs/screen-index.csv).

## Ảnh và huy hiệu

- `AppShell` đo khoảng cách từ đầu trang đến nội dung, gồm thông báo dữ liệu. `PageHeader` và `src/layouts.css` chọn bố cục theo công việc.

| Route | Bố cục và nguồn | Điểm kiểm tra |
|---|---|---|
| `/`, `/dashboard` | Sảnh Lauriel, dữ liệu Lobby | Giữ CTA hiện có |
| `/rooms`, `/communities`, `/tournaments` | Khám phá, danh sách theo adapter | Bộ lọc và kết quả ngay dưới ảnh |
| `/rooms/new` | RoomModesWizard, tạo qua Room Core | Luật thu gọn, thấy nút tạo trên laptop |
| `/tournaments/new` | Editor bốn bước, command hiện có | Xác nhận mới gửi bản nháp. Mock có thêm `?fixture=1` để tạo giải mẫu |
| `/communities/new`, `/communities/:id?tab=teams` | CreateCommunity và Identity | Xem trước theo tên và logo, giữ bước chủ cộng đồng duyệt |
| `/quick-team` | QuickTeam, team-core cục bộ | 10 ô trống trước chia, đánh dấu kết quả cũ |
| `/rooms/:id`, `/tournaments/:slug/rooms/:roomId` | RoomModesConsole và TournamentRoom | Thanh điều hành gọn, giữ snapshot và quyền |
| `/tournaments/:slug?view=bracket` | Bracket, graph từ adapter | Co cover, fit vùng còn lại, chọn vòng trên điện thoại |
| `/profile`, `/obs` | Cover hồ sơ và nguồn OBS độc lập | Giữ API, chỉ phát snapshot công khai |
- Trang chủ khách và `/dashboard` dùng Lauriel Thứ nguyên vệ thần (động). Tab Phòng mở `/rooms` với Nakroth Thứ nguyên vệ thần (động). Liên kết cũ `/dashboard#rooms` vẫn tới danh sách phòng sau đăng nhập. Khách dùng Supabase thấy lời mời đăng nhập trước khi tải dữ liệu phòng.

- Để đổi tranh ở Tạo phòng hoặc Tạo giải, sửa hàng `room-create` hoặc `tournament-create` trong [bảng phân ảnh](../src/lib/thienQuangArt.json). Bốn giá trị lần lượt là đường dẫn từ `asset/skins`, chiều rộng, tiêu điểm desktop và mobile. Kiểm tra ở localhost bằng `npm run dev:supabase` hoặc `npm run dev:mock`. Không cần tạo lại WebP hay sửa kho nguồn. Gradient và nền dự phòng nằm ở `layouts.css` và `thienQuang.css`.
- Tranh động: đặt `NN-Ten.mp4` và khung đầu `NN-Ten.webp` cùng tên trong `asset/skins/05-Tranh-dong/`, rồi trỏ bảng phân ảnh tới file `.webp`. Video từ 1920×1080, H.264, không tiếng, dưới khoảng 7 MB, khung đầu và khung cuối khớp nhau; thêm tên hiển thị vào `src/platform/skins.ts` và bản 1280×720 cùng tên vào `asset/skins-mobile/` cho điện thoại (`npm test -- ArtBackdrop` báo nếu thiếu). Mỗi trang chạy một video phủ kín màn hình qua `PageArt`; thẻ trong danh sách giữ ảnh tĩnh.
- Khi có icon Chiến Thần được duyệt, import ảnh tự chứa trong `src/components/domain/RankName.tsx` và gán cho `badges['chien-than']`. Hiện picker dùng nhãn chữ. Không thay điểm, không mượn icon Chiến Tướng hoặc Thách Đấu.
- Kiểm tra trình duyệt dùng Supabase qua localhost, chỉ xem dữ liệu và thử nhập. Không gửi bản nháp, sửa trận, phát OBS hay lưu rank. Các ca tạo thử, đổi lượt và phân quyền dùng test cục bộ. Tài khoản đã có cộng đồng nên chỉ kiểm tra được giới hạn tạo trên server.
- Bộ art hiện tại đã được chủ dự án duyệt sử dụng. Vite đóng gói ảnh vào `dist/assets` cho cả Preview và Production. Khi thêm tranh đã duyệt, commit ảnh dưới `asset/skins/` (đuôi chữ thường `.jpg`, `.jpeg`, `.webp` hoặc `.avif`; PNG không được đóng gói) và cập nhật `src/lib/thienQuangArt.json` đúng chữ hoa/thường. Chạy `npm test -- ArtBackdrop` để kiểm tra các vị trí. Vite đóng gói cả ảnh khớp mẫu chưa được gán vị trí, nên lưu bản nháp bên ngoài thư mục này.
- **P01, P09, R04, D06 — bổ sung Chiến Thần.** Dùng ID `chien-than` và nhãn **Chiến Thần** theo danh mục hiện tại. Màn hồ sơ và các luồng đã hỗ trợ rank dùng mác chữ cho đến khi có huy hiệu phù hợp được xác nhận. Không đổi điểm chia đội hoặc dữ liệu rank đã lưu. Bộ hình rank AoV cũ trong `asset/rank` tiếp tục dùng để đối chiếu.
- Giao diện, nhãn hỗ trợ truy cập và nội dung chia sẻ dùng **Tier** cho bậc 1–5. Các giá trị `tier` và trọng số cân đội tiếp tục theo contract hiện hành.

## Backlog cần contract backend

| Khung | Frontend hiện có và phần thiếu | Backend cần bổ sung | Điều kiện để nối UI |
|---|---|---|---|
| P06–P08 · Avatar chibi, tải ảnh, crop, đổi bìa | Hồ sơ lưu tên, giới thiệu và `avatar_url` HTTPS. Chưa có upload, lưu crop, bộ chọn chibi bền vững hoặc trường ảnh bìa. | Cấp kho media và quyền ghi theo chủ hồ sơ. Xác thực định dạng, dung lượng và quyền đọc; trả về URL HTTPS ổn định hoặc ID media có thể resolve khi đã lưu. Chốt cách lưu ảnh đã crop và quản lý ảnh cũ khi thay hoặc hủy. Nếu mở tính năng ảnh bìa, mở rộng dữ liệu đọc/ghi với giá trị mặc định cho hồ sơ cũ. Chibi cần danh mục được phép sử dụng và ID/URL ổn định. | Lưu xong đọc lại được trên thiết bị khác. Hủy hoặc ghi lỗi giữ ảnh đang hiển thị. Luồng nhập URL đã có vẫn hoạt động. |
| P06, P09 · Sửa rank và đường sở trường | Đọc được `game_profiles.current_rank` và `main_roles`; biểu mẫu hiện tại chỉ cập nhật `profiles`. Rank trong Quick Team/Room là lựa chọn cho lượt chia đội. | Bổ sung thao tác cập nhật hồ sơ game của chính chủ, xác thực ID rank/đường và chốt cách đọc rank cũ, chưa chọn hoặc ngoài danh mục. Trả dữ liệu mới sau khi lưu. Chốt rõ rank tự khai và cách dùng trong các snapshot hoặc số liệu chấm trình độ. | Chiến Thần đọc và lưu đúng theo ID đã thống nhất. Giá trị cũ hiển thị được. Sửa hồ sơ không tự sửa đội hình hoặc ván đã chốt. |
| C18–C19, T08, O02 · Biểu trưng đội | Tạo/sửa đội đã nhận URL logo qua `command_competition`. Chưa có upload logo hoặc lựa chọn Athanor/Cờ Liên Quân ổn định từ một danh mục. | Chốt danh mục biểu trưng có quyền sử dụng, ID, nguồn và kích thước thực. Mở rộng contract hiện có hoặc cung cấp URL HTTPS ổn định cho preset và logo tải lên. Kiểm tra quyền theo thao tác đội, hỗ trợ bỏ logo và giữ tương thích với URL cũ. Chốt logo dùng từ đội hiện tại hay snapshot ở giải và OBS. | Lưu và mở lại đúng biểu trưng trong danh sách đội, lịch sử, sơ đồ và OBS theo quy tắc snapshot đã chốt. Tên đội luôn đọc được khi thiếu hoặc lỗi ảnh. |
| P01–P05 · Thống kê và lịch sử mở rộng | Hồ sơ Supabase chưa có chuỗi dữ liệu thống kê tướng, KDA, vị trí, trang bị hoặc lịch sử đầy đủ như PDF. Thành tích giải có luồng đọc riêng. | Cung cấp dữ liệu đọc có phân trang và quyền theo loại hồ sơ. Công bố nguồn, cách tổng hợp theo Vui vẻ/Try hard/Giải, trường nào do BTC báo, trường nào xác minh được trong game. Cung cấp số liệu nullable khi thiếu nguồn. | Tách được “chưa có dữ liệu” và giá trị 0. Lịch sử dùng bản ghi ván đã chốt. Các tab giữ lọc khi tải lại hoặc thử lại. |
| H03, V02 · Tìm kiếm và theo dõi công khai | Tìm kiếm đang dùng nguồn mẫu trong adapter hiện hành. Phòng thật có phạm vi truy cập riêng. | Nếu triển khai tìm kiếm thật hoặc một trang xem trực tiếp công khai theo PDF, cung cấp chỉ mục và snapshot đọc đúng quyền cho phòng, giải và cộng đồng. Chốt các trường được công bố, trạng thái mở/đóng và cách cập nhật. | Khách chỉ nhận đối tượng được công khai. Phòng riêng tư, hàng chờ và mã phòng trong game giữ đúng ranh giới hiện tại. |
| O02–O09 · Dữ liệu trình chiếu mở rộng | Snapshot hiện có tên đội, tỷ số, tên người chơi, tướng/đường khi RPC cung cấp, cùng các dòng nhánh/bảng. Chưa đủ dữ liệu có cấu trúc cho logo, MVP, vinh danh theo đội hình hoặc nhánh đồ họa đầy đủ của PDF. | Mở rộng snapshot xuất bản hiện hữu bằng trường tùy chọn đã duyệt về logo đội, MVP và số liệu có nguồn, đội hình vô địch, các nút nhánh/bảng có thứ tự. Giữ tương thích snapshot cũ và thao tác xem trước, xác nhận phát, tắt, đổi link và thu hồi. | Preview và chương trình phát dùng cùng snapshot đã xác nhận. Mỗi cảnh có trạng thái rõ khi thiếu dữ liệu. Kiểm thử quyền đọc và thu hồi trên backend thử nghiệm. |

Các thao tác hiện có tiếp tục dùng adapter, quyền và trạng thái lỗi hiện hành. Phần backlog chỉ lên giao diện khi có contract tương ứng.
