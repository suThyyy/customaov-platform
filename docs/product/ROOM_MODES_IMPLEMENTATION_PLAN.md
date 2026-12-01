# HUY-30 — Business rules, technical plan và product preview

> Current status2026-12-01: PO accepted Room Modes v2 after real-Supabase localhost UAT and manual database rollout01–07→09→08. Planning restrictions/checkpoints below are historical; no migration replay. Current release status: ROOM_MODES_RELEASE_FINALIZATION.md. HUY-38 Preview evidence remains separately In Review; feature development accepted Done.

Phiên bản: 30/11/2026, revision 2 theo `todo.md` mới.

**NGHIỆP VỤ VÀ TECHNICAL BASELINE ĐÃ ĐƯỢC PO DUYỆT; HUY-31–38 LOCAL DEVELOPMENT ĐÃ ĐƯỢC PHÉP LIÊN TỤC. KHÔNG DOCKER/WSL, PRODUCTION WRITES, COMMIT/PUSH/MERGE HAY DEPLOY.** Xem mục 16 và [review package hiện hành](ROOM_MODES_LOCAL_REVIEW.md). Các checkpoint foundation/planning bên dưới là lịch sử, không phải giới hạn approval hiện tại.

Tài liệu này thay thế các đề xuất nghiệp vụ trong mục 4–8 của [discovery](ROOM_MODES_DISCOVERY.md). Kết luận discovery về source hiện tại vẫn được giữ làm baseline, không phải target mới. PO đã cấp quyền HUY-31 local sau bản planning; xem [handoff local](HUY31_LOCAL_IMPLEMENTATION.md) để phân biệt phần đã code với kế hoạch còn lại. Không có quyền Production SQL, deploy, commit/push hoặc merge.

**PO clarification sau approval:** START khóa roster/team. Tướng và Lane được chọn/sửa sau START, chỉ khóa sau Match ID + bên thắng được Backend xác nhận thành công. Quy tắc này thay thế đề xuất cũ khóa assignment tại START; giữ ownership và code HUY-23, phối hợp phần tích hợp trước bật v2.

## 1. Các luật nghiệp vụ đã duyệt

BR IDs dưới đây ổn định, dùng để nối Linear, implementation và tests.

| ID | Luật đã duyệt | Issue chính |
| --- | --- | --- |
| BR-01 | Room mới mặc định **NORMAL — Phòng thường**; cùng Room ID/invite chạy các trận độc lập liên tiếp tới khi Host đóng; không hiện tổng BO score | HUY-31/34/37 |
| BR-02 | COMPETITIVE — Thi đấu hỗ trợ BO1/3/5/7; Series quản lý số Game, điểm Team A/B và winner; BO1 kết thúc sau một result được xác nhận | HUY-31/33 |
| BR-03 | Mỗi Game/Match là nguồn authoritative riêng cho roster, team, Hero/Lane, Match ID và result. START chụp và khóa roster/team; Hero/Lane sửa được sau START tới khi xác nhận kết quả thành công. Game cũ không đổi theo prep/Game sau | HUY-31/35 |
| BR-04 | Sau confirmed result của NORMAL, Host chọn **Giữ** hoặc **Làm mới**; không tự START trận sau | HUY-34 |
| BR-05 | Giữ các người chơi còn hợp lệ của trận vừa xong; mở lại thao tác chuẩn bị theo quyền. Có Waiting thì cảnh báo, **vẫn cho Giữ**, không ép FIFO thay đội | HUY-32/34 |
| BR-06 | Làm mới loại toàn bộ roster 10 người của trận đã xong khỏi active playing membership, giữ lịch sử; chọn tối đa 10 Waiting hợp lệ đầu FIFO; dưới 10 vẫn tạo prep thiếu người; không auto-requeue người bị loại | HUY-32/34 |
| BR-07 | Competitive giữa confirmed Game N và START Game N+1 cho chỉnh prep: Swap Selected/Selected kể cả khác team, Swap Selected/Waiting, Kick, chọn người bù và chia đội hợp lệ | HUY-32/33 |
| BR-08 | Swap Selected/Waiting atomic: cả hai giữ membership; Waiting vào đúng team/slot; Selected cũ về **cuối Waiting**; người khác giữ thứ tự; không ngầm Kick | HUY-32 |
| BR-09 | Kick loại membership theo semantics hiện có, **không tự chọn người bù hoặc Swap**. Host chọn người bù riêng. Giữ self-Leave và permissions hiện có | HUY-32 |
| BR-10 | IN_GAME cấm đổi roster/slot/team của active Game; Kick/Leave vẫn đổi membership theo quyền nhưng không sửa snapshot Game đang chạy | HUY-32/36 |
| BR-11 | END mở form Match ID/winner/confirm; chỉ sau Backend transaction thành công mới confirmed; lỗi cho retry an toàn; đã confirmed thì Match ID/winner/result bất biến | HUY-35/36 |
| BR-12 | Không xóa audit/correction history cũ. Chặn double report/retry làm tăng điểm hai lần. Giữ HOST_REPORTED / UNVERIFIED, không giả game API verification | HUY-31/35/36 |
| BR-13 | Wizard 4 bước: thông tin + mode + conditional BO + access; Vui vẻ/Tryhard; Random/Tier/Rank; review/create. BO chỉ hiện với Competitive | HUY-37 |
| BR-14 | Quyền organizer phải có platform role và Room ownership; queue membership không cấp quyền quản lý. Giữ invite/access semantics và giới hạn active Queue 50, không duplicate Selected | HUY-32/36 |
| BR-15 | BO3/5/7 đã tồn tại và historical Series/results phải hợp lệ; backfill không viết lại sự kiện lịch sử hoặc score | HUY-31/33/35 |
| BR-16 | Không đổi Quick Team; phối hợp HUY-23 qua contract, không sửa implementation của developer khác trong task planning | HUY-30/37 |

