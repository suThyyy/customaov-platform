# BUGS

Mục mới thêm lên đầu. Tìm ở đây trước khi sửa lỗi.

## 26/12/2026 · Hai kiểm tra báo hỏng dù app đúng

- `PageHeader.test.tsx`, trường hợp `/wiki/heroes`: chạy riêng file thì rớt 3/3 lần, cả trên `origin/dev` 2c85833, vì trang nạp lần đầu quá 1 giây chờ mặc định. Chạy cả bộ thường qua. Chưa sửa.
- `e2e-community.mjs`: đọc `aria-selected` ngay sau khi bấm tab nên đôi lúc rớt; router đổi tab sau khoảng 60 đến 120ms. Đã sửa: chờ tab được chọn.
- Phòng tránh: chờ trạng thái mong đợi, không đọc ngay sau khi bấm.

## 25/12/2026 · Đóng cửa sổ Trình chiếu làm trắng cả trang phòng

- Triệu chứng: đóng popup, trang phòng của host thỉnh thoảng trắng xóa, phải tải lại. Có sẵn trên `dev` và `main`.
- Nguyên nhân: popup đóng thì `document.defaultView` thành `null` ngay, nhưng `Stage` còn vẽ lại tới lượt kiểm tra 500ms kế tiếp và gọi `null.matchMedia`.
- Cách sửa: giữ `win` trong state từ lúc gắn.
- Phòng tránh: không đọc `defaultView` trong lúc render. Kịch bản `remote` chạy lặp nhiều lần mới lộ lỗi, một lần qua chưa đủ.

## 25/12/2026 · Trình chiếu mở lại đội hình ván trước, hoặc giữ đội hình của ván đã hủy

- Nguyên nhân: cửa sổ giữ ván đã chụp (`take`) mà không kiểm ván đó còn hiện hành. Phòng giải không thay người thì `tournamentFeed` vẫn trả ván vừa xong như ván đang đấu.
- Cách sửa: `Feed.upNext` cho phòng giải; ván trên màn không còn hiện hành mà chưa có ván mới thì về màn Chờ.
- Phòng tránh: thử đủ hủy ván, giữa hai ván có và không thay người, bật và tắt tự chuyển cảnh.

## 25/12/2026 · Tải lại cửa sổ Trình chiếu (F5) thì phím không ăn

- Nguyên nhân: popup giữ nguyên `window` sau khi tải lại nên effect phụ thuộc `[win]` không chạy lại, còn listener cũ đã mất.
- Cách sửa: mỗi lần có document mới thì gắn `Stage` mới bằng `key`.

## 25/12/2026 · Chữ trong cửa sổ Trình chiếu ra sai font

- Nguyên nhân: popup là document riêng, không nhận `@font-face` của trang chính.
- Cách sửa: `stage/kit.css` tự khai báo font.
- Phòng tránh: CSS, font dùng trong popup phải được nhúng vào popup.

## 25/12/2026 · Chia đội nhanh mất danh sách khi sang trang khác, tên dài làm vỡ cột

- Nguyên nhân: mọi dữ liệu chỉ nằm trong `useState`; cột `display:grid` không khai báo `grid-template-columns` nên giãn theo chữ `nowrap`.
- Cách sửa: lưu vào `sessionStorage` (`features/quick-team/session.ts`); cột đội dùng `minmax(0,1fr)`.
- Phòng tránh: màn cho nhập nhiều dữ liệu thì thử bấm sang trang khác rồi quay lại; thử tên 60 ký tự ở 390 và 768.

## 25/12/2026 · Realtime báo đã kết nối nhưng người xem không nhận tin

- Triệu chứng: nếu giãn polling ngay khi kênh realtime kết nối, người xem phòng giải thấy kết quả chậm tới 20 giây.
- Nguyên nhân: RLS của `rooms` chỉ gửi thay đổi cho chủ phòng và thành viên. Người khác vẫn ở trạng thái đã kết nối.
- Cách sửa: `useData.ts` chỉ giãn nhịp sau khi đã nhận tin thật, và quay lại nhịp nhanh khi phát hiện sót tin.
- Phòng tránh: không coi "đã kết nối" là "sẽ nhận tin". Test ở `useData.test.tsx`.

## 25/12/2026 · `import { type X }` vẫn kéo thư viện vào gói chính

- Triệu chứng: `zod` (30 KB đã nén) nằm trong gói chính dù không trang nào ở đó dùng.
- Nguyên nhân: `import { type ErrorCode } from '@customaov/contracts'` bị xóa kiểu nhưng vẫn giữ lệnh import.
- Cách sửa: viết `import type { ErrorCode } from ...`.
- Phòng tránh: chỉ cần kiểu thì luôn dùng `import type`.

## 25/12/2026 · Bấm "Bỏ qua tới nội dung chính" làm mất Tier List được chia sẻ

