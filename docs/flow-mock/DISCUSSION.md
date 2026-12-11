# UI-D01 — Khảo sát độc lập & Phản biện đề xuất UI (Vòng 1)

> Phạm vi: Luồng Cộng đồng + Phòng custom 5v5 (Liên Quân Mobile VN, ưu tiên 390px). Giữ nguyên hệ màu/font và quy tắc đã chốt (`COM-BR-01..06`, `CRE-13`, `Room Modes v2` BR-01..16). Phần cần mở rộng API/DB được gắn nhãn **[Cần backend mới]**.

---

## (a) Bảng khảo sát sản phẩm thực tế

| Sản phẩm | URL đã mở trực tiếp | Trạng thái | Mô hình tương tác quan sát được | Bài học cho CustomAOV |
| --- | --- | --- | --- | --- |
| **NeatQueue** (Discord + Web Queue) | `https://docs.neatqueue.com/guides/web-queue/`, `https://docs.neatqueue.com/guides/how-it-works`, `https://docs.neatqueue.com/guides/correcting-results-and-stats` | Mở 200 | Mở trang server thấy ngay thẻ các queue đang hoạt động (sĩ số + `Join Queue`), xếp sôi nổi nhất lên đầu; thanh trạng thái hàng chờ/đang đấu bám theo mọi trang; trang trận hiện `lobby details`; thay người chọn từ danh sách chờ; thao tác nhạy cảm có bước `Preview → Confirm`. | Đặt kèo/phòng làm màn đầu; có thanh trạng thái cá nhân cho 9 người không phải Host; hiển thị mã phòng game; xác nhận kèm bản tóm tắt trước hành động không hoàn tác. |
| **Discord** | `https://discord.com/invite/discord-townhall` (`https://support.discord.com/hc/en-us` bị chặn) | Invite 200; Support **403** | Trang mời trên 390px hiện ngay thẻ định danh (`Discord Town Hall`, `Online / Members`) rồi mới yêu cầu tạo tài khoản hoặc đăng nhập ngay trên cùng màn hình. | Mở link mời phải thấy trước thông tin phòng (tên, Host, sĩ số) trước khi bắt đăng nhập. |
| **Challengermode** | `https://www.challengermode.com/s/Challengermode` | Mở 200 | Trên 390px, trang Space mặc định mở `News feed` và lộ bài cũ *"About 4 years ago"*; thanh đáy 4 mục (`Home / Activities / Search / You`). | Cảnh báo trực diện: đặt Bảng tin làm tab mặc định dễ khiến cộng đồng trông "chết" nếu Creator ít đăng bài. |
| **start.gg** | `https://www.start.gg/search/tournaments`, `https://help.start.gg/en/` | Mở 200 | Tách tìm kiếm theo 3 mục `Tournaments / Leagues / Hubs`, ưu tiên lọc trạng thái hoạt động (`Upcoming / In Progress / Completed`). | Khám phá nên lọc/ưu tiên cộng đồng đang có hoạt động (`Đang mở phòng`), không chỉ danh sách tĩnh. |
| **Keamk** | `https://www.keamk.com/`, `https://www.keamk.com/random-team-generator` | Mở 200 | Luồng 3 bước `Generate → Manage → Share`; cho dán danh sách mỗi dòng 1 tên (`Import Participants`); chọn mức trình độ `1..5` ngay cạnh tên; chia sẻ kết quả là thao tác cốt lõi (link công khai không cần đăng nhập). | Bắt buộc có `Chia sẻ / Chép đội hình` hạng nhất; nên hỗ trợ chọn Tier/Rank tại chỗ và cân nhắc dán nhanh nhiều tên từ Zalo. |
| **Spond** | `https://www.spond.com/`, `https://spond.com/features/events/` | Mở 200 | Chia luồng quản trị quanh `Events`, `Invites & Reminders`, `Availability Requests`, `Manage Members & Groups`; không ép HLV chuyển sang chế độ ứng dụng riêng khi thao tác hàng ngày. | Tách rõ thao tác hàng ngày tại chỗ (sự kiện/thành viên) với cài đặt tĩnh của nhóm. |
| **Heja** | `https://heja.io/features/` | Mở 200 | Nhấn mạnh bộ ba `Schedule · RSVPs · Chat` trong một luồng; lịch chơi và trạng thái tham gia đứng đầu, tin nhắn hỗ trợ phía sau. | Phù hợp `COM-BR-05`: kèo chơi đứng trước trao đổi xã hội. |
| **Playtomic & Reclub** | `https://playtomic.com/`, `https://reclub.co/` | Mở 200 | Nhấn mạnh tìm kèo/giải/sân chơi (`Matches / Competitions / Meets`) làm điểm vào chính của CLB; nội dung cộng đồng (`Moments`) bổ trợ phía sau. | Giữ đúng trọng tâm kèo 5v5 thay vì biến CustomAOV thành mạng xã hội thứ hai. |
| **FACEIT & Battlefy** | `https://www.faceit.com/en/clubs`, `https://support.faceit.com/hc/en-us`, `https://battlefy.com/browse` | **Không mở trọn vẹn** (FACEIT **403**; Battlefy SPA trắng sau cookie banner) | Không quan sát được giao diện chi tiết trên bản tải trực tiếp. | Ghi nhận trung thực, không suy diễn giao diện từ trí nhớ. |