Các câu hỏi kỹ thuật ở mục 14 không mở lại các luật đã duyệt này.

## 2. Baseline và current → target

Frontend local `7c8c584c5e00d0deb1e3dd6822a1b9a6b9433d8a`; Backend source repo kế bên `customAOV` tại `5f328d5cd180bc8c317e81c8c26e7f633e8537db`. Đây là source, **không khẳng định live schema/deployed commit tương ứng**.

| Hiện tại / source | Target | Tác động bắt buộc |
| --- | --- | --- |
| `series_players` một roster toàn Series; `start_series_game` chỉ snapshot khi Game 1 | Snapshot riêng từng Game, prep giữa Games | Bảng game_players + START v2; không sửa series_players để giả roster Game mới |
| `rooms.current_round_state=active` suốt BO chưa clinch | Phân biệt IN_GAME, BETWEEN_GAMES và PREPARE_NEXT | Không suy luận quyền chỉ từ `game.ended_at`; phase v2 và server guards |
| Replace chọn đầu Waiting, entry Selected cũ bị removed, không tự về Waiting | Host chọn Waiting cụ thể, Selected cũ về cuối Queue | RPC atomic có hai member IDs + expected version |
| Kick trong PREPARE gọi Replace, không Waiting có thể rollback | Kick tạo slot trống, bù là command riêng | Không gọi RPC Replace từ Kick v2 |
| PREPARE đòi đủ 10 FIFO | NORMAL Làm mới nhận 0–10, bù riêng rồi validate START | Prep state hỗ trợ partial, START vẫn bắt buộc 5v5 |
| `report_series_result(...p_correct=true)` sửa result, recompute score | Confirm một lần, mọi correction sau đó bị từ chối | DB/RPC guard, bỏ UI correction, giữ revisions lịch sử |
| `assign_series_game` dùng series_players và chỉ Game đã START, chưa ended | Giữ timing sau START tới confirmed result; contract đọc roster đúng Game, không sửa Game cũ | Dependency HUY-23: review tích hợp game_players trước enable v2 |
| `Boolean(best_of)` chọn configured lifecycle | NORMAL có best_of Room null nhưng vẫn có Game/results | Dispatch theo contract capability/mode, không rơi vào legacy START/END |
| `SeriesPanel` hiện current/last Series | Xem tất cả Match Detail với đúng snapshot | Read DTO và history navigator theo game_id |

Source anchors frontend: [Room config](../../base-frontend-web/src/api/roomConfig.ts), [RPC adapter](../../base-frontend-web/src/api/supabase/series.ts), [actions/permissions](../../base-frontend-web/src/api/supabase/roomActions.ts), [Series UI](../../base-frontend-web/src/components/domain/open-room/SeriesPanel.tsx), [Realtime](../../base-frontend-web/src/api/supabase/realtime.ts), [Wizard](../../base-frontend-web/src/pages/CreateRoom.tsx).

Backend anchors trong repo `customAOV`: `db/migrations/20261119_01_room_queue.sql` (Replace/Swap), `_02_room_configuration.sql` (BO constraints), `_03_series.sql` (Series roster/START/report/correction/close), `_04_game_assignments.sql` (Hero/Lane), `_05_queue_lifecycle.sql` (Kick/Leave/version), `20261123_02_room_role_authorization.sql` (role+ownership guard và ACL). Không sửa các migration đã áp dụng.

## 3. Đề xuất schema additive

Tên bảng/cột dưới đây là **đề xuất kỹ thuật**, chưa phải contract deployed.

| Thành phần | Đề xuất |
| --- | --- |
| rooms | `room_mode` NORMAL/COMPETITIVE; `lifecycle_contract_version` 1/2; phase v2 riêng. `allocation_mode` tiếp tục Random/Tier/Rank. New NORMAL mặc định ở create v2, không backfill tất cả legacy sang NORMAL |
| room_series | Giữ PK/room_id/round_no/score, mở best_of 1/3/5/7. `rules_version` phân biệt Series legacy cố định và Series v2 per-Game; giữ unique một Series chưa complete/Room |
| series_games | Giữ game_id/series_id/game_no và result fields. Bổ sung metadata confirmation và snapshot version/origin; unique một Game STARTED chưa confirmed/Series. START chỉ tạo Game khi prep hợp lệ |
| **game_players** | Snapshot theo game_id: member_id, display_name, slot 1–10, team a/b và skill metadata có nguồn. PK(game_id,member_id), unique(game_id,slot). Không cascade từ thay đổi/xóa live membership; snapshot thuộc đúng Room/Series/Game |
| room_current_players | Chỉ là lineup chuẩn bị/live working set, không là read source cho lịch sử. V2 gắn với preparation ID thay vì giả round mới cho mỗi Game |
| **room_game_preparations** | Một draft lineup active/Room; preparation_id, series_id nullable nếu chưa START Series mới, planned game_no, expected completed game_id, revision, lựa chọn rotation. Không ép gán Hero/Lane trước START hoặc tạo Game giả đã START |
| **room_command_receipts** | Command UUID + room + actor + operation + canonical payload hash + result reference; unique(room_id,command_id). Hỗ trợ retry cùng request; không chứa credential/session |
| game_result_revisions | Giữ toàn bộ revision cũ; confirm mới thêm đúng một audit record. Không tiếp tục coi bảng này là quyền sửa finalized result |

Game snapshot có 10 người/5 mỗi team phải được RPC START validate đầy đủ trong transaction; CHECK trên từng row không đủ chứng minh tổng 10/5v5. Sau START, cấm UPDATE/DELETE game_players bởi mọi client entry point; database guard bảo vệ cả service code vô tình ghi sai. Game assignments dùng game_id, chọn/sửa sau START và khóa tại confirmed result; tuyệt đối không suy từ current lineup hoặc Series roster của Game khác.

