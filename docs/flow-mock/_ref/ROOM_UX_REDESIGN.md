# Audit & Đề xuất đơn giản hoá luồng chia đội và giao diện phòng Custom

Tài liệu này tổng hợp kết quả audit UX/UI và luồng nghiệp vụ cho **Chia đội nhanh (`/quick-team`)**, **Tạo/Vào phòng (`/rooms/new`, `/join/:inviteCode`)** và **Phòng Custom (`/rooms/:roomId`)**, làm cơ sở để Lead chốt thiết kế và chia task implement.

> **Lưu ý phạm vi:** Chỉ đề xuất thay đổi tầng trình bày (UI/IA/luồng frontend) dựa trên RPC, RLS, SQL và hợp đồng Room Modes v2 / Open Room v1 hiện có. Không đề xuất sửa SQL/RPC/contract backend; mọi nhu cầu vượt quá contract hiện tại được tách riêng ở mục 5.3.

---

## 1. Bản đồ luồng hiện tại & sự khác biệt Mock vs Supabase

### 1.1 Một route `/rooms/:roomId` nhưng có 3 giao diện khác nhau

Khi truy cập `/rooms/:roomId`, `RoomDetail.tsx:129-133` và `RoomModesGate.tsx:5-11` điều hướng qua 2 lớp gate:

| Chế độ / Điều kiện | Component render | Người dùng thật (Supabase) thấy gì? | Mock mode thấy gì? |
| --- | --- | --- | --- |
| **Room Modes v2** (`lifecycle_contract_version === 2` hoặc phòng tạo mới từ `/rooms/new` ở mock) | `RoomModesConsole` (`src/components/domain/room-modes/RoomModesConsole.tsx`) | Toàn bộ lifecycle v2: `OPEN → PREPARING → IN_GAME → BETWEEN_GAMES / MATCH_COMPLETE / SERIES_COMPLETE → CLOSED`, đọc/ghi qua `read_room_state_v2` và các RPC `*_v2`. | Cùng UI `RoomModesConsole`, nhưng đọc/ghi từ `localStorage` (`customaov.room-modes-demo.v2` trong `src/api/roomModes.ts:9-98`). |
| **Supabase Open Room v1** (`roomsAdapter.roomView === 'open-room'` và phòng chưa bật v2) | `SupabaseRoomView` (`src/components/domain/SupabaseRoomView.tsx`) | Snapshot + Realtime v1 (`PersonalQueueStatus`, `RoomConfigPanel`, `OpenRoomControls`, `OpenRoomLineup`, `SeriesPanel`, `OpenRoomQueue`). | Không chạy ở mock (vì `roomsAdapter.roomView` là `'mock'`). |
| **Mock Legacy** (`roomsAdapter.roomView !== 'open-room'` và ID không nằm trong `localStorage` v2, ví dụ `/rooms/AOV-1024`) | `MockRoomView` (`src/pages/RoomDetail.tsx:187-546`) | **Không bao giờ thấy** trên Supabase với UUID thật; chỉ xuất hiện nếu người dùng mở link mẫu `/rooms/AOV-1024` (vốn là mock fixture). | Giao diện 2 cột Team Xanh / Team Đỏ + bảng 3 tab (`Công cụ`, `Cấu hình`, `Ghi chú`) + `Chat phòng`. Không có hàng chờ FIFO, không có pha trận (`START/END`). |

Ngoài ra, tại `/rooms/new` (`src/pages/CreateRoom.tsx:125-132`):
- Khi `roomModesEnabled()` trả `true`, render `RoomModesWizard` (dùng `<select>` thuần, hỗ trợ `NORMAL` và `COMPETITIVE BO1/3/5/7`).
- Khi `false`, render `LegacyCreateRoom` (dùng `RadioGroup` + `Badge` + `PageHeader`, chỉ hỗ trợ `BO3/5/7`).

### 1.2 Bản đồ luồng theo vai trò (từ Landing/Dashboard → Đã chia đội & Bắt đầu)

Số bước/click được đo từ điểm bắt đầu phổ biến đến khi **"đã chia đội 5v5 & bấm Bắt đầu trận"** (hoặc chia xong đội với Quick Team):

| Vai trò | Điểm vào & Quyền thực tế (`App.tsx`, `RequireRole.tsx`, `openRoomPermissions`) | Luồng hiện tại | Số bước/click tới "Đã chia đội & Bắt đầu" |
| --- | --- | --- | --- |
| **Guest** (chưa đăng nhập) | Chỉ vào được `/`, `/quick-team`, `/tournaments`, `/communities`. Bấm vào phòng/dashboard bị chuyển tới `/?login=login&next=...` (`RequireAuth.tsx:19`). | **Quick Team:** `/` → click `Chia đội` trên TopNav/BottomNav → nhập 10 tên → chọn phương pháp (nếu Tier/Rank phải chọn thêm 10 dropdown) → bấm `Chia đội`. | **Quick Team:** ~13 click/nhập (10 ô tên + chọn mode + `Chia đội`). **Phòng Custom:** Không vào được (bị chặn đăng nhập). |
| **User (Thành viên)** (`role: 'user'`) | Vào được `/dashboard`, `/join/:inviteCode`, `/rooms/:roomId`, `/quick-team`. Bị chặn ở `/rooms/new` (`RequireRole.tsx:12`). | Nhận link mời `/join/:code` → nhập/xác nhận tên hiển thị (`JoinRoom.tsx:79-111`) → bấm `Vào phòng` → vào `/rooms/:roomId` → đứng chờ trong `Hàng chờ` (không có quyền chuẩn bị/chia đội/bắt đầu). Sau trận: bấm `Vào hàng chờ` (nếu rời hàng) hoặc `Rời phòng`. | **2 click** để vào hàng chờ (`/join/:code` → `Vào phòng`). Không thể tự chia đội hay bắt đầu. |
| **Host / Admin owner** (`canOrganize && user.id === host_user_id`) | Tạo phòng tại `/rooms/new`, điều hành toàn bộ phòng mình sở hữu. | **Supabase v2 (RoomModesWizard → RoomModesConsole):**<br>1. TopNav `+ Tạo phòng` (1 click)<br>2. Wizard 4 bước: nhập tên phòng + chọn chế độ → `Tiếp tục` ×3 → `Tạo phòng` (5 thao tác)<br>3. Tại phòng (`OPEN`): nếu tự chơi bấm `Tham gia với tư cách người chơi` (1 click) + thêm tối đa 9–10 người khách (mỗi người gõ tên + bấm `Thêm vào hàng chờ` = 20 thao tác) hoặc gửi link mời<br>4. Bấm `Chuẩn bị đội hình` (1 click → `PREPARING`)<br>5. (Nếu Tier/Rank: nhập 10 ô điểm số thủ công) → bấm `Chia và lưu đội hình` (1 click)<br>6. Bấm `Bắt đầu trận` (1 click → `IN_GAME`). | **Tối thiểu 10 bước/click** (chưa tính nhập 10 người chơi; nếu tính tự thêm 10 khách là **~30 thao tác**).<br>*Ghi chú Mock Legacy:* Không có bước Chuẩn bị/Bắt đầu; mở `/rooms/AOV-1024` là thấy sẵn 10 người đã chia. |
| **Admin non-owner** (`role: 'admin'`, `user.id !== host_user_id`) | Có thể tạo phòng mới (`/rooms/new`), nhưng khi vào phòng của người khác chỉ có vai trò như **User / Khán giả** (`openRoomPermissions` kiểm tra `snapshot.room.host_user_id === userId`, `roomActions.ts:110`). | Giống **User** (phải tham gia qua invite link; không thấy `Điều hành phòng`; thấy dòng `"Chỉ chủ phòng có quyền điều hành."` ở `RoomModesConsole.tsx:85`). | Giống **User** (2 click vào hàng chờ). |
| **Super Admin** (`role: 'super_admin'`) | `canOrganize === true`; vào được `/platform-admin` (hiện chỉ là placeholder `"Quản lý quyền đang được phát triển"`, `App.tsx:35`). Trong phòng của người khác vẫn theo ownership (`host_user_id`). | Nếu là chủ phòng: giống **Host / Admin owner**. Nếu không phải chủ phòng: giống **Admin non-owner / User**. | Giống Host (nếu sở hữu phòng) hoặc User (nếu không sở hữu). |