---

## (b) Phản biện & lập trường cho 10 câu hỏi

### 1. Tab mặc định của trang cộng đồng: Bảng tin hay Phòng chơi?
- **Lập trường:** Mặc định **`Phòng chơi`** (thứ tự 3 tab: `Phòng chơi` → `Bảng tin` → `Thành viên`), đặt thêm **1 thẻ Thông báo ghim mới nhất** của Creator ngay trên đầu tab `Phòng chơi` (khi chưa có phòng mở, hiện lịch kèo/bài ghim + nút xem `Bảng tin`).
- **Lý do:** `COM-BR-05` chốt gaming là cốt lõi. Người chơi Liên Quân VN đã dùng Zalo/Discord/TikTok để trò chuyện; họ mở trang cộng đồng khi streamer hô kèo để vào hàng chờ trong 3 giây.
- **Bằng chứng:** NeatQueue (`docs.neatqueue.com/guides/web-queue/`) mở server là thấy ngay thẻ queue + `Join Queue`; ngược lại Challengermode (`challengermode.com/s/Challengermode`) để `News feed` mặc định nên trên 390px hiện bài cũ 4 năm trước.
- **Độ chắc:** Cao.
- **Đổi so với Lead:** Đảo tab mặc định từ `Bảng tin` sang `Phòng chơi` + gắn 1 banner Thông báo ghim (CRE-12). *[Chỉ frontend]*

### 2. "Quản lý" là khu riêng, hay thao tác quản lý nằm ngay tại chỗ?
- **Lập trường:** **Hybrid tại chỗ** — bỏ chế độ "Quản lý" 3 mục tách riêng có `Thành viên & quyền` trùng lặp. Mọi thao tác theo ngữ cảnh nằm ngay trong 3 tab (`Phòng chơi`: tạo phòng; `Bảng tin`: ghim/ẩn/gỡ/duyệt bài; `Thành viên`: mời, duyệt yêu cầu, nâng quyền, mời ra). Chỉ giữ: (1) **pill `Cần xử lý (N)`** đầu trang mở ngăn kéo gom nhanh yêu cầu/bài chờ/báo cáo (ẩn khi `N = 0`); (2) nút biểu tượng **`Thiết lập`** chỉ cho cấu hình tĩnh (tên, mô tả, chế độ vào/đăng bài, giải thể).
- **Lý do:** `CommunityLab.tsx` tách 2 mode `workspace/member` đang làm Creator nhảy qua lại giữa 2 danh sách thành viên và 2 danh sách bài viết. Đề xuất Lead rút còn 3 mục nhưng vẫn trùng `Thành viên & quyền` với tab `Thành viên`.
- **Bằng chứng:** `CommunityLab.tsx:90,94` vốn đã đặt nút duyệt/ghim/phân quyền ngay tại chỗ rất tự nhiên; Spond (`spond.com`) và Heja (`heja.io/features/`) cho admin xử lý trực tiếp trên lịch và danh sách thành viên.
- **Độ chắc:** Cao.
- **Đổi so với Lead:** Bỏ mục `Thành viên & quyền` khỏi khu Quản lý; đổi nút `Quản lý` thành pill `Cần xử lý (N)` + nút `Thiết lập`. *[Chỉ frontend]*