**NORMAL representation đề xuất:** mỗi trận một internal Series BO1; UI không hiện aggregate Series score. `rooms.best_of` null cho NORMAL; `room_series.best_of=1`. COMPETITIVE best_of Room 1/3/5/7. `round_no` vẫn ordinal Series trong Room; `game_no` chạy trong Series. NORMAL cần ordinal trận theo Room để UI không hiện tất cả là Game 1.

**Score identity:** điểm gắn Team A/B (Xanh/Đỏ) cố định của Series, không gắn một danh sách người bất biến. Đổi người/Swap khác team ở Game sau không chuyển điểm đã có sang người mới hoặc viết lại winner Game cũ. UI công bố rõ đây là điểm phía đội, không tuyên bố cùng permanent squad xuyên Series.

## 4. Backfill và compatibility

1. Read-only inventory live: deployed function definitions, grants/RLS/triggers/publications; Rooms null config, active Games/Series, số roster và revisions. Không lấy migration local làm proof live parity.
2. Thêm schema/constraints hỗ trợ BO1, game snapshots và capability v2 bằng migration mới. Migration phải dừng nếu gặp malformed roster; không tạo snapshot ngẫu nhiên hoặc mất lịch sử.
3. Backfill `game_players` cho **từng Game đã tồn tại** từ series_players tương ứng; đối chiếu member/slot/team/display_name với Series snapshot, ghi `snapshot_origin=legacy_series_backfill`. Không lấy display name hiện tại để sửa tên lịch sử. Skill không được snapshot trước đây thì để null/unknown, không bịa dữ liệu.
4. Snapshot assignments/history đang có giữ nguyên. Historical confirmed result lấy giá trị cuối cùng đã tồn tại; giữ đủ các revisions trước đó, không recompute sang một kết quả “sạch” khác. Confirmation timestamp/reporter chỉ backfill khi có nguồn xác định; thiếu metadata ghi unknown, không đoán.
5. Kiểm tra số game_players bằng 10, 5v5, FK, checksum dữ liệu cũ, score không đổi; backfill idempotent, batch/catch-up dưới lock để không bỏ Games mới đang START trong quá trình triển khai.
6. Existing configured BO3/5/7 được nhận diện Competitive. **Series đang chạy giữ rules_version=1 tới khi hoàn tất**, không bật mid-Series roster thay đổi trên legacy client. Series v2 sau đó mới dùng luật mới. Chờ quiescence/reconcile nếu cần; không tự đóng trận hoặc thay data đang chạy.
7. Legacy best_of null không có history đầy đủ: giữ contract v1 cho tới khi inventory/mapping được review; không giả BO1 results đã tồn tại. Default NORMAL chỉ áp dụng **create mới** v2.
8. Rule result bất biến phải được thực thi server cho **mọi confirmed result**, cả legacy khi policy được bật. Wrapper legacy `p_correct=true` trả `RESULT_FINALIZED`, không còn đường RPC cũ sửa được data; revisions vẫn đọc được. Client cũ có thể hiện nút sửa nhưng bị server từ chối rõ ràng; rollout UI mới trước/đồng thời enable policy để giảm gián đoạn.

Compatibility kỹ thuật không cho phép nới luật mới âm thầm: grandfather legacy active-Series roster là rollout boundary có ghi version, không backfill rồi bật editable cho một client cũ. Exact timing confirmation policy và Hero/Lane cần review ở mục 14 trước rollout.

## 5. State machines đề xuất

Phase v2 có thể là field riêng, giữ enum legacy làm read projection. Không tái sử dụng `active` để đồng thời mang nghĩa đang thi đấu và giữa Games.

```mermaid
stateDiagram-v2
  [*] --> Open
  Open --> Preparing: chọn tối đa 10 FIFO
  Preparing --> InGame: START / đủ 10 và 5v5
  InGame --> InGame: mở END form hoặc confirm thất bại
  InGame --> MatchComplete: confirm transaction thành công
  MatchComplete --> Preparing: Giữ / giữ người hợp lệ
  MatchComplete --> Preparing: Làm mới / loại roster cũ + chọn 0–10 FIFO
  Preparing --> Preparing: Swap / Kick / chọn bù / chia đội
  MatchComplete --> Closed: Host đóng
  Open --> Closed: Host đóng
```

NORMAL không auto-START, không tự chọn Giữ/Làm mới. Close ở draft/partial prep cần confirmation; IN_GAME vẫn chặn Close theo baseline, abandon/forfeit chưa có trong scope.

```mermaid
stateDiagram-v2
  [*] --> PreparingGame1
  PreparingGame1 --> InGame: START / snapshot Game 1
  InGame --> InGame: END form hoặc confirm thất bại
  InGame --> BetweenGames: confirm / chưa clinch
  BetweenGames --> PreparingNextGame: Host chuẩn bị Game N+1
  PreparingNextGame --> PreparingNextGame: Swap / Kick / chọn bù / chia đội
  PreparingNextGame --> InGame: START / snapshot mới
  InGame --> SeriesComplete: confirm / đạt target 1,2,3,4
  SeriesComplete --> PreparingGame1: chuẩn bị Series mới
  SeriesComplete --> Closed: Host đóng
```

Chuẩn bị Game tiếp theo giữ người hợp lệ trong lineup đề xuất, để trống slot đã Kick/Leave; không tự chọn người bù cho Kick. Chỉ tạo Game N+1 tại START, sau khi xác minh Game N confirmed và Series chưa complete. BO1 không vào BetweenGames.

## 6. Chi tiết thao tác và transaction

Mọi command mới: authenticate → role/owner nếu organizer → Room FOR UPDATE → kiểm receipt/version/phase → khóa rows liên quan theo thứ tự xác định → validate → mutate toàn bộ → cập nhật version → ghi receipt → commit. Lỗi bất kỳ rollback toàn transaction. Receipt lookup được mô tả cụ thể ở mục 7.

### Swap Selected ↔ Selected