---

## 2. State Machine phòng & Ma trận Action theo vai trò

### 2.1 State Machine Room Modes v2 (`src/api/roomModesTypes.ts:5`, `RoomModesConsole.tsx`)

Phòng v2 phân biệt rõ 2 chế độ: **NORMAL** (`best_of: null`) và **COMPETITIVE** (`best_of: 1 | 3 | 5 | 7`), với 7 phase (`phase_v2`):

| Phase (`phase_v2`) | Ý nghĩa nghiệp vụ | Điều kiện chuyển trạng thái | Host (Owner) làm được gì | Member (Active) làm được gì | Khán giả / Non-owner Admin |
| --- | --- | --- | --- | --- | --- |
| **`OPEN`** | Phòng mới mở, đang gom người vào hàng chờ. | Mặc định khi tạo phòng. Sang `PREPARING` khi Host bấm `Chuẩn bị đội hình` (`prepare`). | - Copy link mời<br>- Cấu hình `playStyle` / `splitTool`<br>- Thêm người chơi khách (`add`)<br>- Kick thành viên (`kick`)<br>- Tham gia làm người chơi (`join`) / Rời (`leave`) / Vào lại hàng (`queue`)<br>- **Chuẩn bị đội hình (`prepare`)**<br>- Đóng phòng (`close`) | - Xem vị trí hàng chờ<br>- Vào lại hàng chờ (`queue`, nếu chưa ở queue)<br>- Rời phòng (`leave`) | - Mở link mời để tham gia (`join`)<br>- Xem danh sách công khai nếu phòng public (`PublicRoomAccess`) |
| **`PREPARING`** | Đang chốt danh sách 10 người & chia đội 5v5. | Từ `OPEN` / `BETWEEN_GAMES` / `SERIES_COMPLETE` / `MATCH_COMPLETE` (`rotate`). Sang `IN_GAME` khi đủ 10 người 5v5 và Host bấm `Bắt đầu trận` (`start`). | - Cấu hình `playStyle` / `splitTool` (đổi tool xóa bản chia hiện tại)<br>- Nhập điểm Tier/Rank (nếu mode ≠ random)<br>- **Chia và lưu đội hình (`lineup`)**<br>- Đổi chỗ Selected↔Selected / Selected↔Waiting (`swap`)<br>- Điền vị trí trống (`fill`)<br>- Thêm khách (`add`), Kick (`kick`)<br>- **Bắt đầu trận (`start`)** khi đủ 5v5<br>- Đóng phòng (`close`) | - Xem mình đã được chọn hay đang chờ<br>- Rời phòng (`leave`) | - Mở link mời để vào hàng chờ (`join`) |
| **`IN_GAME`** | Đang thi đấu. Roster & team của ván **bị khóa bất biến** (BR-03, BR-10). | Từ `PREPARING` (`start`). Sang `MATCH_COMPLETE` (NORMAL), `BETWEEN_GAMES` (COMPETITIVE chưa clinch), hoặc `SERIES_COMPLETE` (COMPETITIVE đã clinch) khi `confirm` thành công. | - Chọn/Tự động/Lưu/Xóa bản nháp **Tướng & Đường** (`assign`)<br>- Nhập `Match ID` + `Bên thắng` + tick xác nhận → **Xác nhận kết quả (`confirm`)**<br>- Thêm khách (`add`) / Kick (`kick`, không sửa snapshot ván đang chạy)<br>- *Không thể Đóng phòng nếu Series chưa complete* (`RoomModesConsole.tsx:95`) | - Xem đội hình & Tướng/Đường đã lưu<br>- Rời phòng (`leave`, không ảnh hưởng snapshot ván đang chạy) | - Xem kết quả công khai (nếu public) |
| **`MATCH_COMPLETE`** *(chỉ NORMAL)* | Trận vừa kết thúc và đã khóa kết quả. | Từ `IN_GAME` sau `confirm`. Sang `PREPARING` qua `rotate` (`keep` hoặc `refresh`), hoặc `CLOSED`. | - **Giữ đội hình (`rotate: keep`)**: giữ người hợp lệ sang `PREPARING`<br>- **Làm mới đội hình (`rotate: refresh`)**: loại 10 người vừa chơi, bốc tối đa 10 FIFO sang `PREPARING`<br>- Thêm khách / Kick<br>- Đóng phòng (`close`) | - Vào lại hàng chờ (`queue`) / Rời phòng (`leave`) | - Xem lịch sử trận |
| **`BETWEEN_GAMES`** *(chỉ COMPETITIVE, BO3/5/7 chưa clinch)* | Nghỉ giữa các ván trong cùng Series. | Từ `IN_GAME` sau `confirm` khi chưa đủ điểm thắng Series. Sang `PREPARING` khi bấm `Chuẩn bị ván tiếp` (`prepare`). | - **Chuẩn bị ván tiếp (`prepare`)**<br>- Thêm khách / Kick<br>- *Bị khóa Đóng phòng* vì Series chưa hoàn tất | - Rời phòng (`leave`) | - Xem tỷ số Series & lịch sử |
| **`SERIES_COMPLETE`** *(chỉ COMPETITIVE, đã clinch hoặc BO1)* | Chuỗi BO đã có đội thắng chung cuộc. | Từ `IN_GAME` sau `confirm` đạt target (1/2/3/4). Sang `PREPARING` (Series mới) hoặc `CLOSED`. | - **Chuẩn bị đội hình (`prepare`)** cho Series mới<br>- Đóng phòng (`close`) | - Vào lại hàng chờ / Rời phòng | - Xem kết quả Series |
| **`CLOSED`** | Phòng đã đóng vĩnh viễn. | Từ `OPEN`, `PREPARING`, `MATCH_COMPLETE`, `SERIES_COMPLETE`. | - Chỉ xem lịch sử trận (`historyRoomV2`, `detailGameV2`) | - Chỉ xem lịch sử | - Chỉ xem kết quả công khai (nếu public) |

