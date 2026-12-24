# TASKS — Khai báo đội hình nhanh (Quick Pick)

Cập nhật: 24/12/2026 · Owner duyệt 24/12/2026 · Nhánh `feat/quick-pick`, tách từ `origin/dev` @3650961

## Trạng thái (xem ở đây trước)

Issue cha trên Linear: HUY-88. Mỗi task đi đủ bốn bước: ghi task → làm → review → cập nhật bảng này và Linear. Chỉ ghi `Xong` khi review đạt và đã commit.

| Task | Linear | Trạng thái | Người làm | Review | Commit |
|---|---|---|---|---|---|
| QP1 Ảnh 130 tướng | HUY-86 | Owner làm ở agent khác | — | — | — |
| QP2 Màn khai báo | HUY-89 | Xong | Neon | Claude + Opus 5.6, đã sửa lỗi review | 2c43645, 4ed7953 |
| QP3 Gắn vào phòng | HUY-92 | Xong | Opus 5.6 | Claude, E2E 6/6 | 5de7bc7, 9fa8b1a |
| QP4 OBS đọc từ phòng, nút Phát, tự đổi cảnh | HUY-90 | Xong | Neon, sửa: Opus 5.6 | Opus 5.6, Claude, E2E 8/8 | b601519, b306d23, 9fa8b1a |
| QP5 Gắn vào phòng giải | HUY-93 | Xong | Opus 5.6 | Claude, E2E 7/7 | 9263739 |
| QP6 Ghép, E2E, nghiệm thu | HUY-94 | **Đang review**, Tuấn Vũ đã xem Mock, chờ Huy Hoàng thử OBS Studio. PR #44 | Opus 5.6, Claude | Phần tự động đạt | f71f4fe, 7191aaf |
| QP7 Bảng `hero_id` | HUY-91 | Xong 59/130, còn 71 tướng chờ API thật | Claude | Test đạt | 9b045b5 |
| QP8 Case 1 | HUY-74 | Chưa làm, chờ API thật | Hòa Bĩnh | — | — |
| QP9 Bảng chỉ số trên live | HUY-95 | Để sau QP8 | — | — | — |

Giới hạn đã biết:

- Khai báo lưu sau lần bấm cuối 0,4 giây. Tải lại trang ngay trong khoảng đó có thể mất lần sửa cuối.
- Lần đầu chuyển sang một cảnh khác, live có thể trống khoảng nửa giây trong lúc tải ảnh (HUY-96, có từ OBS v2).
- Mới kiểm bằng Mock và Edge. Chưa thử với Supabase thật, OBS Studio, điện thoại thật.

## 1. Mục tiêu

Chủ phòng khai tướng và đường cho 10 người ngay trong bước Đang đấu, bằng khoảng 10 lần bấm. Khai xong thì có hai thứ mà phòng không khai không có:

1. **Phát đội hình:** cảnh giới thiệu 10 tướng trên livestream trong lúc chờ vào trận.
2. **Thống kê đúng người:** tìm đúng trận trong lịch sử game và gán chỉ số cho từng người bằng đội + tướng, kể cả người chưa liên kết UID (Case 1).

Không khai thì mọi thứ vẫn chạy như hiện nay: nhập kết quả được, thống kê dò theo UID (Case 2).

## 2. Luồng chuẩn (Owner mô tả 24/12, dùng để nghiệm thu)

| Bước | Trong game | Trên web | Trên live |
|---|---|---|---|
| 1. Mở phòng | Tạo phòng custom | Gom người, chia đội | Cảnh Phòng chờ |
| 2. Cấm chọn | Cấm chọn | Bấm `Bắt đầu trận`, khai ở Quick Pick | Game + Khung thi đấu |
| 3. Chờ vào trận | 10 người tải trận | Bấm `Phát đội hình` | Cảnh Đội hình, tự ẩn sau 30 giây |
| 4. Trong trận | Đánh | Giữ trạng thái Đang đấu, vẫn sửa được khai báo | Game |
| 5. Hết trận | Màn kết quả | `Nhập kết quả` → chọn đội thắng → giữ đội hoặc xoay hàng chờ | Game + khung Kết quả |

Đoạn tương ứng trong `video.mp4` là giây 12–42. Bảng K/D/A, vàng, MVP ở giây 42–48 cần dữ liệu lịch sử đấu nên để ở QP9.