- Chỉ PREPARE/PreparingNextGame, cả hai thuộc draft hiện tại, active membership.
- Đổi slot/team hai người; giữ member IDs/membership và Waiting. Cross-team vẫn 5v5 khi draft đã đầy.
- Giữ skill theo người; clear/revalidate assignment draft liên quan vì uniqueness theo team có thể đổi. Không gửi team từ client để bypass authoritative slot.

### Swap Selected ↔ Waiting

- Host chọn rõ Selected S và Waiting W; kiểm W còn waiting/eligible và không thuộc Selected.
- Giữ cả hai membership; W vào đúng slot/team S, các slot còn lại không đổi.
- Đóng active Selected entry S, promote active Waiting entry W; thêm Waiting entry mới cho S với queue_seq ở cuối. Không tái dùng queue_seq cũ của S, không sửa thứ tự người khác.
- Thứ tự ghi phải không tạo transient capacity=51 khi Room đủ 50: hạ active entry S trước, promote W rồi insert tail S trong cùng transaction. Validate postcondition active count giữ nguyên và không duplicate active member.
- S mất skill/assignment của slot, W cần skill đúng tool của chính W. Chặn START nếu chưa hoàn tất dữ liệu, không giả rank/tier. Không auto-Kick và không gọi hai RPC từ frontend.

Ví dụ: Selected `[S tại Đỏ/slot 8]`, Waiting `[W1,W2,W3]`; Swap S↔W2 → slot 8=`W2`, Waiting=`[W1,W3,S]`, tất cả membership giữ nguyên.

### Kick và chọn người bù tách biệt

- Kick prep: đổi targeted membership/status theo current permission, remove Queue entry và slot draft; không chọn Waiting, kể cả khi đủ người chờ. Hiện “Đang thiếu 1 người”, Host dùng **Chọn người vào vị trí** như command khác.
- Chọn bù: chỉ một slot trống + Waiting member hợp lệ; promote có lock/version; không thực hiện Kick ngầm. Có thể bù draft partial sau Làm mới.
- Kick IN_GAME: chỉ đổi membership/queue access; không UPDATE game_players/assignments. Draft Game sau sẽ bỏ thành viên không còn eligible. Self-Leave vẫn như hiện có và cũng không đổi snapshot.
- Chặn Host tự Kick theo baseline. Chủ phòng và playing membership là hai khái niệm khác nhau; xem Refresh khi Host cũng thi đấu bên dưới.

### Giữ (NORMAL)

- Chỉ MatchComplete, chỉ một rotation command cho completed game_id; revalidate **snapshot roster trận vừa xong**, không tin danh sách client gửi.
- Copy những người còn active/eligible vào draft mới, giữ team/slot nếu hợp lệ. Người đã left/kicked không được phục hồi membership; slot đó để trống.
- Có Waiting thì cảnh báo số người đang chờ và vẫn cho Host xác nhận Giữ. Không rotate theo FIFO ngầm, không đổi thứ tự Waiting.
- Không carry result, Match ID hoặc auto-generated flag từ Game trước. Hero/Lane được chọn/persist riêng sau START của Game mới; không sửa assignments Game cũ.

### Làm mới (NORMAL)

- Confirmation nói rõ loại roster trận vừa xong khỏi membership, không auto-requeue, nhưng giữ toàn bộ lịch sử.
- Room lock + expected completed game_id/version; lấy tập 10 member IDs từ game_players của trận vừa xong. Chuyển active playing membership của họ sang trạng thái rời phù hợp, remove active Queue entries, clear working lineup; không DELETE memberships hoặc snapshots.
- Những người đã left/kicked vẫn giữ trạng thái không active; không khôi phục hoặc đổi kicked thành active. Waiting không thuộc roster cũ không bị đụng tới.
- Chọn `min(10, số Waiting hợp lệ)` đầu queue_seq vào draft; thiếu 10 vẫn commit prep partial; không auto-START. Promotion không reset queue_seq của người còn Waiting.
- Nếu Host nằm trong roster cũ, vẫn loại **playing membership** của Host theo BR-06 nhưng không xóa `rooms.host_user_id`, role hoặc quyền điều hành. `huy9_can_access_room` hiện cho owner đọc độc lập membership; test trực tiếp để không tự khóa Host. Đây không phải ordinary self-Kick hay tự demote.
- Repeated click/retry cùng command không loại nhóm Waiting vừa được promote. Phải bind rotation vào completed game_id và receipt; command khác sau khi đã rotate trả stale/invalid phase.

**Giữ chỗ Queue đề xuất:** trong v2, END không tự chuyển Selected sang played rồi cho 50 Waiting lấp kín trước khi Giữ. Giữ reservation cho eligible lineup cũ tới rotation/next prep, vẫn tính Waiting+Selected ≤50. Kick/Leave giải phóng reservation; Làm mới đóng chúng trước khi promote. Không dùng legacy END helper có semantics consume Selected tại Series clinch nếu nó phá invariant này. Receipt và state tách active membership khỏi lịch sử played.

## 7. FIFO, idempotency và result bất biến

Invariants cần server và tests chứng minh:

1. Tối đa một active Queue entry/member/Room; tối đa 10 Selected, slot không trùng; START chính xác 10 active eligible, 5 Xanh/5 Đỏ, đúng tool/skill.
2. Waiting giữ thứ tự tăng queue_seq; Swap trả Selected về tail; Giữ không đổi Waiting; Làm mới không tự requeue roster bị loại. Không cần sequence liên tục, gaps sau rollback là hợp lệ.
3. Mỗi Game chỉ START một lần; Game N+1 chỉ sau confirmed Game N; tối đa một unconfirmed started Game/Series, một active draft/Room và một active Series/Room.
4. Roster/team snapshot bất biến sau START; Hero/Lane còn sửa được tới confirmed result; confirmed result và assignment cuối cùng bất biến. Score chỉ đếm confirmed Games một lần, Side A/B threshold 1/2/3/4. Không dùng live lineup để tính winner của Game cũ.
5. Tất cả paths thay Queue/membership gồm legacy Join/Continue/Leave và new commands serialize cùng Room lock; role mutation lock thứ tự profile → Room → Series/Game → members/queue theo key ổn định. Không chỉ khóa ở UI.
6. Mọi change ảnh hưởng read model tăng rooms.version, kể cả Kick/Leave khi entry không còn Waiting/Selected; version monotonic, không bắt buộc tăng đúng một vì legacy triggers có thể cùng chạy. Client chỉ đọc version trả về.