### 3. "Của tôi" và "Khám phá" là hai tab, hay vào thẳng cộng đồng của mình?
- **Lập trường:** Giữ danh sách 2 tab nhưng **đảo mặc định theo trạng thái**: người đã tham gia ≥ 1 cộng đồng mở thẳng **`Của tôi`** (lời mời chờ ở đầu; cộng đồng đang có phòng mở đẩy lên trên cùng kèm nút vào phòng nhanh 1 chạm); Guest hoặc người chưa vào nhóm nào mở mặc định **`Khám phá`**. Không tự redirect thẳng vào 1 cộng đồng để tránh che mất `Lời mời` (MEM-05) và đường tìm/tạo nhóm.
- **Lý do:** Fan của 1–2 streamer mở app hàng ngày để vào kèo quen; bắt họ luôn hạ cánh ở `Khám phá` rồi bấm chuyển tab là thừa 1 chạm mỗi phiên.
- **Bằng chứng:** Heja (`heja.io/features/`) và Spond (`spond.com`) ưu tiên nhóm đã tham gia trước; start.gg (`start.gg/search/tournaments`) tách hẳn luồng tìm kiếm khỏi không gian cá nhân.
- **Độ chắc:** Cao.
- **Đổi so với Lead:** Đổi thứ tự mặc định sang `Của tôi` cho người đã có nhóm và thêm lối tắt vào phòng đang mở ngay trên thẻ cộng đồng. *[Chỉ frontend với Mock; hiển thị số phòng live trên thẻ cộng đồng cần query/view ở backend sau này]*