## 3. Hiện trạng

- Phòng: `AssignSheet` là hộp thoại nút chữ, mở từng người, lưu vào `series_games.assignments`.
- Phòng giải: `competition/Room.tsx` dùng 20 ô `<select>`, lưu cùng chỗ.
- OBS v2 đã có bộ soạn đội hình riêng (`LineupEditor`) nhưng lưu vào `broadcast_v2_drafts`. **Hai nơi không đồng bộ:** khai ở OBS thì lịch sử đấu không có dữ liệu, và khi OBS đã có nháp thì nó không đọc khai báo của phòng nữa.
- Cảnh Đội hình (`LineupScene`, các mức 5/10/20/30 giây) đã có và cùng nhịp với video. Không dựng lại.
- Backend không cho xác nhận kết quả khi khai dở (chỉ nhận 0 hoặc đủ 10 người).
- Ảnh: 84/130 tướng chưa có ảnh trong repo.
- Case 1 chưa làm được vì thiếu bảng nối tên tướng với `hero_id` của game (`MATCH_HISTORY_DESIGN.md` §9.3, nhánh `feat/match-history-v2`).

## 4. Quyết định (mặc định, Owner sửa được)

- **D1 Một nguồn.** Khai báo chỉ lưu ở `series_games.assignments`. Bảng OBS bỏ bộ soạn riêng, chỉ đọc. Không tạo nháp thì backend tự lấy khai báo của phòng (nháp version 0), nên không cần migration.
- **D2 Ít bấm nhất.** Chọn tướng xong tự nhảy sang người còn thiếu. Chưa có đường thì điền theo vai trò tướng, đường đó có người rồi thì lấy đường còn trống. Ván sau trong cùng loạt giữ đường của ván trước. Chọn đường đồng đội đang giữ thì hai người đổi cho nhau.
- **D3 Khai dở không chặn kết quả.** Hộp Nhập kết quả có hai lối: `Khai tiếp` hoặc `Bỏ khai báo và lưu kết quả`.
- **D4 Không khai không bị phạt.** Không popup ép buộc. Chỉ có một dòng nêu lợi ích và nút `Phát đội hình` mờ kèm `Còn 3 người`.
- **D5 Tướng trùng.** Cùng đội: không chọn được, ghi tên người đang giữ. Khác đội: cho chọn.
- **D6 Giao diện.** Bố cục theo `CustomAOV-QuickPick.html` (Owner giữ, 12 MB, không đưa vào repo công khai). Màu, font, cỡ chữ theo token của app. Cảnh OBS giữ giao diện đã duyệt, không đổi theo màu của video.
- **D7 `Xếp tự động`** hiện điền tướng ngẫu nhiên, dễ thành dữ liệu sai. Đổi tên thành `Tướng ngẫu nhiên`, đưa vào hàng nút phụ, hỏi lại nếu đã có khai báo.

- **D8 Tự đổi cảnh.** Công tắc `Tự đổi cảnh`, mặc định bật, nhớ theo từng phòng. Cảnh đổi theo việc chủ phòng vừa làm: vào bước gom người hoặc chia đội → Phòng chờ; `Bắt đầu trận` → Khung thi đấu; mở `Nhập kết quả` → khung Kết quả, xác nhận xong thì phát lại khung đó kèm đội thắng. Đội hình chỉ phát khi bấm nút. Chỉ đổi khi bước vừa chuyển, không phát lại lúc tải trang; chưa có đầu ra thì không làm gì. Phát lỗi không được chặn thao tác của phòng.

## 5. Task

Đợt 1: QP2, QP4, QP7 (không chung file). Đợt 2: QP3, QP5. Đợt 3: QP6. Worker làm chung worktree `quick-pick`, chỉ sửa file của task mình, không commit; Claude review diff rồi commit theo từng task.

Đường dẫn tính từ `base-frontend-web/`. Kiểm tra FE là bốn lệnh trong `CLAUDE.md`; worker chỉ chạy test của file mình, QP6 chạy bộ đầy đủ.