### 2.2 State Machine Open Room v1 (`SupabaseRoomView.tsx` + `openRoomPermissions`)

Để đối chiếu khi migrate/hỗ trợ phòng v1:
- `status: 'open' | 'closed'`, `current_round_state: 'idle' | 'preparing' | 'active' | 'ended'`.
- `idle` / `ended` → Host bấm `Chuẩn bị vòng` (`prepareNextOpenRoomRound`, bắt buộc ≥10 waiting) → `preparing` → Host bấm `Chia ngẫu nhiên / Tier / Rank` (`saveOpenRoomLineup`) hoặc `Đổi chỗ` (`swap`) / `Replace` (`replace`) → đủ 5v5 bấm `Bắt đầu` (`startOpenRoomRound` hoặc `startSeriesGame` nếu có `best_of`) → `active` → `endOpenRoomRound` (nếu không `best_of`) hoặc `SeriesPanel` (`assignSeriesGame` + `reportSeriesResult`).
- **Mock Legacy (`MockRoomView`):** Không có state machine (`finished = false` cố định ở `RoomDetail.tsx:369`), chỉ là bảng chia đội tĩnh.

---

## 3. Danh sách vấn đề UX xếp hạng (P0 / P1 / P2)

### P0 — Nghiêm trọng (Gây hiểu nhầm nghiệp vụ, đứt luồng hoặc sai luật đã duyệt)

1. **[P0] Vi phạm BR-01: Phòng `NORMAL` lại hiển thị tỷ số `BO1` trong `RoomModesConsole`**
   - **Bằng chứng:** `RoomModesConsole.tsx:99` (`{state.series && <p className="font-semibold">Đội Xanh {state.series.blue_wins} — {state.series.red_wins} Đội Đỏ · BO{state.series.best_of}</p>}`) và screenshot `base-frontend-web/docs/screenshots/ux-a01/room-v2-ingame-390.png` (hiển thị `"Đội Xanh 0 — 0 Đội Đỏ · BO1"` dù phòng là `"Thường · Đang thi đấu"`).
   - **Tác động:** Theo `ROOM_MODES_IMPLEMENTATION_PLAN.md` (BR-01, mục 3), NORMAL dùng internal Series BO1 nhưng **UI không được hiện tổng BO score**. Hiện `BO1` làm Host tưởng mình đang đánh giải BO1.

2. **[P0] 3 giao diện hoàn toàn khác nhau trên cùng route `/rooms/:roomId` gây sốc ngữ cảnh**
   - **Bằng chứng:** `RoomDetail.tsx:129-133` (`MockRoomView` vs `SupabaseRoomView` vs `RoomModesConsole`). So sánh `room-detail-1440.png` (2 cột Team Xanh/Đỏ có avatar, icon lane, chat, tab Công cụ) với `room-v2-preparing-1440.png` (danh sách text dọc đơn điệu, không màu đội ở `PREPARING`, không icon, toàn `<select>` thô).
   - **Tác động:** Người dùng/tester xem bản mock (`AOV-1024`) kỳ vọng giao diện đẹp có chat, random tướng, kéo thả; khi sang phòng thật (Supabase v1 hoặc v2) lại gặp UI hoàn toàn khác, mất hết định hướng.

3. **[P0] Công cụ demo không hoạt động nhưng trông như nút thật (`MockRoomView`)**
   - **Bằng chứng:** `RoomDetail.tsx:102-109, 276` (`TOOLS`: `Random lane`, `Random tướng`, `Hộp bí ẩn`, `Chế độ trình chiếu` đều gọi `comingSoon(title)`, chỉ duy nhất `Chia đội cân bằng` chạy thật). Xem `room-detail-1440.png` (cột phải tab `Công cụ`: 5 nút thiết kế giống hệt nhau, có mũi tên `ChevronRight`, không badge "Sắp có").
   - **Tác động:** Người dùng bấm vào 4/5 công cụ đều bị toast "Sắp có", tạo cảm giác tính năng bị hỏng hoặc lừa click.

4. **[P0] Không rõ "tôi đang ở đâu / bước tiếp theo là gì" & thiếu một CTA chính duy nhất trong `RoomModesConsole`**
   - **Bằng chứng:** `RoomModesConsole.tsx:91-96` và `room-v2-preparing-390.png`, `room-v2-ingame-390.png`.
   - Ở `PREPARING`, nút `Chia và lưu đội hình` và `Bắt đầu trận` nằm cạnh nhau ở card `Điều hành phòng`, tách rời khỏi danh sách 10 người ở card `Đội hình chuẩn bị` bên dưới.
   - Ở `IN_GAME`, card `Điều hành phòng` chỉ còn đúng 1 nút `Đóng phòng` bị disable (`room-v2-ingame-390.png`), chiếm chỗ ở đầu trang, trong khi hành động chính (`Lưu Tướng/Đường` và `Xác nhận kết quả`) bị đẩy xuống tận dưới danh sách 10 người.
   - Ở `RoomModesConsole.tsx:109`, nút `Xác nhận kết quả` bị disable âm thầm nếu `assignments !== null` (chưa bấm `Lưu Tướng/Đường`), dòng nhắc nằm dưới nút nên dễ bị bỏ qua.