- Triệu chứng: đang xem link người khác gửi, dùng link bỏ qua menu thì trang chuyển sang bảng của mình.
- Nguyên nhân: bảng chia sẻ nằm trong phần `#` của URL, link đó thay phần `#` bằng `#main`.
- Cách sửa: `TierList.tsx` bỏ qua `#main`. `e2e-wiki.mjs` có bước kiểm.
- Phòng tránh: trang nào giữ dữ liệu trong `#` thì phải bỏ qua `#main`.

## 25/12/2026 · Nền video che mất thanh thông báo trên cùng

- Triệu chứng: thanh demo và thanh thông báo biến mất sau khi thêm nền phủ màn hình.
- Nguyên nhân: khung trang có `isolate`, nên lớp nền `fixed` bên trong được vẽ đè lên các phần tử tĩnh đứng trước nó.
- Cách sửa: các thanh ngoài khung trang có `relative z-10`.
- Phòng tránh: `scripts/shot-video-backgrounds.mjs` kiểm tra điều này; thêm thanh mới ngoài khung trang thì đặt `relative z-10`.

## 24/12/2026 · Bấm `Bỏ qua phần mở` làm live nháy

- Triệu chứng: cảnh Đội hình biến mất một hai khung hình, lộ game.
- Nguyên nhân: `/overlay` chỉ vẽ khi revision khớp, mà lệnh này tăng revision trong lúc giữ nguyên `presentationId`.
- Cách sửa: cùng `presentationId` thì giữ cảnh đang vẽ tới khi bản mới sẵn sàng.
- Phòng tránh: so cảnh bằng `presentationId`, không bằng revision.

## 24/12/2026 · Phòng `Từng ván` lên live là "Thắng chung cuộc" (chỉ Mock)

- Nguyên nhân: `sourceAdapters.ts` coi loạt đã xong là thắng loạt, không xét thể thức. SQL trên máy chủ làm đúng từ đầu.
- Cách sửa: chỉ BO mới dùng `series_won`.
- Phòng tránh: sửa quy tắc ở Mock thì đối chiếu với migration 27.

## 24/12/2026 · Đặt con trỏ sau khi đóng hộp thoại bị nhảy chỗ khác

- Triệu chứng: sau `Bắt đầu trận`, con trỏ bàn phím nằm ở `Nhập kết quả` thay vì màn khai báo.
- Nguyên nhân: dùng `setTimeout(0)`; `Modal` trả con trỏ về nút cũ muộn hơn vài mili giây.
- Cách sửa: đặt con trỏ trong `useEffect`, luôn chạy sau phần dọn dẹp của `Modal`.
- Phòng tránh: không dùng timer để giành con trỏ với `Modal`.

## 22/12/2026 · Trang quản trị tràn ngang ở 390px dù menu đã cuộn riêng

- Triệu chứng: cả trang cuộn ngang thêm 16px trên điện thoại.
- Nguyên nhân: chữ `sr-only` trong menu có `position: absolute`, vùng cuộn không có `relative` nên chữ này thoát ra ngoài vùng cuộn và đẩy rộng trang.
- Cách sửa: thêm `relative` vào `nav` có `overflow-x-auto`.
- Phòng tránh: vùng `overflow-x-auto` nào cũng đi kèm `relative` (đã có trong `AGENTS.md` cho bảng).

## 22/12/2026 · Đổi bộ màu nhưng nhiều chỗ vẫn vàng

- Triệu chứng: đổi màu nhấn ở Giao diện, nút Chia đội, bóng đổ, viền, đường nối nhánh đấu vẫn giữ màu cũ.
- Nguyên nhân: mã màu viết thẳng trong CSS và component thay vì dùng token.
- Cách sửa: chuyển sang token hoặc `color-mix` với token.
- Phòng tránh: không viết mã màu vàng ngoài chỗ định nghĩa token; đổi bộ màu rồi xem lại màn mới làm.

## 11/12/2026 · Mô tả chiêu của Bright, Edras bị mất chữ

- Triệu chứng: mô tả có chỗ trống, ví dụ "gây thêm X số lần thành sát thương chuẩn".
- Nguyên nhân: Garena viết tên hiệu ứng trong dấu `<...>` (`<Thần lực ánh sáng>`) mà không mã hóa, công cụ cào tưởng là thẻ HTML nên bỏ đi.
- Cách sửa: tải lại 130 trang tướng để tìm `<...>` không phải thẻ HTML, điền lại trong `game-data/overrides.json`.
- Phòng tránh: lần cào sau, lấy chữ từ HTML gốc và báo khi gặp thẻ lạ.

## 11/12/2026 · "Phòng bạn đang tham gia" hiện hết phòng cũ và mã UUID

