# OBS v2 — Contract dùng chung cho mock, frontend và backend

Trạng thái: bản 2, 24/12/2026 (sửa theo review OBS-R1). Nguồn gốc: `CustomAOV_OBS_Implementation_Plan.md` (Owner giữ). File này thắng plan khi hai bên khác nhau. Kiểu dữ liệu: `base-frontend-web/src/broadcast/v2/contract.ts`; đổi kiểu thì sửa cả hai file, chỉ PM (Opus 5.6) sửa.

## 1. Hiện trạng v1 (giữ nguyên, không sửa)

| Bước | Chỗ | Hành vi |
|---|---|---|
| UI điều khiển | `src/broadcast/Broadcast.tsx` `Studio`, gắn ở `RoomModesConsole.tsx` và `competition/Room.tsx` | 6 cảnh, thêm 3 cảnh khi là phòng giải |
| Adapter | `src/api/broadcast.ts` `control`, `readSignal`, `project` | mock dùng localStorage, supabase dùng RPC |
| Trang OBS | `/obs#<uuid>`, tách ở `main.tsx`, `Source` | đọc lại mỗi 1,5 giây, lỗi thì ẩn |
| Backend | repo `customAOV`, `20261222_23_room_broadcast.sql`: `room_broadcasts`, `control_broadcast`, `read_broadcast` | một link cho mỗi phòng, có revision, `off/revoke/rotate` |

v1 thiếu: kênh cho cả giải, cảnh Cấm chọn, thời hạn cảnh, chống lệnh trùng, nháp đội hình, xác nhận đầu ra, log. v2 là bảng và RPC mới nằm cạnh v1. `/obs#...` và ý nghĩa 9 cảnh cũ không đổi.

## 2. Quyết định

- **D1 Kênh.** Phòng độc lập có một kênh, giải có một kênh. Phòng thuộc giải không có kênh riêng, phải dùng kênh giải.
- **D2 Quyền.** Kênh phòng: `require_room_organizer(room)` và `host_user_id = auth.uid()`. Kênh giải: `competition_tournaments.btc_id = auth.uid()`. Operator được ủy quyền chưa làm ở bản này. Mọi RPC quản trị kiểm lại chủ hiện tại trước khi làm bất cứ gì, kể cả trước khi trả biên nhận lệnh cũ. `p_room`, `context.roomId`, `gameRef` và từng người trong nháp đều phải thuộc đúng kênh: phòng độc lập của kênh, hoặc phòng có cùng giải, node, cặp đội và phiên bản sơ đồ.
- **D3 Link.** Như v1: uuid ngẫu nhiên, lưu ở bảng không ai đọc trực tiếp được, chủ kênh xem lại và sao chép lúc nào cũng được. URL là `/overlay#<grant>`. Chỉ đọc; không để vào query, log hay nhật ký lệnh.
- **D4 Truyền dữ liệu.** Đầu ra đọc lại có phiên bản mỗi 700 ms qua RPC ẩn danh, `fetch` riêng, không dùng phiên đăng nhập. Realtime là bước sau, chỉ làm nếu đo thấy chậm; vì vậy FE tách lớp `Transport`.
- **D5 Xanh/đỏ.** `side a` = xanh, `side b` = đỏ như code hiện có. `swapSides` chỉ đổi cách bày: tên, tỷ số, logo và người chơi đi cùng đội, không đổi dữ liệu gốc.
- **D6 Chỉ đọc nghiệp vụ.** Broadcast không ghi tỷ số, kết quả, roster hay `series_games.assignments`. Từ bản Quick Pick, bảng điều khiển OBS chỉ đọc đội hình từ `series_games.assignments` (nháp version 0 do backend tự điền khi chưa có bản nháp); giao diện không còn gọi `saveDraft`, RPC `save_broadcast_draft_v2` giữ nguyên tương thích.
- **D7 Bật/tắt.** `VITE_BROADCAST_V2=1` mới hiện bảng điều khiển v2. Tắt cờ thì `Studio` v1 như cũ. `/overlay` luôn chạy để không đứt nguồn đang phát.
- **D8 Ảnh tướng.** Payload chỉ chứa tên tướng theo danh mục. FE tự tìm ảnh trong repo, thiếu ảnh thì dùng thẻ tên. Không nhận URL ảnh từ dữ liệu người dùng.

## 3. Cảnh