5. **[P0] Khác biệt giữa `Quick Tools` trên Dashboard và thực tế**
   - **Bằng chứng:** `HomeUser.tsx:42-54`: `Chia đội công bằng` và `Random lane / tướng` đều hardcode `to: '/rooms/AOV-1024'`.
   - **Tác động:** Trên Supabase mode, bấm công cụ ở Dashboard lại nhảy vào phòng mock `AOV-1024` không lưu được dữ liệu, thay vì dẫn tới `/quick-team` hoặc phòng thật của user.

---

### P1 — Cao (Cản trở thao tác trên Mobile 390px hoặc làm luồng chia đội rườm rà)

6. **[P1] Trùng lặp hiển thị danh sách 10 người được chọn ở `SupabaseRoomView` (v1)**
   - **Bằng chứng:** `SupabaseRoomView.tsx:210-240`: `OpenRoomLineup` hiển thị 10 người chia 2 cột Team A / Team B, ngay bên dưới `OpenRoomQueue` (`OpenRoomQueue.tsx:128-181`) lại render thêm bảng `Được chọn (10)` lặp lại đúng 10 người đó!
   - **Tác động:** Trang bị kéo dài gấp đôi trên mobile 390px, người dùng không biết nên thao tác menu `⋮` ở card trên hay bảng dưới.

7. **[P1] Thao tác `Swap / Fill / Kick` trong `RoomModesConsole` dùng 3 dropdown rời rạc ở cuối trang**
   - **Bằng chứng:** `RoomModesConsole.tsx:114-116` và `room-v2-preparing-1440.png` / `room-v2-preparing-390.png`.
   - Để đổi chỗ 2 người hoặc điền người từ hàng chờ vào slot trống, Host phải cuộn xuống card `Hàng chờ` ở gần cuối trang, chọn trong 2 `<select>` (`Người được chọn` và `Người đổi / thêm vào`), chọn `Vị trí trống`, rồi bấm nút. Không thể click trực tiếp lên thẻ người chơi ở `Đội hình chuẩn bị` như `OpenRoomLineup` (`OpenRoomLineup.tsx:145-152`) hay `QuickTeam` (`QuickTeam.tsx:57`).

8. **[P1] Nhập Tier/Rank ở `RoomModesConsole` là ô số thô (`type="number"`), không có danh mục như `QuickTeam`**
   - **Bằng chứng:** `RoomModesConsole.tsx:102` (`<input type="number" min="1" max="99999">`) so với `QuickTeam.tsx:39` (dropdown `Mâm 1..5` và `RANK_CATALOG` 32 bậc từ Đồng III → Chiến Thần).
   - **Tác động:** Host tạo phòng chế độ `Theo Tier` hoặc `Theo Rank` ở v2 phải tự nhớ điểm quy ước (ví dụ `8 / 4 / 2 / 1 / 0.5` hay `45` cho Chiến Thần), cực kỳ dễ nhập sai hoặc nản.

9. **[P1] Thông tin & CTA quan trọng nằm dưới fold ở 390px**
   - **Bằng chứng:** `room-v2-preparing-390.png` và `room-v2-ingame-390.png`:
   - Trên 390px, phần đầu trang bị chiếm bởi: Banner demo (2 dòng) + TopNav + Header + dòng meta phiên bản + `Liên kết mời` + card `Tham gia phòng` (`Tham gia với tư cách người chơi`) + card `Điều hành phòng`.
   - Kết quả là ở `IN_GAME`, danh sách đội hình 2 đội và form `Xác nhận kết quả` đều nằm hoàn toàn dưới fold; ở `PREPARING`, `Hàng chờ` và nút thêm khách nằm tận màn hình thứ 3–4.
   - Ở `room-detail-390.png`, `Team Xanh` + `Team Đỏ` xếp dọc chiếm ~2.5 màn hình trước khi thấy tab `Công cụ`.

10. **[P1] Kéo thả (`Drag & Drop`) trong `MockRoomView` không hoạt động trên cảm ứng (390px) và fallback `⋮` khó khám phá**
    - **Bằng chứng:** `RoomDetail.tsx:587-606` dùng HTML5 Drag Events (`onDragOver`/`onDrop` với `DRAG_TYPE`), vốn không chạy trên trình duyệt mobile (iOS/Android). Fallback duy nhất là icon `⋮` (`MoreVertical`) nhỏ ở góc phải mỗi dòng (`RoomDetail.tsx:680+`).
    - Ngược lại, cơ chế **tap-to-select 2 người → Đổi chỗ** ở `QuickTeam.tsx:57` và `OpenRoomLineup.tsx:145-152` hoạt động đồng nhất cả desktop lẫn mobile.

11. **[P1] Dư thừa card `Tham gia phòng` đối với Host khi đang `IN_GAME` hoặc đã có nút trên Header**
    - **Bằng chứng:** `RoomModesConsole.tsx:89` và `room-v2-ingame-390.png`: Card `Tham gia phòng` luôn hiển thị to ngang bằng card `Điều hành phòng`, kể cả khi Host không có nhu cầu tự vào làm người chơi.

---

### P2 — Trung bình (Nhất quán ngôn ngữ, thẩm mỹ & luồng phụ)

12. **[P2] Thuật ngữ không nhất quán giữa các màn hình**
    - **Bằng chứng:**
      - `RoomConfigPanel.tsx:7-16`: dùng tiếng Anh (`Fun / Tryhard`, `Random / Tier / Rank`, `Private / Public`, `Players`), trong khi `RoomModesWizard.tsx:30-35` và `RoomModesConsole.tsx:96` dùng tiếng Việt (`Vui vẻ / Nghiêm túc`, `Ngẫu nhiên / Theo Tier / Theo Rank`, `Riêng tư / Công khai`).
      - `OpenRoomLineup.tsx:128-172` dùng `Team A / Team B`, trong khi `SeriesPanel.tsx:97` và `RoomModesConsole.tsx:101` dùng `Đội Xanh / Đội Đỏ` (hoặc `Team Xanh / Team Đỏ` ở `RoomDetail.tsx:98`).