**END/confirm:** mở form không ghi DB và không đóng Game trước. `confirm_game_result_v2` transaction kiểm owner, room/game relation, đang IN_GAME, Match ID/source uniqueness, winner/confirm, assignments policy; set result + ended/confirmed metadata, append initial audit, derive score, chuyển BetweenGames/MatchComplete/SeriesComplete và tăng version. Fail rollback tất cả; Host vẫn có thể sửa draft form và retry vì chưa confirmed.

**Lost response:** dùng command ID ổn định cho retry. Sau auth/authorization và Room lock, lookup receipt **trước** kiểm expected version. Cùng actor/operation/canonical payload trả receipt đã commit + yêu cầu refetch, không ghi score/audit lần hai. Cùng ID khác payload bị từ chối. Command ID khác nhưng Game đã confirmed: cùng payload có thể trả `ALREADY_FINALIZED` với reference để UI đọc lại; khác payload luôn `RESULT_FINALIZED`. Không tự retry changed payload với stale version. Nếu role/access bị thu hồi, không trả receipt chứa private data cho caller mất quyền.

**Historical correction:** bỏ button/form `Hiệu chỉnh` và adapter path `correct=true` khỏi UI v2 sau triển khai được duyệt; Backend chặn mọi old/new mutation path sửa finalized result, kể cả RPC cũ hoặc direct table writes. Giữ revisions cũ để đọc “Lịch sử báo cáo trước chính sách bất biến”; không xóa/sửa revision, không làm nhầm nó là chức năng correction còn hoạt động.

## 8. Contract evolution đề xuất

Tên RPC v2 là để review, không phải API đã có. Ưu tiên tên mới thay overload gây PostgREST ambiguity.

| Contract đề xuất | Payload/response và guard |
| --- | --- |
| `read_room_capabilities` / snapshot v2 | Version, lifecycle_contract_version, mode, phase, active preparation/Game/Series IDs, granular permissions và immutable-result support; không đọc capability từ tên hostname |
| `create_room_v2` | Name, room_mode, competitive best_of nullable theo mode, visibility, style, allocation; server default NORMAL; returns Room/invite sau commit |
| `prepare_game_v2` | room/version/command ID + expected prior Game/Series; competitive next prep hoặc initial FIFO prep; không START |
| `rotate_normal_match_v2` | room/version/command ID/completed game_id/action keep-or-refresh; returns complete authoritative state, partial lineup và vacancies |
| `swap_preparation_players_v2` | room/version/preparation_id/first member/second member/command ID; server phân biệt selected-selected/selected-waiting |
| `kick_room_member_v2`, `fill_preparation_slot_v2` | Hai command độc lập; Kick không gọi fill; cả hai dùng expected version và explicit target |
| `save_preparation_lineup_v2` | Chỉ draft active, xác minh Selected set/slots/team/skill; không cho thêm arbitrary member qua allocation payload |
| `start_game_v2` | room/version/preparation_id/command ID; validate 5v5, tạo Series nếu cần, snapshot game_players, ghi Game số server cấp; không khóa Hero/Lane tại START |
| `confirm_game_result_v2` | room/version/game_id/Match ID/winner/confirm/command ID; **không có correction flag** |
| Game assignments | Hook phối hợp HUY-23: sau START tới confirmed result, validation từ game_players của chính Game, không series_players mới nhất |

Legacy RPC signatures giữ để old readers/clients không gặp mất function. Chúng phải dispatch/deny theo contract version và vẫn enforce immutable results; không để gọi old START/END/Replace/Kick vượt v2 guards. V2 Room không thể vận hành qua legacy mutations có semantics khác. Capability không có → UI báo Backend chưa hỗ trợ, **không mock fallback trong Supabase mode**, không gửi BO1/NORMAL vào old contract.

Frontend delta sau khi được duyệt: RoomConfig/types/validators, adapters/permissions/snapshot DTO, wizard mode/BO, Queue swap chooser/vacancies/rotation confirmation, Game detail + Series scoreboard, result read-only và refetch. Dùng cùng React source trong mock/supabase/api; API mode chưa có v2 phải báo capability rõ, giữ v1 hoạt động. Không đổi env architecture, dependencies hoặc Quick Team.

## 9. RBAC/RLS và Realtime

- Guest không organizer/write. USER chỉ các membership actions hợp lệ; approved ADMIN/SUPER_ADMIN còn phải đúng owner. Không blanket owner bypass cho Super Admin.
- RLS của game_players/preparations/receipts theo owning Room và quyền đọc hiện hành. Chỉ grant SELECT cần thiết; authenticated không được trực tiếp INSERT/UPDATE/DELETE. Receipts không public; public results chỉ qua narrow RPC, không lộ reporter/member private fields.
- Security definer có safe search_path, explicit role/owner checks; helper/internal names không public/anon/authenticated executable. Metadata postflight phải kiểm OID/signature/ACL mọi wrapper, không dựa helper cũ bị revoke để tự cấp lại grant.
- rooms.version event làm refetch Room + draft + game_players + Games/Series/history. Có thể giữ publication 4 bảng cũ và broadcast qua Room update; không thêm publication nếu chưa cần.
- Read snapshot v2 ưu tiên một RPC consistent snapshot hoặc dùng current double-version check cho mọi read mới. Không chỉ refetch khi best_of truthy. Logout/access loss clear private state và subscription; Kick/Leave phải thu hồi read state kể cả không có queue status change.
- Hai client không optimistic-confirm roster/result; pending giữ command ID, conflict refetch và yêu cầu Host review. Hiển thị reconnect/loading khác authoritative ready; không chạy animation/random mutation trên render.