- [ ] **QP1 — Ảnh 130 tướng** (phần tướng của G2)
  - File: `public/game-data/heroes/*.webp`, `scripts/game-data/images.mjs`, `src/broadcast/v2/lineup/heroArt.ts`.
  - Làm: ảnh chân dung cho 130 tướng theo đường dẫn có sẵn trong `src/game-data/heroes.json`. Ảnh lớn cho cảnh OBS bổ sung dần; `heroArt.ts` lấy chân dung mới khi chưa có ảnh lớn.
  - Xong khi: không tướng nào hiện chữ viết tắt trong lưới chọn; có test báo lỗi khi thiếu file.
- [x] **QP2 — Component khai báo**
  - File mới: `src/components/domain/quick-pick/` (`QuickPick.tsx`, `quickPickLogic.ts`, `useLineupAutosave.ts`, test). Không sửa file khác.
  - Dùng lại: `lineupDraft.ts`, `heroSearch.ts`, `heroArt.ts` trong `src/broadcast/v2/lineup/`, `lanes.ts` trong `src/broadcast/v2/control/lineup/`. Không viết lại phần tìm tướng, hoàn tác, đổi đường.
  - Props: người chơi, danh sách tướng, khai báo hiện tại, đường ván trước, trạng thái lưu, `onChange(rows)`, chỗ đặt nút hành động. Component không gọi API.
  - Làm: hai cột đội và khung chọn ở giữa; gợi ý theo đường, `Tất cả`, tìm không dấu, phím `/` và Enter, tự chuyển, bỏ chọn, hoàn tác, đếm `7/10`; các quy tắc D2, D5. Khổ 390: hai cột thẻ gọn ở trên, khung chọn ở dưới, không phải cuộn qua lại giữa hai phần.
  - Xong khi: từ trống tới 10/10 chỉ cần 10 lần chọn tướng nếu đường gợi ý đúng; dùng được bằng bàn phím; có test cho điền đường, đổi đường, tự chuyển, trùng tướng, hoàn tác.
- [x] **QP3 — Gắn vào phòng**
  - File: `src/components/domain/room-modes/RoomModesConsole.tsx`, `RoomFlowParts.tsx`, `roomFlow.ts` và test.
  - Làm: thay bảng đội trong `ingameCard` của chủ phòng, bỏ `AssignSheet`; người chơi và khách xem cùng bố cục nhưng không sửa được. Tự lưu bằng lệnh `assign`, gộp các lần bấm liền nhau, lưu lần lượt, không khóa màn khi đang lưu; lệch phiên bản thì tải lại rồi gửi lại một lần, vẫn lỗi thì giữ bản đang soạn và báo. D3 trong `ResultForm`, D7. Nối `BroadcastControlProvider`, nút phát của QP4 và bước của phòng cho D8. Tên đường thống nhất: Caesar, Rừng, Giữa, Rồng, Trợ thủ.
  - Xong khi: bấm nhanh 10 tướng rồi tải lại trang vẫn đủ 10; không khai vẫn lưu được kết quả; khai dở có hai lối ra.
- [x] **QP4 — OBS đọc từ phòng, nút Phát, tự đổi cảnh**
  - File: `src/broadcast/v2/control/`, `src/broadcast/v2/api/mockBroadcast.ts`, `src/broadcast/v2/useControl.ts`, `docs/product/OBS_V2_CONTRACT.md`. Giữ `control/lineup/lanes.ts`. Không sửa `RoomModesConsole.tsx`, `competition/Room.tsx`.
  - Làm: bỏ `LineupEditor` khỏi `ControlPanel`, thay bằng tóm tắt chỉ đọc và nút đưa về màn khai báo. Dùng chung một kết nối cho bảng OBS và nút trong phòng:
    - `BroadcastControlProvider` (`target`, `mockSource`, `step`) bọc trang phòng; `ControlPanel` dùng kết nối của provider, không có provider thì tự tạo như cũ.
    - `step`: `waiting | playing | entering-result | result-saved`, là đầu vào của D8.
    - `LineupAirButton`: `Phát đội hình` (30 giây, đếm ngược), `Phát lại`, `Hiện game`; mờ và ghi lý do khi còn thiếu người hoặc chưa có link OBS.
    - `LineupPreviewButton`: `Xem đội hình`, chạy `LineupScene` toàn màn hình ngay trên web cho người không dùng OBS. Dùng được cả khi `VITE_BROADCAST_V2` tắt.
  - Chú ý: khai báo đổi sau khi đã phát thì hiện `Phát lại`, không tự đổi cảnh đang lên sóng.
  - Xong khi: giao diện không còn chỗ nào gọi `saveDraft`; có test cho thiếu người, đổi sau khi phát, từng lần chuyển bước của D8, tải lại trang không phát lại, tắt công tắc.
  - Kênh giải dùng chung cho nhiều trận: trận khác đang giữ sóng thì không tự đổi cảnh, nút phát mờ và ghi lý do. Muốn chuyển sóng thì phát tay một lần từ bảng OBS.
  - Tự đổi cảnh chỉ chạy theo thao tác vừa làm trên chính máy đó; máy khác mở cùng phòng không phát lại.
  - Trước khi phát hành: `broadcast_v2_drafts` trên máy chủ phải còn trống (24/12: 0 dòng). Có bản nháp cũ thì OBS hiện nháp thay vì khai báo của phòng, khi đó hỏi Owner cách xử lý.