13. **[P2] `RoomModesWizard` (`/rooms/new`) bị hạ cấp UI so với `LegacyCreateRoom`**
    - **Bằng chứng:** `RoomModesWizard.tsx:28-38` dùng `<ol>` chữ thuần + `<select>` cho tất cả lựa chọn, trong khi `LegacyCreateRoom` (`CreateRoom.tsx:230-350`) có segmented step bar đẹp, `RadioGroup` dạng card có icon và mô tả rõ ràng.

14. **[P2] `QuickTeam` (`/quick-team`) cô lập, không có đường chuyển sang Tạo phòng**
    - **Bằng chứng:** `QuickTeam.tsx:62` chỉ có `Đổi chỗ` và `Sao chép kết quả`. Nếu 10 người đã nhập xong và Host (`canOrganize`) muốn lưu lịch sử trận hoặc đánh BO3/5/7, phải thoát ra `/rooms/new` và nhập lại từ đầu.

---

## 4. Đề xuất Kiến trúc Thông tin (IA) mới & Wireframes

### 4.1 Nguyên tắc thiết kế Lobby mới

1. **Một ngôn ngữ thị giác & một mô hình Lobby theo bước (Stepper):**
   Thanh tiến trình 4 bước luôn ghim ở đầu phòng để mọi vai trò biết **"Mình đang ở đâu — Bước tiếp theo là gì"**:
   `[ 1. Tập hợp ] ──▶ [ 2. Chia đội ] ──▶ [ 3. Thi đấu ] ──▶ [ 4. Kết quả ]`
2. **Đúng MỘT CTA chính (nút vàng đặc) theo `(Phase × Vai trò)`:**
   - **Host:**
     - `OPEN`: **"Chuẩn bị đội hình"** (chỉ enable hoặc gợi ý rõ khi có người; theo BR-06/v2 có thể chuẩn bị ngay cả khi chưa đủ 10 để bù dần).
     - `PREPARING` (chưa chia 5v5): **"Chia đội hình"** (`lineup`).
     - `PREPARING` (đã đủ 5v5): **"Bắt đầu trận"** (`start`).
     - `IN_GAME`: **"Xác nhận kết quả"** (`confirm`, mở modal/drawer nhập Match ID + Bên thắng sau khi chọn Tướng/Đường xong).
     - `MATCH_COMPLETE` (NORMAL): **"Giữ đội & Chơi tiếp"** (hoặc chọn **"Làm mới đội hình"** cạnh bên dạng outline).
     - `BETWEEN_GAMES` / `SERIES_COMPLETE` (COMPETITIVE): **"Chuẩn bị ván tiếp"** / **"Series mới"**.
   - **User / Khán giả:**
     - Chưa vào phòng (`OPEN/PREPARING`): **"Tham gia hàng chờ"** (từ link mời).
     - Đã là member nhưng ngoài hàng chờ: **"Vào lại hàng chờ"**.
     - Đang ở trong hàng chờ / đang thi đấu: không có CTA vàng đặc (chỉ hiện badge trạng thái cá nhân + nút phụ `Rời phòng`).
3. **Gom panel phụ để giảm chiều cao trang:**
   - Trên **1440px**: Bố cục 2 cột (`Main Workspace ~65%` bên trái + `Side Panel dạng Tab ~35%` bên phải gồm 3 tab: `Hàng chờ (N)`, `Cấu hình`, `Lịch sử (M)`).
   - Trên **390px**: `Compact Header + Stepper` → `Status Pill của tôi` → `Main Workspace` (2 đội Xanh/Đỏ) → `Sticky Bottom Action Bar` (chứa **1 CTA chính** trên BottomNav hoặc ngay dưới đội hình) → các phần phụ (`Hàng chờ`, `Cấu hình`, `Lịch sử`) thu gọn thành **Tabs** ngay bên dưới để không bị cuộn 5–6 màn hình.
4. **Thống nhất thao tác Swap / Fill / Kick trực tiếp trên thẻ người chơi:**
   - Bỏ 3 `<select>` rời rạc ở cuối trang.
   - Dùng cơ chế **Tap-to-select (chạm 1 người → chạm người thứ 2 hoặc chạm slot trống / người ở Hàng chờ → Đổi chỗ / Điền vào)** hoạt động mượt trên cả 390px và 1440px, kèm menu `⋮` cho `Mời ra (Kick)`.
5. **Tách bạch Demo vs Thật:**
   - Bỏ 4 nút công cụ giả (`Random tướng`, `Hộp bí ẩn`, `Chế độ trình chiếu`, `Random lane` fake) khỏi `MockRoomView` hoặc gắn badge `Sắp ra mắt` không bấm được; ở Room Modes v2, `Tự động Tướng/Đường` chỉ xuất hiện ở `IN_GAME` (đúng nơi nó hoạt động thật).
   - Sửa `HomeUser.tsx` mục `QUICK_TOOLS`: dẫn `Chia đội công bằng` về `/quick-team`.

---

### 4.2 Wireframes ASCII (1440px & 390px)

#### State 1: `OPEN` (Tập hợp người chơi)

**Desktop (1440px):**
```text
+-----------------------------------------------------------------------------------+
| [Phòng #INVITE]  Tên phòng  ·  Thường (hoặc Thi đấu BO3)  ·  [Đang mở] [Live]    |
| Stepper: (● 1. Tập hợp) ── ( 2. Chia đội ) ── ( 3. Thi đấu ) ── ( 4. Kết quả )    |
|-----------------------------------------------------------------------------------|
| Link mời: https://.../join/xxxx [Sao chép]  | Vai trò của bạn: Chủ phòng [Tham gia]|
+-----------------------------------------------------------------------------------+
| MAIN WORKSPACE (~65%)                       | SIDE PANEL (~35%)                   |
| +-----------------------------------------+ | [ Hàng chờ (8) ] [ Cấu hình ] [ LS ]|
| | Sẵn sàng bắt đầu                        | | +---------------------------------+ |
| | Hiện có 8 người trong hàng chờ.         | | | [+ Tên khách... ] [Thêm]        | |
| | Cần tối thiểu 10 người để bắt đầu 5v5.  | | | 1. Player 1         [FIFO #1] ⋮ | |
| |                                         | | | 2. Player 2         [FIFO #2] ⋮ | |
| |      [ ★ CHUẨN BỊ ĐỘI HÌNH ★ ]          | | | ...                             | |
| |                                         | | | 8. Player 8         [FIFO #8] ⋮ | |
| | (Hoặc với User: "Bạn đang ở vị trí #3") | | +---------------------------------+ |
| +-----------------------------------------+ | [Đóng phòng] (ghost ở chân panel)   |
+-----------------------------------------------------------------------------------+
```