`HIDDEN`, `WAITING` (phủ kín), `DRAFT_FRAME` (khung trong suốt), `LINEUP` (phủ kín, có hạn), `IN_GAME` (đoạn mở rồi thanh tỷ số), `RESULT_FRAME` (khung trong suốt). Đi từ cảnh nào sang cảnh nào cũng được.

- **WAITING**: chưa chia đội thì `mode: 'neutral'`, không tự chia theo thứ tự vào phòng. Đã chia thì `mode: 'teams'`, dự bị chỉ là con số `reserveCount`. 0 người vẫn phát được.
- **DRAFT_FRAME**: tên, logo, tỷ số, ván, vòng. Không vẽ đồng hồ, không suy ra tướng. `wins` là `null` thì ẩn cụm tỷ số, không hiện 0–0.
  - `cutout-16x9` (Owner yêu cầu 24/12, tên trên giao diện: **Khung thi đấu**, mặc định của cảnh này): nguồn game rộng đúng 1920, giữ tỷ lệ, đặt giữa khung (đo theo màn 19.5:9 của máy xem trận), lớp phủ che kín và chỉ khoét lỗ ở 4 lượt cấm mỗi đội (chế độ đấu giải; đấu rank có 5), năm dòng người chơi mỗi bên và đồng hồ. Tên, tướng, phép bổ trợ và giờ nhìn thấy trong lỗ là hình của game, không phải dữ liệu của ta. Mẫu này chỉ hợp lệ với DRAFT_FRAME; gửi kèm RESULT_FRAME thì `INVALID_REQUEST`. Các cảnh không có khung bỏ qua `layoutProfile`.
- **LINEUP**: đủ 10 ô người, đường, tướng. Nhãn là "Đội hình xuất trận", không gọi là lịch sử cấm chọn.
- **IN_GAME** (Owner yêu cầu 24/12, tên trên giao diện: **Trong trận**): payload chỉ có phần chung (tên, tỷ số, ván, vòng), không có hạn. Đoạn mở 5 giây phủ kín: hai tướng, rồi tên hai đội. Sau đó chỉ còn dải trên và dưới cao 97px, là phần thừa của nguồn game 19.5:9 rộng 1920 đặt giữa khung. Tải lại OBS sau đoạn mở thì vào thẳng thanh tỷ số.
- **RESULT_FRAME**: chưa có kết quả thì `result: 'pending'`, chỉ hiện "Kết quả ván N". Có rồi thì `game_won` hoặc `series_won`. Thắng ván 1 của BO3 không phải thắng loạt.
  - Dùng `editing.result`, không dùng ván đang soạn: đang đấu thì là ván đang chạy (`pending`); giữa hai ván hoặc xong loạt thì là ván đã chốt gần nhất trong loạt.
  - Từng ván (`NORMAL`): ẩn BO, `wins = null`, kết quả là `game_won`. BO1 chốt xong là `series_won`.
  - Không suy ra thắng loạt từ `complete`, vì dừng loạt cũng `complete`. Xử thua trong giải: dùng `winner_id` và điểm chính thức, `gameNumber = null`, không dựng ván giả.

### Nhịp LINEUP (tính từ `startsAt`)

| `durationSeconds` | Mở | Cặp đấu | Toàn đội | Hết |
|---|---|---|---|---|
| 5 | 0–0,3 | cả hai đội hiện tới 1,5 | từ 1,5 | 5 |
| 10 | 0–0,5 | lần lượt 5 cặp tới 5,5 | từ 5,5 | 10 |
| 20 | 0–1 | tổng quan tới 4, rồi 5 cặp × 2,5 | từ 16,5 | 20 |
| 30 | 0–1 | tổng quan tới 6, rồi 5 cặp × 4 | từ 26 | 30 |
| `null` | như 10 | như 10 | giữ | không tự hết |

`introSkipped: true` thì vào thẳng toàn đội và giữ hạn cũ.

## 4. Lệnh

Mọi lệnh có `commandId` (uuid) và `expectedRevision`. Máy chủ gán `revision` tăng dần theo kênh. Mọi lệnh trừ HIDE so `expectedRevision` khi đã giữ khóa kênh. Khóa nghiệp vụ (nếu cần) lấy trước khóa kênh, khóa kênh trước nháp. Kênh `ended` chỉ nhận REOPEN và HIDE.