## 10. HUY-23 boundary

Đã đọc HUY-23 scope: auto/manual Hero/Lane từng team, persisted once, reveal chỉ presentation. **Không đổi implementation HUY-23 trong task này.**

Contract hiện tại `assign_series_game` join series_players và cho gán sau START khi chưa END. PO chốt giữ timing này: sau START được chọn/sửa, sau confirmed result khóa. Target cần validation theo game_players để prep Game sau không làm thay assignments Game trước. Vì vậy:

- Game mới v2: sau START có assignment draft riêng theo game_id, validate uniqueness/team/catalog/lane với locked game_players; reveal dùng game_id + authoritative snapshot. Không tự reroll khi Giữ/Swap/reload.
- Roster/team prep Game sau không chỉnh JSON assignments của Game cũ để “đồng bộ”; Game mới bắt đầu với assignment state riêng.
- Chỉ successful result-confirm transaction khóa assignment cùng Match ID/winner. Failed confirm giữ khả năng chỉnh Hero/Lane của Game chưa confirmed. Chủ HUY-23 cần review việc chuyển roster lookup sang game_players trước enable, không còn câu hỏi PO về timing.
- Mọi thay adapter/SQL của HUY-23 sau này là coordinated integration diff, có tests riêng và review của owner; chưa được thực hiện trong plan.

## 11. Product preview — static wireframes

Giữ PageHeader/Card/RadioGroup/Badge/Button/modal hiện có, navy/gold/font tokens; mobile card và vùng cuộn nội bộ. Đây là **PROPOSAL**, không có route/app code mới.

```text
TẠO PHÒNG  [1 Thông tin] → [2 Phong cách] → [3 Công cụ] → [4 Tổng quan]

1  Tên phòng: [Custom tối nay________________]
   Chế độ:   (●) Phòng thường  ( ) Thi đấu
   Phòng thường: nhiều trận độc lập; sau mỗi trận chọn Giữ hoặc Làm mới.
   Khi chọn Thi đấu: [BO1] [BO3] [BO5] [BO7]
   Quyền truy cập: ( ) Công khai  (●) Riêng tư · Link mời
   [Quay lại]                                      [Tiếp tục]

2  [Vui vẻ] [Tryhard]  — không ép công cụ chia đội hoặc quyền.
3  [Random] [Tier] [Rank] — skill được kiểm trước START.
4  Tên · Phòng thường · Riêng tư · Vui vẻ · Random
   NORMAL không hiện BO. Competitive hiện BO đã chọn.
   [Sửa thông tin]                                [Tạo phòng]
```

```text
NORMAL · Trận #4 đã hoàn tất
Match ID: ...   Đội Xanh thắng   Chủ phòng báo cáo · Chưa xác minh
[Xem chi tiết trận]                    [Giữ] [Làm mới]
Giữ: có 7 người đang chờ. Bạn vẫn có thể giữ đội hình hợp lệ hiện tại.
Làm mới: xác nhận loại 10 người của trận #4 khỏi phòng, giữ lịch sử.
Sau Làm mới: 7/10 Selected, thiếu 3 → Host chọn bù; START bị khóa.
Không tự START, không đưa 10 người cũ trở lại Queue.
```

```text
THI ĐẤU · BO3 · Xanh 1 — 0 Đỏ      Game 1: đã xác nhận
[Chi tiết Game 1 · Chỉ đọc]       [Chuẩn bị Game 2]
PREPARE GAME 2: [Chia đội] [Đổi chỗ] [Chọn từ hàng chờ] [Mời ra khỏi phòng]
Swap Selected↔Queue: “W2 vào Đỏ/vị trí 8; S về cuối hàng chờ; không ai rời phòng.”
Kick S: slot trống; nút riêng “Chọn người vào vị trí”; không tự lấy W1.
[Bắt đầu Game 2] chỉ bật khi đủ 10 / 5v5 / dữ liệu hợp lệ.
BO1: một result confirmed → Series hoàn tất; không xuất hiện Game 2.
```

```text
CHI TIẾT GAME #1   thuộc Series #2 · BO3
Roster 10 người và team của chính Game #1
Hero/Lane snapshot Game #1 · không lấy prep Game #2
Match ID · Xanh thắng · thời điểm xác nhận
Kết quả đã xác nhận — không thể chỉnh sửa.
Nguồn: Chủ phòng báo cáo · Chưa xác minh với nhà phát hành.
[Lịch sử báo cáo cũ nếu có] [Quay lại Series]
Không có nút Hiệu chỉnh hoặc form đổi winner/Match ID sau confirmed.
```

END preview: `[END] → modal nhập Match ID/winner → checkbox xác nhận không thể sửa sau thành công → [Xác nhận kết quả]`. Pending không cho double click; lỗi giữ form và Game unconfirmed; mất response thì reconcile receipt/read, không báo “đã lưu” trước khi server xác nhận.

## 12. Test plan và acceptance matrix

Tất cả target cases dưới đây **CHƯA THỰC THI**. Tests baseline chỉ chứng minh source hiện tại, không chứng minh target.