**Mobile (390px):**
```text
+-----------------------------------+
| Tên phòng · Thường · [Đang mở]    |
| (●1)──(2)──(3)──(4)  [Copy Link]  |
+-----------------------------------+
| Trạng thái: 8/10 người · Chủ phòng|
| [ ★ CHUẨN BỊ ĐỘI HÌNH ★ ]         |
+-----------------------------------+
| [ Hàng chờ (8) ] [Cấu hình] [ LS ]|
| +-------------------------------+ |
| | [+ Tên khách... ]    [Thêm]   | |
| | 1. Player 1             [⋮]   | |
| | 2. Player 2             [⋮]   | |
| | ...                           | |
| +-------------------------------+ |
| [Tham gia chơi]    [Đóng phòng]   |
+-----------------------------------+
```

#### State 2: `PREPARING` (Chia đội & Chỉnh đội hình)

**Desktop (1440px):**
```text
+-----------------------------------------------------------------------------------+
| Tên phòng · Thường · Stepper: (✓ 1) ── (● 2. Chia đội) ── ( 3 ) ── ( 4 )          |
+-----------------------------------------------------------------------------------+
| MAIN WORKSPACE (~65%)                       | SIDE PANEL (~35%)                   |
| [ Công cụ chia: Ngẫu nhiên ▾ ]              | [ Hàng chờ (2) ] [ Cấu hình ] [ LS ]|
| (Nếu Tier/Rank: chọn Tier 1-5 / Rank ngay   | +---------------------------------+ |
|  trên từng thẻ người chơi!)                 | | 1. Waiting A   [Điền vào trống] | |
| +-------------------+ +-------------------+ | | 2. Waiting B   [Đổi với...]    | |
| | ĐỘI XANH (5/5)    | | ĐỘI ĐỎ (5/5)      | | +---------------------------------+ |
| | [1] P1  [Tier▾] ⋮ | | [2] P6  [Tier▾] ⋮ | |                                     |
| | [3] P2  [Tier▾] ⋮ | | [4] P7  [Tier▾] ⋮ | | Hướng dẫn: Chạm 2 người bất kỳ    |
| | ...               | | ...               | | (kể cả từ Hàng chờ) để Đổi chỗ.   |
| +-------------------+ +-------------------+ |                                     |
| [Chia lại đội hình]   [ ★ BẮT ĐẦU TRẬN ★ ]  |                                     |
+-----------------------------------------------------------------------------------+
```

**Mobile (390px):**
```text
+-----------------------------------+
| Tên phòng · (✓1)──(●2)──(3)──(4)  |
+-----------------------------------+
| [Chế độ: Ngẫu nhiên ▾] [Chia đội] |
| +-------------------------------+ |
| | ĐỘI XANH (5/5)                | |
| | [1] P1 (chạm để đổi)      [⋮] | |
| | ...                           | |
| +-------------------------------+ |
| +-------------------------------+ |
| | ĐỘI ĐỎ (5/5)                  | |
| | [2] P6 (chạm để đổi)      [⋮] | |
| | ...                           | |
| +-------------------------------+ |
| [Hàng chờ (2)] [Cấu hình] [Lịch sử]|
+-----------------------------------+
| Sticky Bar: [ ★ BẮT ĐẦU TRẬN ★ ]  |
+-----------------------------------+
```

#### State 3: `IN_GAME` (Thi đấu & Chọn Tướng/Đường + Xác nhận kết quả)

**Desktop (1440px):**
```text
+-----------------------------------------------------------------------------------+
| Tên phòng · Ván 1 (hoặc Series Xanh 1 - 0 Đỏ · BO3) · (✓1)──(✓2)──(● 3. Thi đấu)  |
+-----------------------------------------------------------------------------------+
| MAIN WORKSPACE (~65%)                       | SIDE PANEL (~35%)                   |
| [Đội hình đã khóa]  [Tự động Tướng/Đường]   | [ Báo cáo kết quả ] (hoặc [Hàng chờ])|
| +-------------------+ +-------------------+ | +---------------------------------+ |
| | ĐỘI XANH          | | ĐỘI ĐỎ            | | | Match ID: [________________]    | |
| | P1 [Tướng▾][Đg▾]  | | P6 [Tướng▾][Đg▾]  | | | Bên thắng: (●) Xanh  ( ) Đỏ     | |
| | ...               | | ...               | | | [✓] Xác nhận thông tin đúng     | |
| +-------------------+ +-------------------+ | | * Lưu ý: Chủ phòng khai báo,    | |
| [Lưu Tướng/Đường]  [Xóa nháp]               | |   chưa xác minh từ game.        | |
|                                             | | [ ★ XÁC NHẬN KẾT QUẢ ★ ]        | |
|                                             | +---------------------------------+ |
+-----------------------------------------------------------------------------------+
```
*(Trên **390px**: Đội hình Xanh/Đỏ với dropdown Tướng/Đường nhỏ gọn → nút `Lưu Tướng/Đường` → Card `Báo cáo kết quả` ngay bên dưới với CTA vàng `Xác nhận kết quả`; Hàng chờ & Lịch sử nằm ở tab phụ).*

#### State 4: `MATCH_COMPLETE` / `BETWEEN_GAMES` / `SERIES_COMPLETE`