| Lệnh | Điều kiện | Tác động |
|---|---|---|
| PUBLISH | đúng `expectedRevision`, đúng `context`, `sourceVersion` khớp, dữ liệu đủ | `presentationId` mới, payload đóng băng, `expiresAt` nếu có thời lượng |
| REPLAY | `presentationId` = `replayPresentationId`: LINEUP đã phát cùng ván, kể cả vừa hết hạn, chưa bị HIDE | giữ payload, `presentationId` và hạn mới, `introSkipped=false` |
| SKIP_INTRO | đúng `presentationId`, chưa hết hạn | `introSkipped=true`, giữ `presentationId` và hạn |
| HIDE | có quyền | **bỏ qua `expectedRevision`**, luôn tăng revision kể cả khi đã ẩn |
| ISSUE_LINK | có quyền | tạo link mới, link cũ chết ngay, cảnh về HIDDEN |
| REVOKE_LINK | có quyền | link về null, cảnh về HIDDEN |
| END | có quyền | HIDDEN, link về null, `status='ended'` |
| REOPEN | kênh đã đóng | `status='active'`, chưa có link |

- Gửi lại cùng `commandId` cùng nội dung: không chạy lại, không tăng revision, trả `ControlState` **hiện tại** (không trả bản lưu cũ, tránh lộ link đã thu hồi). Biên nhận và thay đổi ghi trong cùng giao dịch. Cùng `commandId` khác nội dung hoặc khác kênh/người: `COMMAND_REUSED`.
- Chuyển trận hay ván: context và payload đổi trong cùng một lần ghi. Không bao giờ có tên đội trận B cạnh tỷ số trận A.
- `sourceVersion` là hash của đúng bản dữ liệu chuẩn hóa dùng dựng payload, đọc nhất quán trong một lần: context, cảnh, các tùy chọn (`swapSides`, mẫu khung, thời lượng, đếm ngược), thể thức, bên, tên, điểm, kết quả, và với LINEUP là nháp kèm `version` (hoặc đường, tướng của phòng khi version 0). Preview trả hash này, PUBLISH gửi lại, lệch thì bị từ chối. Máy chủ luôn tự dựng payload, không nhận payload từ trình duyệt, và ghi đúng bản vừa kiểm. `stale` là null khi không có gì đang lên sóng hoặc LINEUP đã hết hạn; còn lại xét lần lượt: `RESULT` chỉ với RESULT_FRAME, khi trạng thái hoặc đội thắng của đúng `gameRef` đã phát thay đổi (chỉ sửa Match ID thì không báo); `SCORE` khi tên đội, điểm hoặc `bestOf` đổi, hoặc cảnh khác RESULT_FRAME mà `gameRef` hiện tại đã sang ván khác (START đổi `<room>:r<n>:1` thành `<series>:1` không tính); `ROSTER` chỉ với WAITING và LINEUP, khi thành viên đổi, WAITING so cả danh sách chờ.
- `gameRef` = `<series_id>:<game_no>`, ổn định qua START. Chưa có ván nào đang chạy thì `game_no` là `planned_game_no`, không có thì `max(game_no)+1` tính cả ván hủy; loạt đã xong thì là ván cuối. `gameNumber` trên sóng chỉ đếm ván không hủy, nên có thể khác `game_no`. Hủy ván hoặc dừng loạt thì nháp và quyền phát lại của ván đó hết hiệu lực. Phòng chưa có series: `<room_id>:r<round_no>:1`, khi series được tạo thì chuyển nháp sang `gameRef` mới trong một giao dịch, giữ `version`. Phòng giải trước START chỉ có `account_id`, nên `memberId` của phòng giải là `account_id` cả trước lẫn sau START. Người bị thay thì `ROSTER_CHANGED`, không gán tướng cho người mới.
- Hạn cảnh: khi đọc, `expires_at <= now()` thì trả `status:'ok'`, `presentation: null`, cùng revision. Chỉ LINEUP có hạn. `published.context` và `replayPresentationId` vẫn giữ.

### Mã lỗi (message của exception; chi tiết là JSON trong `detail`)

`FORBIDDEN` (42501), `NOT_FOUND`, `CHANNEL_ENDED`, `REVISION_CONFLICT` `{revision}`, `CONTEXT_CHANGED`, `ROSTER_CHANGED` `{memberIds}`, `SOURCE_CHANGED`, `INCOMPLETE_LINEUP` `{slots:[{memberId,missing:['lane'|'hero']}]}`, `INVALID_LINEUP`, `NOTHING_TO_REPLAY`, `COMMAND_REUSED`, `INVALID_REQUEST`, `ROOM_IN_TOURNAMENT` `{tournamentId}`, `RATE_LIMITED`. HIDE không bao giờ bị `RATE_LIMITED`.