### 4. Phòng có nên gộp Tập hợp và Chia đội thành một màn?
- **Lập trường:** **NÊN gộp** thành 1 màn **`1. Chia đội`** (stepper còn 3 bước: **`1. Chia đội → 2. Đang đấu → 3. Kết quả`**). Ở trạng thái `OPEN`, hiển thị ngay khung 10 suất chính (đang gom `7/10`) + danh sách chờ (#11+) + chọn `Ngẫu nhiên / Tier / Rank` (nếu Tier/Rank cho chọn điểm ngay trên từng người). Khi đủ 10 người, bấm **`Chia đội`**: với `Ngẫu nhiên` (hoặc Tier/Rank đã đủ điểm) thực hiện gộp `prepare` → `lineup` để ra ngay Đội Xanh/Đỏ, nút chính chuyển thành **`Bắt đầu trận`**.
- **Lý do:** Tách `Tập hợp` và `Chia đội` giữ lại bước chết *"Chuẩn bị đội hình"* của `RoomModesConsole.tsx:92-93` (bấm xong vẫn ra 10 người chưa chia, phải bấm tiếp). Ngược lại, câu *"bấm Chia đội là chia luôn"* của Lead bị gãy với mode `Tier/Rank` nếu chưa có chỗ nhập trình độ trước đó.
- **Bằng chứng:** `RoomModesConsole.tsx:92-93,102`; Keamk (`keamk.com/random-team-generator`) gom nhập người + gắn skill `1..5` + bấm chia trong cùng 1 màn hình.
- **Độ chắc:** Cao.
- **Đổi so với Lead:** Giảm từ 4 bước xuống 3 bước; hỗ trợ chọn Tier/Rank (dùng `Mâm 1..5` / `RANK_CATALOG` của `QuickTeam`) ngay trước khi bấm chia. **[Cần backend mới nếu muốn 100% atomic]** (hiện `prepare_game_v2` và `save_preparation_lineup_v2` là 2 RPC rời; frontend gọi nối tiếp được nhưng phải xử lý trường hợp rớt mạng giữa 2 lệnh để ở lại `PREPARING` bấm chia lại).

### 5. Đổi người: chạm 2 người hay chạm 1 người mở menu?
- **Lập trường:** **Chạm 1 người → mở Bottom Sheet hành động** (`Đổi với [5 người đội kia]` · `Đổi với [Hàng chờ]` · `Xem hồ sơ` · `Mời khỏi phòng`). Không dùng cơ chế chạm 2 người tự đổi luôn trên mobile.
- **Lý do:** Trên 390px khi thao tác vội, chạm 2 người tự đổi gây 3 lỗi: (1) chạm nhầm khi cuộn hoặc khi định xem Profile (CRE-13) / chỉnh Tier; (2) đổi Selected ↔ Waiting buộc phải cuộn hoặc chuyển tab giữa 2 lần chạm nên dễ quên người đang chọn; (3) không khớp với thao tác Kick/Fill.
- **Bằng chứng:** Ngay trong `QuickTeam.tsx:57,62`, chạm 2 người cũng phải bấm thêm nút `Đổi chỗ` để tránh nhầm; NeatQueue (`docs.neatqueue.com/guides/web-queue/`) cho chọn người thay thế từ danh sách chờ theo ngữ cảnh. Lưu ý **BR-08**: backend **không có** lệnh *"Đưa ra hàng chờ"* lẻ (chỉ có `swap(Selected, Waiting)` atomic hoặc `kick`), nên menu chỉ được ghi **`Đổi với người ở hàng chờ`** và **`Mời khỏi phòng`**.
- **Độ chắc:** Cao.
- **Đổi so với Lead:** Thay tap-2-người bằng Bottom Sheet 1-chạm-chọn-đích. *(Nếu muốn có hành động "Đưa ra hàng chờ và để trống slot" độc lập → **[Cần backend mới]**).*

### 6. Trên 390px: hai đội cạnh nhau hay xếp dọc? Tên dài, đường và tướng?
- **Lập trường:** **Bắt buộc xếp dọc** (`Đội Xanh` trên, `Đội Đỏ` dưới) ở `< 768px`; chỉ đặt 2 cột cạnh nhau từ `>= 768px`. Mỗi hàng người chơi rộng ~330px gồm tối đa 2 dòng gọn:
  - Dòng 1: Icon nguồn (Thành viên liên kết / Khách) + **Tên đầy đủ** (`break-words`, tối đa 2 dòng, không cắt cụt) + badge Tier/Rank (khi ở mode đó) + nút `Đổi / ⋮` (`44×44px`).
  - Dòng 2 (chỉ ở `IN_GAME` / `Kết quả`): 2 nút chọn gọn cạnh nhau `[Đường ▾]` + `[Tướng ▾]` (~160px mỗi ô, đọc trọn *"Đường giữa"* / *"Florentino"*).
- **Lý do:** Toán học trên 390px: `(390 - 32px lề - 8px gap) / 2 = 175px/cột`, trừ lề trong còn **~155px**. Tên Liên Quân dài 20–40 ký tự (`maxLength=40`) cộng Tier/Rank hoặc 2 dropdown Đường + Tướng chắc chắn nát layout hoặc không đủ vùng chạm 44px. Game Liên Quân đặt 2 đội trái–phải được vì chơi **màn hình ngang (landscape)**, không phải web dọc 390px.
- **Bằng chứng:** `ROOM_UX_REDESIGN.md:239-248` và `QuickTeam.tsx:54` đều xếp dọc dưới 768px; `RoomModesConsole.tsx:103` đang dùng 2 `<select>` cho Tướng/Đường.
- **Độ chắc:** Cao.
- **Đổi so với Lead:** Bác bỏ 2 đội cạnh nhau trên mobile 390px; đổi sang xếp dọc gọn. *[Chỉ frontend]*

### 7. Người chơi mở link mời thấy gì đầu tiên, cần mấy chạm để vào phòng?
- **Lập trường:** Mở `/join/:inviteCode` thấy ngay **Thẻ xem trước phòng** (Tên phòng · Host · Chế độ Thường/BO · Sĩ số `7/10` · trạng thái mở).
  - **Đã đăng nhập:** **1 chạm** (`Vào hàng chờ với tên [Minh Anh]`); ẩn ô đổi tên hiển thị sau liên kết phụ *"Dùng tên khác"*.
  - **Chưa đăng nhập (Guest từ Zalo/Discord):** Thấy thẻ xem trước phòng trước → nút `Đăng nhập để vào hàng chờ` (giữ `next=/join/:code`), không bị đá mù sang màn đăng nhập chung như hiện tại.
- **Lý do:** Hiện `App.tsx:67` bọc `/join/:inviteCode` trong `RequireAuth` nên Guest bấm link từ Zalo bị chuyển sang trang login mà không biết đây có đúng phòng bạn mình không; còn người đã đăng nhập vẫn bị `JoinRoom.tsx:84-105` bắt nhìn form nhập tên rồi mới bấm `Vào phòng`.
- **Bằng chứng:** `App.tsx:67`, `JoinRoom.tsx:73-110`; Discord (`discord.com/invite/discord-townhall`) hiện tên server + sĩ số ngay trên màn mời trước khi login; Playtomic (`playtomic.com`) cho vào slot trống trong 1 chạm sau khi xem tóm tắt trận.
- **Độ chắc:** Cao.
- **Đổi so với Lead:** Lead chưa thiết kế luồng này. Bổ sung màn Invite Preview 1 chạm. **[Cần backend mới]** để cho Guest chưa đăng nhập đọc metadata công khai của phòng theo `invite_code` (RPC read-only `preview_room_invite`); phần rút 1 chạm cho user đã đăng nhập *[Chỉ frontend]*.

### 8. Mang kết quả chia đội ra Zalo/Discord thế nào? Có đáng là thao tác hạng nhất?
- **Lập trường:** **Đáng là thao tác hạng nhất dạng nút phụ nổi bật** ngay cạnh CTA chính sau khi chia đội và ở đầu màn `IN_GAME` (không dùng màu vàng đặc để giữ nguyên tắc 1 CTA chính). Mặc định **1 chạm `Chép đội hình` (văn bản định dạng gọn cho Zalo/Discord)** + tùy chọn thứ cấp `Lưu ảnh` (render Canvas phía client) + hỗ trợ `Web Share` trên mobile và khung `<textarea>` dự phòng khi in-app browser Zalo/Messenger chặn clipboard.
- **Lý do:** 10 người chơi không ngồi trong web CustomAOV suốt trận — Host phải thả danh sách Xanh/Đỏ vào nhóm Zalo/Discord để mọi người vào đúng bên trong game Liên Quân. `QuickTeam.tsx:21-26` đã có `shareText` nhưng `RoomModesConsole.tsx` lại thiếu hoàn toàn.
- **Bằng chứng:** `QuickTeam.tsx:21-26,64`; Keamk (`keamk.com`) đặt `Share` là 1 trong 3 bước cốt lõi.
- **Độ chắc:** Cao.
- **Đổi so với Lead:** Bổ sung `Chép đội hình / Lưu ảnh` làm hành động nổi bật ở `PREPARING` (đã chia) và `IN_GAME`. *[Chỉ frontend]*

### 9. Mời ra, đóng phòng, bắt đầu nhầm: xác nhận trước hay cho hoàn tác?
- **Lập trường:** **Bắt buộc xác nhận trước** (backend v2 không hỗ trợ hoàn tác cho cả 3), nhưng phân tầng để tránh mỏi tay:
  - **`Bắt đầu trận` (`START`):** **Bắt buộc thêm sheet xác nhận tóm tắt 2 đội (5v5)** ghi rõ *"Đội hình sẽ khóa cứng, không đổi người được sau khi bắt đầu"* (hiện `RoomModesConsole.tsx:93` bấm là chạy luôn — cực nguy hiểm nếu đặt dính đáy).
  - **`Đóng phòng` (`CLOSE`), `Xác nhận kết quả` (`CONFIRM`), `Làm mới` (`REFRESH`):** Modal xác nhận rõ hậu quả bất biến; đẩy `Đóng phòng` vào menu `⋮` trên header.
  - **`Mời ra` (`KICK`):** Xác nhận 2 nhịp ngay trong Bottom Sheet (`Mời khỏi phòng` → chuyển nút đỏ `Xác nhận mời [Tên] ra?`), tránh modal chồng modal.
- **Lý do:** `BR-03/10/11` khóa vĩnh viễn đội hình sau `START` và kết quả sau `CONFIRM`; `BR-09` xóa membership ngay khi `Kick` và không tự bù.
- **Bằng chứng:** `RoomModesConsole.tsx:93-95,108,116`; NeatQueue (`docs.neatqueue.com/guides/correcting-results-and-stats`) dùng mô hình `Preview → Confirm` cho hành động ảnh hưởng dữ liệu.
- **Độ chắc:** Cao.
- **Đổi so với Lead:** Bổ sung bước xác nhận tóm tắt cho `START` và xác nhận 2 nhịp gọn cho `Kick`. *(Đề xuất backlog **[Cần backend mới]**: thêm RPC `cancel_game_v2` trong 60 giây đầu để cứu tình huống bấm nhầm START hoặc trận trong game bị hủy).*

### 10. Có gì quan trọng mà đề xuất của Lead bỏ sót?
1. **Đụng độ `BottomNav` trên 390px:** `BottomNav.tsx:18,39` đang ghim cố định thanh 6 mục + nút tròn vàng `+` nhô lên `-mt-5`. Đặt thêm nút chính dính đáy trong Phòng sẽ đè nhau, ăn ~120px chiều cao và tạo 2 CTA vàng cùng viewport. **Sửa:** Ẩn `BottomNav` bên trong `/rooms/:roomId` (dùng nút `←` trên header). *[Chỉ frontend]*
2. **Thiếu ô `Mã phòng trong game` (6 số Liên Quân):** Chia đội xong vẫn phải phát số phòng trong game Liên Quân để 9 người vào đúng sảnh (giống `lobby details` của NeatQueue). *[Cần backend mới nếu lưu đồng bộ DB; tạm thời cho nhập nhanh vào mẫu text `Chép đội hình` ở frontend]*.
3. **Ranh giới `CRE-13` trong "1 ô Thêm người chơi gộp" & dán nhanh danh sách:** Gộp 1 ô là tốt nhưng bắt buộc tách rõ: chọn gợi ý dropdown = **Thành viên liên kết** (có badge/hồ sơ); dòng cuối tách biệt `"+ Thêm khách ngoài: [tên]"` = **Khách thủ công** (không tự suy diễn theo tên trùng). Đồng thời nên hỗ trợ **dán nhiều tên từ Zalo** (kiểu Keamk). *[Batch add cần backend mới; tách UI CRE-13 chỉ frontend]*.
4. **Mất ngữ cảnh `communityId` khi link sang phòng dùng chung:** Cần truyền/lưu ngữ cảnh cộng đồng để ô `Thêm người chơi` lọc đúng thành viên của cộng đồng đó (CRE-13 bước 2) và nút quay lại trả về đúng nơi. *[Gắn `community_id` thật lên bảng `rooms` cần backend mới]*.
5. **Góc nhìn của 9 người không phải Host & mất mạng 4G:** Member cần thẻ trạng thái cá nhân to rõ đầu màn (*"BẠN Ở ĐỘI XANH · Slot 3"* hoặc *"Hàng chờ #2/5"*), không phải nhìn đống điều khiển bị ẩn của Host; kèm banner rõ ràng khi quay lại từ app Liên Quân bị rớt WebSocket. *[Chỉ frontend]*
6. **Luồng ván tiếp theo (`NORMAL` Giữ/Làm mới vs `COMPETITIVE` BO3/5/7):** Bước Kết quả phải làm rõ lựa chọn `Giữ đội chơi tiếp` (có cảnh báo khi có người dự bị đang chờ theo BR-05) vs `Làm mới đội hình` hoặc `Chuẩn bị ván tiếp`. *[Chỉ frontend]*

---

## (c) Wireframe ASCII 390px cho các màn cần đổi

### 1. Trang Cộng đồng (390px — mặc định `Phòng chơi`, quản lý tại chỗ)
```text
+-----------------------------------+
| <- Cộng đồng    [Cần xử lý 2] [⚙] |
| [A] Hội Custom Cuối Tuần · 128 TV |
+-----------------------------------+
| [Phòng chơi (2)] Bảng tin | Th.v  |
+-----------------------------------+
| 📌 Ghim: Tối nay 20h đánh 3 kèo   |
|    BO3, ưu tiên anh em vào sớm.   |
+-----------------------------------+
| [+ Mở phòng mới]  (chỉ Creator)   |
| +-------------------------------+ |
| | Kèo 5v5 Vui Vẻ #1   [Đang gom]| |
| | Thường · Ngẫu nhiên · 8/10    | |
| | [ ★ Vào phòng ★ ]             | |
| +-------------------------------+ |
| | Kèo BO3 Tryhard     [Đang đấu]| |
| | Xanh 1 - 0 Đỏ · Chờ: 2 người  | |
| | [ Xem phòng ]                 | |
| +-------------------------------+ |
+-----------------------------------+
```

### 2. Phòng Custom — Gộp Chuẩn bị & Chia đội + Bottom Sheet đổi người (390px, ẩn `BottomNav`)
```text
+-----------------------------------+   +-----------------------------------+
| <- Kèo 5v5 #1 · Thường  [Link][⋮] |   | Bottom Sheet (chạm "Minh Anh"):   |
| (●1.Chia đội)──(2.Đấu)──(3.K.quả) |   | Minh Anh (@minhanh) · Đội Xanh    |
+-----------------------------------+   |-----------------------------------|
| [+ Tìm thành viên hoặc thêm khách]|   | ĐỔI VỚI ĐỘI ĐỎ                    |
|  ▾ Minh Anh @minhanh  [Thành viên]|   |  [Đổi] SGP.HoàngLong              |
|  + Thêm khách: "Minh" [Thủ công]  |   |  [Đổi] Tuấn Khỉ 2k2 (Khách)       |
| Chế độ: [Theo Tier ▾]  [Chia lại] |   | ĐỔI VỚI HÀNG CHỜ (2)              |
+-----------------------------------+   |  [Đổi] #1 Nam Rừng (Thành viên)   |
| ĐỘI XANH (5/5)        Tổng: 18đ   |   |  [Đổi] #2 Huy Ad (Khách)          |
| [●] Minh Anh          [Mâm 1▾][⇄] |   |-----------------------------------|
| [○] Nguyễn Gia Bảo 2k [Mâm 3▾][⇄] |   | [Xem hồ sơ]  [Mời khỏi phòng]     |
| ... (3 dòng gọn)                  |   |  (bấm -> "Xác nhận mời Minh Anh?")|
| ĐỘI ĐỎ (5/5)          Tổng: 17đ   |   +-----------------------------------+
| [●] SGP.HoàngLong     [Mâm 1▾][⇄] |
| ...                               |
| [Hàng chờ (2)] [Cấu hình] [L.sử]  |
+-----------------------------------+
| [Chép đội hình] [ ★ BẮT ĐẦU ★ ]   |  (Bấm BẮT ĐẦU -> sheet tóm tắt 5v5)
+-----------------------------------+
```

### 3. Màn mở Link Mời `/join/:inviteCode` (390px)
```text
+-----------------------------------+
| CUSTOMAOV                         |
| +-------------------------------+ |
| | LỜI MỜI VÀO PHÒNG             | |
| | Kèo 5v5 Vui Vẻ #1             | |
| | Chủ phòng: Linh · Hội Cuối Tuần| |
| | Thường · Ngẫu nhiên · 8/10    | |
| |-------------------------------| |
| | Đã đăng nhập:                 | |
| | [ ★ Vào hàng chờ (Minh Anh) ★]| |
| |      Dùng tên khác trong phòng| |
| |-------------------------------| |
| | (Nếu Guest: nút "Đăng nhập để | |
| |  vào hàng chờ" ngay tại đây)  | |
| +-------------------------------+ |
+-----------------------------------+
```

---

## (d) 3 điểm đề xuất của Lead sai nặng nhất

1. **Đặt 2 đội cạnh nhau trên 390px và thêm nút dính đáy đụng `BottomNav`:** Mỗi cột chỉ còn ~155px, không thể hiển thị tên game thủ dài 20–40 ký tự cùng Tier/Rank hoặc 2 dropdown Đường/Tướng mà không vỡ dòng hay nhỏ hơn vùng chạm 44px; còn thanh nút chính dính đáy đè thẳng lên nút tròn vàng `+` của `BottomNav.tsx`, vi phạm nguyên tắc 1 CTA vàng mỗi viewport.
2. **Mặc định `Bảng tin` ở trang Cộng đồng và tách khu `Quản lý` lặp lại `Thành viên & quyền`:** Đi ngược `COM-BR-05` (*gaming là cốt lõi*), dễ lặp lại cảnh trang cộng đồng mở ra thấy bài cũ như Challengermode Space, đồng thời ép Creator chuyển cảnh qua lại thay vì duyệt/phân quyền ngay tại chỗ kèm 1 pill `Cần xử lý (N)`.
3. **Chạm 2 người tự đổi luôn + bấm `Bắt đầu` không có bước xác nhận tóm tắt + tách bước `Tập hợp`/`Chia đội` cứng nhắc:** Tap-2-người dễ đổi nhầm trên mobile khi đụng với xem hồ sơ CRE-13, chọn Tier/Rank và đổi với Hàng chờ khác vùng cuộn; bỏ xác nhận trước `START` là bẫy tai nạn vì backend khóa bất biến đội hình (`BR-03`); còn tách 2 bước `Tập hợp` và `Chia đội` vừa thừa bước với `Ngẫu nhiên` vừa làm câu *"bấm Chia đội là chia luôn"* hỏng ở chế độ `Tier/Rank`.

---

## Vòng 2 — Phản hồi điều chỉnh của Lead

- **A. Đổi người (Câu 5) — Đồng ý.** Dùng chung 1 bảng chọn cho desktop/mobile, bỏ đổi cùng đội, hiển thị chênh lệch điểm sau đổi ở chế độ Mâm/Rank và **không** hoàn tác khi đổi với hàng chờ (đúng bất biến `BR-08`) đều hợp lý. Chỉ thêm 1 ràng buộc: toast `Hoàn tác` đổi hai đội phải tự ẩn ngay khi `version` phòng đổi do sự kiện khác hoặc chuyển pha để tránh hoàn tác đè trạng thái mới.
- **B. Hàng 44px trên 390px (Câu 6) — Đồng ý khung 1 hàng 44px, phản đối 2 chi tiết thao tác:**
  1. **Mở/đóng bảng 10 lần khi gán tay ở `Đang đấu`:** Bổ sung nút **`Lưu & Người tiếp theo →`** trong bảng sửa Đường/Tướng để Host đi liền mạch qua cả 10 người trong 1 lần mở (giữ nút `Tự động Tướng/Đường` ngay đầu đội hình).
  2. **Tên bị cắt quá sớm trên 390px:** Dùng nhãn đường ngắn quen miệng của Liên Quân VN (**`Top / Rừng / Mid / AD / SP`**) thay vì *"Đường giữa"* để nhường thêm ~40px cho tên; tên cắt `…` luôn hiện đầy đủ trong bảng mở ra và `title` trên desktop.
- **C. Chia sẻ (Câu 8) — Đồng ý.** Bỏ ảnh Canvas ở bản đầu và đặt ô `Mã phòng trong game` (tùy chọn, chưa lưu server) ngay trong hộp chia sẻ là gọn phạm vi. Lưu tạm mã phòng theo phiên của ván hiện tại để mở lại không phải gõ lại, và dùng luôn khung xem trước làm vùng chọn tay dự phòng khi trình duyệt trong Zalo chặn clipboard.
- **D. Dán nhiều tên (Câu 10) — Đồng ý hướng làm & ranh giới `CRE-13`, cần 2 điều kiện kỹ thuật để không vỡ trên Supabase v2:**
  1. Tự làm sạch tiền tố điểm danh kiểu Zalo (`1. `, `2) `, dòng trống) ngay trong danh sách xem trước, cho bỏ chọn/sửa tên quá 40 ký tự trước khi bấm `Thêm N khách`.
  2. Gửi lệnh `add` **tuần tự** cập nhật `version` sau mỗi lệnh (không gọi song song vì xung đột `expected_version`), kèm nút **`Thử lại các dòng lỗi`** nếu người khác vừa vào phòng làm lệch `version` giữa chừng.
- **Câu hỏi mới (Thành viên mở phòng từ trang cộng đồng chưa có link mời) — Đồng ý dùng chung màn xem trước, nhưng phân nhánh theo trạng thái:**
  - **Chưa trong phòng & phòng đang `OPEN` / `PREPARING`:** Mở màn xem trước với CTA chính 1 chạm **`Vào hàng chờ`** + nút phụ **`Xem phòng trước`**.
  - **Đã trong phòng, hoặc phòng đang `IN_GAME` / `CLOSED`:** Vào thẳng `/rooms/:roomId` (không chặn bằng màn xem trước; người chưa ở hàng chờ vẫn có nút `Vào hàng chờ cho ván sau` bên trong).
  - **[Cần backend mới]:** Gắn `community_id` (nullable FK) lên `rooms` và mở RPC xem trước + `join` theo `room_id` khi tài khoản là thành viên hợp lệ của cộng đồng đó (không cần `invite_code`, vẫn giữ giới hạn Queue 50 theo `BR-14`).