**Desktop (1440px) & Mobile (390px):**
```text
+-----------------------------------------------------------------------------------+
| Kết quả Ván 1: ĐỘI XANH THẮNG · Match ID: #123456 · (Chủ phòng khai báo)          |
| (Nếu COMPETITIVE: Tỷ số Series: Đội Xanh 1 — 0 Đội Đỏ · BO3)                      |
|-----------------------------------------------------------------------------------|
| NORMAL (MATCH_COMPLETE):                                                          |
|   [ ★ GIỮ ĐỘI & CHƠI TIẾP ★ ]   [ Làm mới đội hình (bốc 10 FIFO) ]   [Đóng phòng] |
| COMPETITIVE (BETWEEN_GAMES):                                                      |
|   [ ★ CHUẨN BỊ VÁN 2 ★ ]                                                          |
| COMPETITIVE (SERIES_COMPLETE):                                                    |
|   [ ★ CHUẨN BỊ SERIES MỚI ★ ]                                        [Đóng phòng] |
+-----------------------------------------------------------------------------------+
```

### 4.3 Luồng Quick Team đề xuất (`/quick-team`)

1. **Giữ nguyên tính chất công cụ tức thì (0 đăng nhập, 0 lưu DB):**
   - Nhập 10 tên + chọn phương pháp (`Ngẫu nhiên` / `Theo Tier` / `Theo Rank`) → bấm `Chia đội` → hiển thị 2 đội Xanh/Đỏ → tap-to-swap → `Sao chép kết quả`.
2. **Cầu nối "Chuyển thành Phòng Custom" (chỉ hiện khi có kết quả hợp lệ & `canOrganize === true`):**
   - Thêm nút phụ (outline): **`Tạo phòng với cấu hình này`** ngay cạnh `Sao chép kết quả`.
   - Khi bấm: điều hướng tới `/rooms/new` kèm `location.state = { fromQuickTeam: { splitTool, players } }`.
   - Tại `/rooms/new`: `RoomModesWizard` điền sẵn `splitTool`, sau khi Host tạo phòng xong (`createRoomV2`) có thể hiện banner gợi ý *"Danh sách 10 người từ Chia đội nhanh"* để Host bấm thêm nhanh từng người hoặc copy (vì RPC `create_room_v2` hiện không nhận danh sách 10 người lúc tạo).
   - Nếu là **Guest** hoặc **User thường** (`!canOrganize`): **không hiện** nút này (hoặc chỉ giải thích cần tài khoản Quản trị viên để tạo phòng), tránh dẫn vào ngõ cụt `RequireRole`.

---

## 5. Ánh xạ kỹ thuật & Ranh giới Backend

### 5.1 Ánh xạ UI đề xuất → RPC / Adapter hiện có (Room Modes v2)

| Thành phần UI đề xuất | RPC / Hàm frontend hiện có | Ghi chú tuân thủ rule |
| --- | --- | --- |
| Tạo phòng Wizard (dùng lại UI `RadioGroup` của `LegacyCreateRoom`) | `createRoomV2(actor, config, commandId)` → `create_room_v2` (`src/api/roomModes.ts:75-85`) | Giữ 4 bước theo BR-13; BO chỉ hiện khi `COMPETITIVE`. |
| Stepper & State hiện tại | `readRoomV2(roomId)` → `read_room_state_v2` (`src/api/roomModes.ts:86-92`) | Chỉ render từ `state.room.phase_v2`; **ẩn** `state.series` score khi `room_mode === 'NORMAL'` (BR-01). |
| Nút `Chuẩn bị đội hình` / `Chuẩn bị ván tiếp` | `commandRoomV2(..., { kind: 'prepare' })` → `prepare_game_v2` | |
| Chọn `Ngẫu nhiên / Tier / Rank` & `Vui vẻ / Nghiêm túc` | `commandRoomV2(..., { kind: 'configure', playStyle, splitTool })` → `configure_room_v2` | Chỉ cho phép ở `OPEN` và `PREPARING`; cảnh báo xóa bản chia hiện tại. |
| Chọn Tier (1–5) / Rank (`RANK_CATALOG`) trên thẻ người chơi | Dùng lại `RANK_CATALOG` & `DEFAULT_TIER_SCORES` từ `src/features/quick-team/model.ts` & `@customaov/team-core` | Map sang `skill_value` + `skill_score` khi gọi `save_preparation_lineup_v2`. |
| Nút `Chia đội hình` | `splitTeams5v5` (`@customaov/team-core`) + `commandRoomV2(..., { kind: 'lineup', preparationId, players })` → `save_preparation_lineup_v2` | Không toast thành công trước khi `commandRoomV2` + `refresh()` hoàn tất. |
| Tap-to-swap (2 người trong đội hoặc Selected ↔ Waiting) | `commandRoomV2(..., { kind: 'swap', preparationId, first, second })` → `swap_preparation_players_v2` | Atomic: Selected cũ tự về cuối Waiting (BR-08). |
| Tap Waiting → Slot trống (`fill`) | `commandRoomV2(..., { kind: 'fill', preparationId, memberId, slot })` → `fill_preparation_slot_v2` | Dùng khi vừa Kick/Leave tạo slot trống (BR-09). |
| Nút `Bắt đầu trận` | `commandRoomV2(..., { kind: 'start', preparationId })` → `start_game_v2` | Khóa roster/team vào `game_players` (BR-03). |
| Chọn / Tự động / Lưu Tướng & Đường | `heroesRoomV2()` + `commandRoomV2(..., { kind: 'assign', gameId, mode, players })` → `assign_game_v2` | Sửa được tới trước khi `confirm` thành công (BR-03). |
| Nút `Xác nhận kết quả` | `commandRoomV2(..., { kind: 'confirm', gameId, matchId, winner, confirm })` → `confirm_game_result_v2` | Giữ nhãn `Chủ phòng khai báo · Chưa xác minh từ trò chơi` (BR-12). |
| Nút `Giữ đội hình` / `Làm mới đội hình` | `commandRoomV2(..., { kind: 'rotate', gameId, action: 'keep' \| 'refresh' })` → `rotate_normal_match_v2` | Giữ modal xác nhận cảnh báo cho `refresh` (BR-06). |
| Tham gia / Rời / Vào lại hàng chờ | `participateRoomV2(actor, roomId, 'join' \| 'leave' \| 'queue', name)` | |
| Lịch sử & Chi tiết trận | `historyRoomV2(roomId)` + `detailGameV2(gameId)` | |

### 5.2 Giữ nguyên quy tắc Room Modes