## 5. RPC (repo `customAOV`, migration `20261224_27_broadcast_v2.sql`)

| Hàm | Vai trò gọi | Trả về |
|---|---|---|
| `open_broadcast_v2(p_room uuid, p_tournament uuid)` | authenticated | `ControlState`; đúng một tham số khác null; tạo kênh nếu chưa có |
| `read_broadcast_control_v2(p_channel uuid, p_room uuid)` | authenticated | `ControlState`; `p_room` chọn trận trong giải để soạn, không đổi sóng |
| `preview_broadcast_v2(p_channel uuid, p_request jsonb)` | authenticated | `PreviewResult`; không ghi gì |
| `save_broadcast_draft_v2(p_channel uuid, p_draft jsonb)` | authenticated | `LineupDraft`; khóa theo kênh, người soạn, `gameRef`; sai `version` thì `REVISION_CONFLICT` |
| `command_broadcast_v2(p_channel uuid, p_command jsonb)` | authenticated | `ControlState` |
| `read_broadcast_output_v2(p_grant uuid, p_known_revision bigint, p_ack jsonb)` | anon, authenticated | `OutputEnvelope` |

- Bảng: RLS bật, thu hồi hết quyền trực tiếp. Hàm `security definer`, `search_path=pg_catalog,public`.
- `read_broadcast_output_v2`: link sai, đã đổi hoặc đã thu hồi đều trả `{status:'revoked'}`; không nói thêm gì. `p_known_revision` trùng và chưa hết hạn thì trả `status:'unchanged'`, không kèm payload.
- `p_ack` = `{clientId, renderedRevision, state}`; client gửi khi trạng thái đổi và mỗi 3 giây. Hiện diện gắn với đúng link đang dùng, xóa sạch khi đổi hoặc thu hồi link; ACK của revision lùi hoặc lớn hơn hiện tại thì bỏ. Mỗi kênh giữ tối đa 8 client, xóa client quá 60 giây. ACK sai kiểu thì bỏ qua, vẫn trả nội dung.
- Nhật ký lệnh ghi người, lệnh, context, revision, kết quả, thời gian. Không ghi link, không ghi payload.
- Thu hồi EXECUTE mặc định của PUBLIC trên mọi hàm mới, kể cả hàm phụ, rồi chỉ cấp cho vai trò trong bảng.
- `slots[].key` công khai suy từ vị trí hiển thị, không suy từ id.
- Payload công khai chỉ có trường trong `contract.ts`. Không có id tài khoản, id thành viên, mã mời, ID phòng trong game, email.

## 6. Quy tắc phía đầu ra (`/overlay`)

1. Chỉ áp dụng envelope có `revision` lớn hơn bản đang giữ; cùng revision thì chỉ nhận HIDDEN. Sau mọi lần chờ (tải ảnh, đọc mạng) kiểm lại link, revision, `presentationId`, hạn và trạng thái ẩn rồi mới vẽ. Đồng hồ không lùi. Revision mới mà vẫn cùng `presentationId` (SKIP_INTRO) thì giữ cảnh đang vẽ tới khi bản mới sẵn sàng, không để trống.
2. Giờ tính theo `serverNow` cộng thời gian trôi qua của `performance.now()`. Tải lại trang ở giây 7/10 thì chỉ còn 3 giây. Timer gắn với `presentationId`, timer cũ không ẩn được cảnh mới.
3. Không liên lạc được máy chủ 6 giây: `weak`. 9 giây: ẩn. Nối lại bằng 1/2/4/8/15 giây có nhiễu.
4. Tự ẩn vì mất tín hiệu rồi nối lại: cảnh phủ kín **cùng `presentationId`** vẫn ẩn (`state:'suppressed'`) tới khi host phát mới. Chặn theo `presentationId` nên SKIP_INTRO không bật lại được. Khung trong suốt thì hiện lại từ bản giữ trong bộ nhớ khi nhận `unchanged`; không còn bản nào thì gửi `knownRevision = -1` để lấy lại cùng revision. Tải lại trang không tính là mất tín hiệu.
5. `revoked` hoặc `ended`: xóa nội dung. Hỏi lại mỗi 15 giây, tối đa 10 lần rồi dừng.
6. Schema lạ, payload sai kiểu, lỗi render: trong suốt và ACK `state:'error'`. Không có chữ báo lỗi, menu, toast, trang 404 trên trang này.
7. HTML nền trong suốt từ khung hình đầu. HIDE cắt ngay, không chờ hiệu ứng thoát.
8. Preview dùng chung component hiển thị, đồng hồ riêng, không gửi ACK.