- [x] **QP5 — Gắn vào phòng giải**
  - File: `src/competition/Room.tsx` và test.
  - Làm: thay 20 ô `<select>` bằng `QuickPick`, nối provider và nút phát của QP4, giữ lệnh `assign` hiện có và quyền của ban tổ chức.
  - Xong khi: khai, lưu, tải lại, xác nhận kết quả chạy đúng; người không có quyền chỉ xem.
- [~] **QP6 — Ghép và nghiệm thu**
  - File: `scripts/e2e-quick-pick.mjs` mới, `scripts/e2e-obs-v2.mjs`.
  - Xong khi: E2E mock đạt ba luồng: khai đủ theo đúng 5 bước ở mục 2 với `Tự đổi cảnh` bật, `/overlay` hiện đúng cảnh từng bước; không khai → kết quả; khai dở → bỏ khai báo → kết quả. Kiểm tra FE đạt, không tràn ngang ở 390/768/1280/1440. Owner và Huy Hoàng bấm thử một ván thật kèm OBS Studio.
- [~] **QP7 — Bảng `hero_id`**
  - File: `game-data/hero-ids.json` và test.
  - Làm: nối `hero_id` của game với `catalogName`. Dữ liệu mẫu của Hòa Bĩnh có sẵn 59 tướng: 58 khớp danh mục, còn Evita chờ G7. 71 tướng còn lại lấy từ lịch sử trận thật (mỗi trận trả cả `hero_id` và `hero_name`), nên phải chờ API thật hoặc thêm dữ liệu mẫu từ Hòa Bĩnh. Không đoán số.
  - Xong khi: test bảo đảm không trùng số, không trùng tên, tên khớp danh mục; có danh sách tướng còn thiếu.
- [ ] **QP8 — Case 1** (repo `customAOV` và Edge Function `match-history`)
  - Theo `MATCH_HISTORY_DESIGN.md` §9.3: khớp 10/10 `hero_id` theo từng đội, đội thắng khớp, trong ±10 phút. Tài khoản ảo không cộng chỉ số. Thiếu `hero_id` của bất kỳ tướng nào thì chuyển sang Case 2.
  - Chặn: `supabase/functions/_shared/provider.ts` trên nhánh `feat/match-history-v2` vẫn trả dữ liệu mẫu, chưa gọi API lịch sử trận thật. Phải nối API thật trước khi nghiệm thu.
  - Cần làm rõ: tìm trận vẫn phải gọi API bằng UID, nên phòng không có ai liên kết UID thì Case 1 cũng không có dữ liệu để khớp. Tối thiểu cần một UID.
  - Cần kiểm: `started_at` là lúc bấm Bắt đầu trận trên web, trước cả cấm chọn. Đo với ván thật xem ±10 phút có đủ không.
  - Xong khi: có test khớp đủ, khớp 9/10, đảo màu, trùng hai trận, thiếu `hero_id`. Apply Supabase phải được Owner duyệt riêng.
- [ ] **QP9 — Bảng chỉ số trên livestream:** K/D/A, vàng, MVP như giây 42–48 của video. Viết đặc tả sau khi QP8 có dữ liệu thật.

G3 và phần "đang đấu" của G4 trong `TASKS.md` được thay bằng QP2, QP3.

## 6. Ngoài phạm vi

Tự đọc tướng từ màn hình game (OCR), khai lượt cấm, người chơi tự khai tướng của mình, tự nhận biết game đã bắt đầu hay kết thúc.