- **START khóa roster/team:** Mọi nút Swap/Fill/Kick sửa đội hình chuẩn bị và cấu hình `splitTool` bị ẩn/khóa ngay khi chuyển sang `IN_GAME`.
- **Hero/Lane editable tới confirm:** Trong `IN_GAME`, Host vẫn chỉnh được Tướng/Đường; nếu có bản nháp chưa lưu (`assignments !== null`), hiển thị rõ cảnh báo inline ngay cạnh nút `Xác nhận kết quả` (hoặc tự nhắc lưu trước khi mở modal confirm).
- **Host-reported ≠ game-verified:** Mọi màn hình `IN_GAME`, `MATCH_COMPLETE`, `SERIES_COMPLETE` và `Lịch sử` giữ nguyên chú thích minh bạch.
- **Authoritative state:** Không bắn toast thành công nếu RPC chưa trả OK và `refresh()` chưa cập nhật state.

### 5.3 Ngoài phạm vi (cần Backend mới nếu muốn làm sau)

Các tính năng sau **không có RPC hỗ trợ** trong contract hiện tại, cần tách thành đề xuất backend riêng nếu PO muốn:
1. **Import một lần 10 người từ Quick Team vào phòng mới:** Hiện `add_room_player_v2` chỉ nhận từng `p_display_name` một; chưa có RPC `add_room_players_batch_v2`.
2. **Chat phòng thật trên Supabase:** `src/api/sources.ts:10` đánh dấu `chat: 'mock'`.
3. **Danh sách phòng công khai thật trên Dashboard:** Hiện chỉ có `discoverSeriesRooms` cho phòng series/public, chưa thay thế hoàn toàn mock list.
4. **Random tướng / Hộp bí ẩn lưu server:** Chưa có RPC ngoài `assign_game_v2` (`automatic` | `manual`).

---

## 6. Đề xuất chia Task Implement & Câu hỏi cho PO

### 6.1 Đề xuất chia 4 Task Implement

| Task | Phạm vi & Files chính | Phụ thuộc | Rủi ro & Kiểm thử |
| --- | --- | --- | --- |
| **UX-I01: Đồng bộ Wizard `/rooms/new` & Cầu nối Quick Team** | - `src/components/domain/room-modes/RoomModesWizard.tsx` (áp dụng `RadioGroup` & stepper từ `CreateRoom.tsx`)<br>- `src/pages/QuickTeam.tsx`, `src/pages/HomeUser.tsx` (sửa `QUICK_TOOLS` trỏ `/quick-team`, thêm nút chuyển sang `/rooms/new` cho `canOrganize`) | Design foundation (`ux-f01-foundation`) | Thấp. Cập nhật `RoomModesWizard.test.tsx`, `QuickTeam.test.tsx`, `CreateRoom.test.tsx`. |
| **UX-I02: Tái cấu trúc IA Lobby cho `RoomModesConsole` (v2)** | - `src/components/domain/room-modes/RoomModesConsole.tsx` (tách thành các subcomponents: StepperHeader, TeamBoard tap-to-swap, SideTabs Queue/Config/History, ResultModal)<br>- Áp dụng ẩn BO score cho `NORMAL` (BR-01)<br>- Tích hợp `RANK_CATALOG` / Tier dropdown | UX-I01 (hoặc song song), Design foundation | Trung bình-Cao (nhiều state & phase). Cần giữ nguyên mọi test id/aria-label hoặc cập nhật test tương ứng, kiểm thử Playwright 390px & 1440px. |
| **UX-I03: Dọn dẹp `SupabaseRoomView` (v1) & `MockRoomView`** | - `src/components/domain/SupabaseRoomView.tsx` & `OpenRoomQueue.tsx` (bỏ bảng `Được chọn (10)` trùng lặp, thống nhất tên `Đội Xanh / Đội Đỏ`)<br>- `src/pages/RoomDetail.tsx` (`MockRoomView`: gắn badge "Sắp có" / disable rõ ràng cho 4 tool demo, thêm tap-to-swap thay phụ thuộc drag-drop trên mobile) | UX-I02 (để dùng chung pattern TeamBoard) | Trung bình. Không làm gãy `RoomDetail.test.tsx` và `SupabaseRoomView.unit.test.tsx`. |
| **UX-I04: Nhất quán nhãn thuật ngữ & Audit responsive 390/768/1280/1440** | - `src/components/domain/RoomConfigPanel.tsx` (Việt hóa `Fun/Tryhard`, `Random/Tier/Rank`, `Private/Public`)<br>- Chạy `scripts/screenshot.mjs` và kiểm tra WCAG AA contrast, zero horizontal overflow | UX-I01, UX-I02, UX-I03 | Thấp. Kiểm tra `RoomConfigPanel.test.tsx` (có thể có assertion text tiếng Anh cũ cần cập nhật). |

### 6.2 Câu hỏi cho PO (cần Owner quyết trước khi implement)

1. **Về Mock Legacy (`AOV-1024`) và 4 công cụ demo (`Random lane`, `Random tướng`, `Hộp bí ẩn`, `Chế độ trình chiếu`):**
   - Nên **ẩn hoàn toàn** 4 nút chưa làm thật khỏi `MockRoomView`, hay giữ lại với badge **"Sắp có"** (disabled) để thể hiện roadmap?
2. **Về Dashboard `QUICK_TOOLS` (`HomeUser.tsx`):**
   - Hai ô `Chia đội công bằng` và `Random lane / tướng` trên Dashboard nên trỏ thẳng sang `/quick-team` (chia đội nhanh) hay mở danh sách phòng?
3. **Về nhập Tier/Rank trong Room Modes v2 (`RoomModesConsole`):**
   - Khi Host chọn chế độ `Theo Rank`, Host có muốn chọn từ `RANK_CATALOG` (Đồng III → Chiến Thần, tự điền điểm quy ước) giống `QuickTeam` rồi cho phép chỉnh tay điểm nếu cần, hay chỉ cần chọn Rank là đủ?
4. **Về `Normal` mode sau `MATCH_COMPLETE`:**
   - Nút mặc định (CTA vàng) nên là **"Giữ đội & Chơi tiếp"** (phổ biến khi anh em đánh tiếp cùng team/xoay nhẹ) hay **"Làm mới đội hình"** (phổ biến khi có hàng chờ đông)?
5. **Về Chat phòng:**
   - Trong lúc chờ Backend làm Chat realtime thật (`sources.ts`), ở `RoomModesConsole` (v2) có cần hiện tab `Chat (Mẫu)` hay **ẩn hẳn** để tránh người dùng thật tưởng chat hoạt động?