## 7. Cờ bảng điều khiển

- Chưa có đầu ra (`outputs` rỗng): chặn Phát, vẫn cho Hiện game và xem trước.
- Trạng thái viết đúng điều đã biết: `Đã lưu`, `Đầu ra đã nhận`, `Chưa có xác nhận`. Không viết "Đang live". `Đầu ra đã nhận` chỉ khi có đầu ra còn hạn báo `rendered` đúng revision hiện tại; `hidden`, `suppressed`, `error` không tính.
- `published.stale` khác null: nhắc duyệt lại. `RESULT` đổi thì khuyên ẩn ngay.
- Luật tướng của mode chưa rõ: trùng tướng hoặc trùng đường chỉ cảnh báo; trùng người, thiếu người thì chặn.
- Công tắc `Tự đổi cảnh` (mặc định bật, lưu `localStorage` theo kênh/phòng) tự phát `WAITING`, `DRAFT_FRAME` (`cutout-16x9`) và `RESULT_FRAME` khi bước phòng hoặc ván đổi trong phiên đang mở. Không phát lúc tải trang, không tự phát `LINEUP`, và chỉ hoạt động khi đã có link và đầu ra kết nối.
  - **Chỉ thiết bị vừa thao tác mới tự phát.** Phòng ghi `Date.now()` vào `hostActionRef` của `BroadcastControlProvider` ngay trước khi gửi lệnh có thể đổi bước hoặc đổi ván (bắt đầu, kết quả, ván mới, đóng) và khi mở hay hủy khung kết quả. Bước đổi mà dấu này cũ quá 15 giây, hoặc không truyền ref, thì không phát.
  - Cảnh đang trên sóng đã đúng cảnh, đúng `context` và (với kết quả) đúng trạng thái, đội thắng thì không phát lại. `DRAFT_FRAME` tự phát không cắt ngang `LINEUP` còn đang chiếu của cùng ván.
  - **OBS nối lần đầu:** đang ở bước `waiting`, kênh chưa từng phát (`published` là `null`) và trang thấy số đầu ra tăng từ 0 lên ít nhất 1 thì phát `WAITING` một lần. Trường hợp này không cần dấu thao tác. Tải trang khi đầu ra đã nối thì không phát.
  - Hủy nhập kết quả chỉ gửi `HIDE` khi `RESULT_FRAME` đang trên sóng do tự đổi cảnh của trang này phát. Chủ phòng bấm `Hiện game` thì cảnh tự động đang chờ phát bị bỏ.
  - Thanh khai báo có nút `Hiện game` cạnh `Phát đội hình` khi phòng này đang phát cảnh khác `LINEUP`, để gỡ khung thi đấu khỏi màn hình game mà không cần mở bảng OBS.
  - Kênh giải dùng chung cho nhiều trận: chỉ trận của trang đang mở được tự đổi cảnh, và chỉ khi kênh chưa phát gì hoặc lần phát gần nhất là của chính trận đó. Muốn chuyển sóng sang trận khác thì phát tay từ bảng OBS một lần.
- `Đổi bên` và kiểu khung kết quả lưu `localStorage` theo kênh, cạnh công tắc trên. Gặp cảnh mới trên sóng thì trang lấy bên theo cảnh đó, suy từ tên hai đội; hai đội trùng tên hoặc tên vừa đổi thì giữ giá trị đã lưu.
- Kênh giải: `open`, mọi lệnh trừ PUBLISH, và biên nhận gửi lại đều trả `editing: null`. Trang giữ trận đang soạn rồi đọc lại ngay. Trạng thái điều khiển vẫn giữ `presentation` của `LINEUP` đã hết hạn, nên phía đọc phải tự so `expiresAt` với `serverNow`.

## 8. Phạm vi chưa làm

obs-websocket, OCR, đọc game, lịch sử cấm chọn, trình sửa theme, nhiều kênh trong một giải, operator, realtime, tự cập nhật danh sách chờ.