| Nhóm | Ca bắt buộc | BR / Issue |
| --- | --- | --- |
| Schema/backfill | 2+ Games/Series copy đúng 10/5v5 từ Series roster; không đổi kết quả/revisions; thiếu roster fail; repeated backfill; legacy null/active v1 | BR-03/15, HUY-31 |
| Wizard | NORMAL default; competitive BO1/3/5/7; back/review/error; no BO NORMAL; capability thiếu không gọi old RPC | BR-01/02/13, HUY-37 |
| Giữ | Có Waiting vẫn giữ; người left/kicked bị loại khỏi prep; thiếu slot không auto-fill; 50 capacity; không carry Match ID/result | BR-04/05, HUY-34 |
| Làm mới | 0/7/10/20 Waiting; loại đúng roster cũ kể cả Host playing membership; không auto-requeue; partial fill; lịch sử không đổi; retry không loại nhóm mới | BR-06, HUY-32/34 |
| Swap/Kick | Cross-team Selected/Selected; Selected/Waiting explicit; S về tail, thứ tự W khác giữ; Kick không bù, fill riêng; no duplicates; IN_GAME reject roster writes | BR-07/08/09/10, HUY-32 |
| Competitive | BO1 target1; BO3/5/7 target2/3/4; đổi 1–10 người và team Game2 không đổi Game1; score vẫn cộng phía A/B; không Game sau clinch | BR-02/03/07/15, HUY-33 |
| Finalization | Invalid ID/winner/confirm rollback; double different commands; same receipt retry; lost response; different payload same key; legacy correction/direct write bị chặn; old audits đọc được | BR-11/12, HUY-35/36 |
| Hero/Lane | Chọn/sửa sau START; failed confirm không khóa; successful confirm khóa; validation theo game team; Game1 còn nguyên khi prep2 đổi; auto once/reload/reveal regression | BR-03/16, HUY-31/35 + HUY-23 review |
| Concurrency | Swap↔START, Kick/Leave↔START, Làm mới↔Giữ/Join/Close, fill↔fill, confirm↔confirm/prepare; một winner command, rollback không partial | BR-06/08/11/14, HUY-36/38 |
| Authorization | Guest/USER/nonowner ADMIN deny organizer RPC; owner ADMIN/SUPER_ADMIN allow; revoked role deny; private/kicked member RLS; no helper bypass | BR-14, HUY-36 |
| Realtime/browser | Hai client version/lineup/score/history converge; reload/direct URL; logout/kicked clear; no reroll; loading/error/reconnect; 390/768/1280/1440, keyboard dialogs | HUY-37/38 |
| Regression | Auth/Profile/Rooms/Quick Team unchanged; mock isolation; API/v1 capability; build/typecheck/lint/tests; existing HUY-21 gate không bị đóng từ source evidence | BR-15/16, HUY-38 |

Existing tests cần giữ và mở rộng: frontend `roomActions.unit.test.tsx`, `roomMutations.unit.test.ts`, `SeriesPanel.test.tsx`, `configuration.test.tsx`, `roomConfig.test.ts`, `realtime.unit.test.ts`; Backend `tests/phase3-postgres.cjs`, `phase3-concurrency.cjs`, `platform-roles.postgres.mjs`. Fixed-Series/correction assertions hiện tại được giữ cho v1/history và thêm v2 assertions; không xóa test để “xanh” khi semantics đổi.

Hosted UAT cần đúng deployed SHA/schema/capability, approved isolated environment/accounts và quyền write test riêng; evidence timestamp + command/result + hai client. HUY-21 là baseline hosted gate; HUY-38 thêm matrix mới, không thay lịch sử HUY-21 hoặc tuyên bố Production PASS.

## 13. Sequencing và rollout sau review