- Triệu chứng: ở dashboard (mode Supabase), cột phải liệt kê cả phòng đã kết thúc, mỗi phòng một thẻ lớn kèm mã UUID.
- Nguyên nhân: adapter lấy mọi phòng RLS cho xem, không lọc trạng thái; giao diện in thẳng `#id`, vốn làm cho mã ngắn của mock (`AOV-1024`).
- Cách sửa: chỉ lấy phòng còn mở, mới nhất trước; tách `MyRoomsCard`, mỗi phòng một dòng, hiện 4 phòng đầu rồi "Xem thêm".
- Phòng tránh: làm màn danh sách thì xem thử ở mode Supabase với nhiều dữ liệu, không chỉ mock.

## 11/12/2026 · Hai file test chập chờn khi chạy cả bộ

- Triệu chứng: `LoginModal.test.tsx` báo vị trí là `/` thay vì `/dashboard`; `configuration.test.tsx` quá hạn 5 giây hoặc tìm thấy hai tiêu đề. Chạy riêng thì qua.
- Nguyên nhân: test đăng nhập kiểm tra vị trí ngay khi `login` được gọi, trong khi `navigate` chạy trong `startTransition` nên đổi sau. Test cấu hình import cả `App`, lần đầu mất hơn 5 giây khi máy tải nặng; test quá hạn vẫn render và làm hỏng test sau.
- Cách sửa: dùng `waitFor` cho vị trí; đặt hạn 30 giây cho test import `App`.
- Phòng tránh: sau điều hướng luôn `waitFor` vị trí; test import cả `App` phải đặt hạn riêng.

## 11/12/2026 · Header chồng chữ

- Triệu chứng: "Thêm" đè lên nút tìm kiếm và "Đăng nhập" ở 768–850px (vai Khách), và ở 768–800px, 1024–1080px, 1280–1308px (Quản trị viên). Dễ gặp khi zoom trình duyệt.
- Nguyên nhân: `nav` có `min-w-0` nên bị co, nội dung bên trong tràn đè lên cụm nút. Không làm trang tràn ngang nên e2e không bắt được.
- Cách sửa: dưới 1280px menu dùng chữ và khoảng cách nhỏ hơn; ô tìm kiếm ngắn lại.
- Phòng tránh: thêm mục vào header thì đo chồng nhau theo dải bề rộng và đủ 4 vai, không chỉ đo tràn ngang.

## 11/12/2026 · Thông báo che hộp thoại trên điện thoại

- Triệu chứng: ở 390px, thông báo che chỗ chọn bên thắng trong hộp nhập kết quả gần 4 giây.
- Nguyên nhân: thông báo và hộp thoại trượt đáy cùng neo ở đáy màn hình.
- Cách sửa: dưới 768px thông báo neo ở đầu màn hình, chỉ hiện cái mới nhất.
- Phòng tránh: thứ gì neo đáy trên điện thoại phải thử khi có hộp thoại đang mở.

## 10/12/2026 · `HANDOFF.md` trùng file cũ

- Triệu chứng: tạo `docs/HANDOFF.md` sẽ ghi đè `docs/handoff.md` có sẵn.
- Nguyên nhân: ổ đĩa Windows không phân biệt chữ hoa chữ thường.
- Cách sửa: để file trạng thái trong `docs/project/`.
- Phòng tránh: trước khi tạo file mới, tìm tên không phân biệt hoa thường (`ls docs | grep -i <tên>`).

## 08/12/2026 · Mock: chữ dài tràn trên điện thoại

- Triệu chứng: sau khi đổi nhãn dài hơn, nút trong thẻ kèo và tiêu đề trang quản trị cộng đồng bị đẩy tràn ở 390px.
- Nguyên nhân: khối chứa thiếu giới hạn chiều rộng (`max-width: 100%`, `min-width: 0`).
- Cách sửa: thêm giới hạn cho khối nút và cho tên cộng đồng chiếm cả dòng trên điện thoại.
- Phòng tránh: mỗi lần đổi chữ, chạy lại kiểm tra 390px; con của flex/grid luôn có `min-w-0`.

## 08/12/2026 · Agent: thay hàng loạt làm mất dấu cách

- Triệu chứng: "chọn mâm" thành "chọnmâm".
- Nguyên nhân: chuỗi cần thay có dấu cách ở cuối nhưng chuỗi thay thế thì không.
- Cách sửa: sửa tay từng chỗ.
- Phòng tránh: sau khi thay tất cả, tìm lại chuỗi mới để xem kết quả.

## 11/2026 · Agent: đọc `main` cũ nên báo sai

- Triệu chứng: báo HUY-14 chưa merge trong khi đã merge.
- Nguyên nhân: so với `main` ở máy chưa cập nhật.
- Cách sửa: `git fetch origin`, so với `origin/main` hoặc `origin/dev`.
- Phòng tránh: luôn fetch trước khi tạo nhánh hoặc kết luận nhánh nào đã merge.