| Issue | Deliverable | Gate |
| --- | --- | --- |
| [HUY-31](https://linear.app/customaov/issue/HUY-31) | Schema contract, game snapshots/backfill/capability/compatibility | PO duyệt technical plan; live read-only inventory; HUY-23 timing review |
| [HUY-32](https://linear.app/customaov/issue/HUY-32) | Atomic Queue Swap/Kick/fill/rotation primitives và partial prep | HUY-31; tests FIFO50/owner/locking |
| [HUY-33](https://linear.app/customaov/issue/HUY-33) | Competitive BO1/3/5/7 per-Game prep/START/score | HUY-31/32; không mutate snapshots cũ |
| [HUY-34](https://linear.app/customaov/issue/HUY-34) | NORMAL Giữ/Làm mới/continuous matches | HUY-31/32/33; atomic membership/FIFO |
| [HUY-35](https://linear.app/customaov/issue/HUY-35) | Immutable confirmation, old history/audit và detail | HUY-31/33/34; receipt/score integration |
| [HUY-36](https://linear.app/customaov/issue/HUY-36) | Authorization/Realtime/concurrency validation | HUY-31/32/33/34; security work thiết kế từ đầu, không đợi cuối mới kiểm quyền |
| [HUY-37](https://linear.app/customaov/issue/HUY-37) | Wizard, prep, rotation, score/history UI và mock adapter parity | Existing dependencies HUY-31/32/33/34 giữ nguyên; HUY-35/36 là integration readiness gate |
| [HUY-38](https://linear.app/customaov/issue/HUY-38) | Offline + Preview/two-client/UAT evidence | HUY-35/36/37; không đóng từ planning |

Không đổi dependencies hiện có để làm graph trông đơn giản hơn; liệt kê integration gates bổ sung bằng văn bản. HUY-30–38 vẫn Backlog/Todo, không tự assign/start/close.

Rollout đề xuất: (a) schema expand/backfill trên fixture local; (b) Backend v1+v2 contracts với v2 disabled; (c) security/SQL/concurrency regression trên DB disposable; (d) additive migration được phê duyệt và postflight parity trước frontend enable; (e) deploy frontend capability-aware vào Preview, chưa Production; (f) approved isolated hosted UAT; (g) enable create v2 default NORMAL và result policy theo kế hoạch cutover; (h) Production release riêng được duyệt. Task planning này không thực hiện bước nào có write/deploy.

## 14. Risks, rollback và câu hỏi kỹ thuật

| Risk / câu hỏi | Hướng đề xuất để review |
| --- | --- |
| Chuyển lookup Hero/Lane từ Series sang Game thế nào? | Timing đã chốt sau START tới confirmed result; HUY-23 owner review roster lookup và compatibility. Không bật v2 trước integration review, không sửa assignment lịch sử |
| Round/Series ordinal, phase field hay enum mới? | Phase v2 + read projection legacy; game_no scoped Series, match ordinal scoped Room; ADR HUY-31 chốt tên trước SQL |
| Legacy null config và active Series chuyển khi nào? | Inventory mapping, chỉ v2 Series mới sau khi v1 xong; không bắt active v1 đổi roster mid-Series |
| Cutover result policy với client cũ có nút Hiệu chỉnh | UI read-only trước/đồng thời server guard; server là authority. Không giữ đường correction cũ chỉ vì compatibility |
| Capacity khi END và Giữ | V2 giữ Selected reservation tới rotation; review trigger insert/update/transition transient để không thành 51 hoặc auto-requeue |
| Refresh loại Host playing membership | Giữ owner_id/role; RLS owner read hiện có; test host-participant và nonowner denial, không miễn loại người thứ 10 |
| Score khi đổi toàn bộ đội hoặc cross-team | Score thuộc phía A/B; hiện label rõ, snapshot mỗi Game. Không tính lại score theo identity của roster hiện tại |
| Retry receipt retention | Chốt canonical payload/hash, lifecycle retention và safe response reference; không purge receipts khi Room còn thao tác hoặc có retry window |
| Immutable DB guard vs migration/backfill | One-time migration role có kiểm soát trên snapshot mới, sau đó bật guards; client/service mutation bị chặn, không tạo public “admin correction” bypass |
| Close/abort khi active hoặc thiếu slot | Giữ chặn active; close draft/partial có confirmation; abandon/forfeit là scope chưa được yêu cầu, không thêm ngầm |

Rollback: tắt tạo Room v2 và mutations mới bằng capability/server gate; giữ read-only v2 history, snapshots/revisions/receipts. Có thể rollback UI chỉ tới bản hiểu v2 read-only, **không** trả v2 Room cho client v1 thao tác sai. Không drop bảng/backfill, không gộp per-Game roster trở lại Series, không mở lại correction vì rollback. Nếu v2 có active Game, giữ tương thích server để hoàn tất theo runbook được duyệt hoặc chặn writes và xử lý có kiểm soát; không tự reset/đóng Game. Deployment/database procedures chi tiết sẽ là tài liệu riêng khi được cấp quyền rollout.

## 15. Lịch sử verification của task planning

- Đã đọc actual HUY-30–38 descriptions, statuses, parent/dependencies/relations và comments (chưa có comment trước cập nhật). Không tạo thêm issue.
- Sau cập nhật, giữ nguyên mọi blockedBy/blocks, parent, assignee và status; nội dung cũ còn trong phần lịch sử. Có thêm related link HUY-35 ↔ HUY-37 cho tích hợp result/detail UI; không thay dependency graph.
- Supabase MCP không có tool trong phiên; live schema/functions/ACL parity chưa xác minh.
- Vercel MCP list projects trong team đã biết vẫn rỗng; không biết deployed SHA/project/environment; config local chỉ thể hiện ý định dev/main, không chứng minh auto-deploy đang operational.
- Chrome DevTools hiện có Guest login modal, không có QA authenticated session. Không thử bypass, không nhập credential, không tạo Room/Queue hoặc report result. Hosted functional acceptance **NOT EXECUTED**.
- Target code/tests chưa viết. Baseline offline evidence trước revision này là 78 tests/6 files PASS; không dùng làm target acceptance. Chỉ chạy documentation/reference/BR coverage/Linear preservation checks cho task hiện tại.
- Chỉ sửa tài liệu và cập nhật Linear planning; không sửa application/HUY-23/Backend, không SQL, đổi env, deploy, commit/push/merge.

**HUY-30 BUSINESS RULES + TECHNICAL PLAN READY FOR PO REVIEW** (historical planning checkpoint)

PO đã duyệt baseline và cho bắt đầu **HUY-31 local בלבד** sau checkpoint planning trên. Dừng sau HUY-31 để review; không triển khai HUY-32–38 hoặc rollout khi chưa được duyệt riêng.

## 16. Execution authorization superseding the historical checkpoint

PO subsequently approved HUY-31 through HUY-38 continuously in local development, without intermediate issue approvals. Both repositories use local `feat/room-modes-v2`; existing dirty work and historical migrations remain preserved. No commit/push/merge/deployment or Production writes are authorized.

Final environment decision: **no Docker Desktop, WSL, Supabase Local Docker, installation retries, Windows Feature changes or machine configuration changes**. Use existing native disposable PostgreSQL for SQL/RPC/RLS/authorization/FIFO/concurrency; Chrome DevTools on localhost Mock for browser acceptance. Supabase MCP is read-only metadata only if available; Vercel MCP inspection only; Linear progress records actual evidence and does not close hosted gates.

| MCP / test layer | Required checkpoint | Classification |
| --- | --- | --- |
| Native PostgreSQL | Apply additive migrations in order, backfill/security/roles/BO/FIFO/rotation/receipt/races/postflight | Local PostgreSQL evidence only |
| Chrome DevTools | Local Mock Wizard/Console/queue/assignments/history, viewport and console/network inspection | Mock browser evidence only |
| Supabase MCP | Production schema/RPC/RLS/grant/trigger/migration inventory; read-only | BLOCKED if tool unavailable; never infer live parity from local source |
| Supabase stack | Real Auth/PostgREST/RLS/Realtime and multiple authenticated clients | NOT TESTED/BLOCKED under the approved environment policy; no Mock/PG substitution |
| Vercel MCP | Project, branch mapping and deployed SHA inspection | Record actual visibility; no deploy/configuration mutations |
| Linear MCP | Approval/progress/evidence on HUY-30–38, preserve dependencies/history/status | No issue closure based on local tests |
| Hosted Preview/Production | Functional business mutations and UAT | NOT TESTED; separate approval/environment required |

See [current implementation and migration review package](ROOM_MODES_LOCAL_REVIEW.md) for exact commands, fingerprints, evidence, risks and remaining rollout gates. This does not rewrite historical acceptance criteria.
