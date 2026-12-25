# Match History & Profile Statistics v1.0 — Thiết kế dữ liệu & contract (HUY-64)

> **Cập nhật 2026-12-24 (Owner):** Mục **§9 Đặc tả luồng đồng bộ & lịch sử v2** là quyết định mới nhất cho HUY-67/HUY-68 và **thay các quyết định cũ khi mâu thuẫn** (§3.2, §3.3, §4 endpoint, §7 rủi ro #3). §1–§8 giữ làm nền tảng dữ liệu/contract đã apply ở migration 0003. Chưa code logic mới, chưa sửa/apply DB.
>
> Ngày 21/12/2026 · Trạng thái: **đã chốt để HUY-65+ triển khai**, chưa áp schema/SQL lên Supabase.
> Nguồn chuẩn: `tmp_docs_match_history/README-2.md`. Tham khảo: `tmp_docs_match_history/{README.md,schema.sql,history.sql,seed.sql,update-db.mjs,"lienquan (2).txt"}`, `docs/database/DATABASE.md`, `docs/product/API.md`.
> Mọi thay đổi schema sau này phải ghi `docs/orchestration/DECISIONS.md` (theo `AGENTS.md`).

---

## 1. Kết luận rà soát

| Hạng mục | SQL mẫu | Thực tế Supabase `mbgiwrocfacxianindfp` | Quyết định |
|---|---|---|---|
| `schema.sql` | `DROP` 14 bảng/view/function rồi `CREATE` lại | Có 45 bảng `public`, RLS bật toàn bộ, migration remote đang trống | **Không chạy `schema.sql`**. Chỉ tạo bảng/cột mới bằng migration bổ sung, không DROP bảng cũ |
| `matches` | `match_id text` PK, `desk_id/desk_seq/world_id/game_type`… | `match_id uuid` PK, `organizer_id`, `match_type`, `blue_team_score/red_team_score`, `played_at`; 0 rows | Giữ nguyên bảng legacy. Trận bên thứ ba lưu ở bảng **mới** `game_matches`; không đổi kiểu PK |
| `match_details` | PK `(match_id, uid)`, `hero_id -> heroes(game_hero_id)` | PK `detail_id uuid`, `match_id uuid`, `game_profile_id`, `hero_id -> dim_heroes.hero_id`, `items_build jsonb`; 0 rows | Giữ nguyên. Chi tiết trận bên thứ ba ở `game_match_players` + `game_match_equips` |
| `dim_heroes`, `dim_items` | Bảng `heroes`, `equips` mới có `game_hero_id/game_item_id` | Đã có `dim_heroes(hero_id,hero_name,primary_role)` và `dim_items(item_id,item_name,tier)`, đều 0 rows | **Mở rộng** 2 bảng này thêm cột ánh xạ game id; không tạo bảng danh mục trùng |
| `game_profiles` | Cần `world_id` + chờ 15 ngày | Đã có `game_uid`, `uid_changed_at`, `uid_change_available_at`; **chưa có `world_id`** | Thêm `world_id`, unique cặp `(world_id, game_uid)`, dùng lại 2 cột mốc có sẵn |
| `game_players` | Cần snapshot `game_uid/world_id` | Có `game_id, member_id, slot, team, skill_*`; FK `game_id -> game_roster_snapshots(game_id)` | Thêm 2 cột snapshot + trigger `BEFORE INSERT`; không đổi FK |
| `game_context` | Bảng mới | Chưa có | Tạo mới theo mẫu, giữ giá trị `unspecified` cho room thiếu `play_style` |
| `series_games.match_id` | – | Đã là `text` (1–128), nullable | Giữ để tương thích; **nguồn sự thật** là `game_match_links` |
| Mock `lienquan (2).txt` | 10 trận/UID | 8 trận `game_type=4` (Đấu Hạng), **2 trận `game_type=6` (Đấu Tùy Chọn)**, cùng 10 UID nhưng đảo camp | Dùng 2 trận type 6 để test đảo màu/BO liên tiếp; type 4 phải bị loại bởi filter |
| `start_time` | epoch giây | `start_time_vn` = UTC+7 của epoch (đã kiểm chứng) | So khớp bằng `to_timestamp(start_time)`; `start_time_vn` chỉ để hiển thị |
| UID cũ | Mẫu backfill `world_id=1011` cho mọi UID cũ | 2/47 profile có `game_uid` (`123456789087647456745`, `123456`), đều đã hết hạn chờ | **Owner chốt 21/12: auto-backfill `world_id=1011`** cho row có `game_uid` và `world_id IS NULL`; thực hiện trong migration HUY-65, không đụng dữ liệu khác. Sau backfill coi là đã đủ UID+world để đối chiếu; mốc 15 ngày và RPC đổi UID vẫn giữ nguyên |

> `matches`, `match_details`, `dim_heroes`, `dim_items` hiện **không** nằm trong `base-backend-api/src/db/schema.ts` (legacy/unmapped). Không xoá, không sửa trong HUY-64; HUY-65 ghi chú `@deprecated` trong doc/schema nếu cần.

---

## 2. Mô hình dữ liệu chốt

### 2.1 Giữ nguyên (không đụng)

`public.matches`, `public.match_details`, `public.dim_heroes`, `public.dim_items`, `public.series_games`, `public.game_players` (trừ 2 cột mới), `public.game_profiles` (trừ `world_id`), room/community/competition.

### 2.2 Bảng/cột mới

| Đối tượng | Thay đổi | Cột chính / ghi chú |
|---|---|---|
| `game_profiles` | + cột | `world_id int NULL`; unique index `(coalesce(world_id,0), game_uid) WHERE game_uid IS NOT NULL`. Dùng lại `uid_changed_at`, `uid_change_available_at` |
| `game_players` | + 2 cột | `game_uid text NULL`, `world_id int NULL`; snapshot lúc insert, không cập hồi tố khi đổi UID |
| `dim_heroes` | + cột | `game_hero_id int UNIQUE NULL`, `slug text NULL`, `avatar_url text`, `roles text[] DEFAULT '{}'`, `skins_count int`. Giữ `hero_name UNIQUE` |
| `dim_items` | + cột | `game_item_id int UNIQUE NULL`, `slug text NULL`, `icon_url text`, `category text`, `price_gold int`. Giữ `tier int` |
| `dim_lanes` | bảng mới | PK `id smallint`; seed `1 Caesar, 2 AD, 3 Giữa, 4 Trợ thủ, 5 Rừng`. Không tạo runes/talents/enchantments (v1 không dùng) |
| `game_matches` | bảng mới | PK `match_id text` (id của provider, vd `215133_1796501554`), `provider text DEFAULT 'aov'`, `world_id int`, `desk_id bigint`, `desk_seq bigint`, `game_type int`, `game_type_name text`, `map_id int`, `map_type int`, `start_time timestamptz`, `duration_sec int`, `win_camp smallint CHECK (1,2)`, `is_bot_match/is_ai_mode/is_warm_battle bool`, `player_count smallint`, `imported_at timestamptz DEFAULT now()` |
| `game_match_players` | bảng mới | PK `(match_id, uid)`; `world_id`, `name`, `camp smallint (1\|2)`, `win bool`, `result` generated (`WIN`/`LOSS`), `hero_id int` FK `dim_heroes(game_hero_id)` deferrable, `hero_name text`, `skin_id`, `hero_level`, `player_level`, `lane smallint` FK `dim_lanes`, `kill/death/assist int`, `gold`, `damage_to_hero`, `damage_taken_from_hero`, `damage_to_turret`, `mvp`, `is_mvp`, `mvp_score numeric(5,1)`, `mvp_score_raw int`, `badges text[]`, `rongyu_flag bigint` |
| `game_match_equips` | bảng mới | PK `(match_id, uid, slot)`; `item_id int` FK `dim_items(game_item_id)` deferrable, `count smallint > 0`; FK `(match_id,uid) -> game_match_players` |
| `game_context` | bảng mới | PK `game_id uuid` FK `series_games.id ON DELETE CASCADE`; `room_id`, `series_id`, `best_of`, `mode text CHECK ('fun','tryhard','tournament','unspecified')`, `community_id`, `tournament_id`, `node_id`, `team_a_id`, `team_b_id`, `sync_status text CHECK (...)`, `uid_hits smallint`, `attempts int DEFAULT 0`, `checked_at timestamptz`, `last_error text` |
| `game_match_links` | bảng mới | PK `game_id uuid` FK `series_games.id`; **UNIQUE** `match_id text` FK `game_matches.match_id`; `blue_team text CHECK ('a','b')` (đội CustomAOV ở phe xanh), `manual bool DEFAULT false`, `linked_at timestamptz DEFAULT now()` |
| `v_player_games` | view mới | 1 dòng = 1 người/1 ván, `security_invoker = true`. Nguồn: `game_players ⋈ series_games ⋈ game_context ⋈ room_members ⋈ game_match_links ⋈ game_matches ⋈ game_match_players`. Có `result_conflict` và tổng đội (5 người) để tính tỷ trọng |
| `profile_stats(...)` | hàm mới | `LANGUAGE sql STABLE`, trả `jsonb` tổng quan theo bộ lọc; lọc trước rồi `ORDER BY started_at DESC, game_no DESC LIMIT p_last` |

Hàm/RPC: `link_game_uid`, `unlink_game_uid`, `sync_game(game, payload, match_id?, blue_team?)`, `import_matches` (đổi đích ghi sang bảng `game_*`), `map_equip`. Tất cả `REVOKE ... FROM public, anon, authenticated; GRANT ... TO service_role`.

### 2.3 Chế độ & bối cảnh

- `mode = 'tournament'` nếu `rooms.competition_tournament_id IS NOT NULL` (ưu tiên, kể cả `play_style='tryhard'`).
- Ngược lại `mode = coalesce(rooms.play_style, 'unspecified')`.
- `unspecified` là bucket nội bộ cho room thiếu cấu hình; **chỉ** nằm trong nhóm "Tất cả", không bao giờ đếm vào Fun/Try Hard/Tournament. FE có thể hiện nhãn "Chưa xác định".
- Bối cảnh chụp tại lúc tạo `series_games` (trigger), không đọc lại cấu hình hiện tại của room khi đồng bộ muộn. Mỗi game trong BO có `game_id` và đội hình riêng.

---

## 3. Luồng đồng bộ & ghi nhận

### 3.1 Trạng thái

| Trạng thái | Ý nghĩa | Hành động tiếp |
|---|---|---|
| `pending` | Ván đã xác nhận, chưa/đang tìm trận | Backend gọi provider rồi `sync_game` |
| `matched` | Đã có đúng 1 `game_match_links` | Idempotent: gọi lại trả `matched`, không cộng lại stats |
| `not_found` | Không có ứng viên trong ≤10 trận gần nhất | Có thể retry sau; vẫn giữ kết quả Host |
| `needs_review` | ≥2 ứng viên không phân biệt được | Không tính stats; chờ đối soát tay (`p_match_id`, `p_blue_team`) |
| `error` | API lỗi/timeout/quyền | Ghi `last_error`, tăng `attempts`, nút "Thử lại"; không chặn Host sang ván kế |

Host confirm result **không chờ** sync. Mọi thao tác đồng bộ là background; lỗi chỉ cập nhật `game_context`.

### 3.2 Thuật toán tự ghép (kế thừa `history.sql`, đổi tên bảng)

1. Bỏ qua trận: `game_type <> 6` (Đấu Tùy Chọn 5v5), `player_count <> 10`, hoặc có cờ bot/AI/warm battle, hoặc `match_id` đã nằm trong `game_match_links`.
2. Khung giờ (**Owner chốt 21/12: ±30 phút**, thay vì ±5 phút trong SQL mẫu): `start_time >= game.started_at - 30 phút` **và** `start_time + duration_sec <= coalesce(game.confirmed_at, game.ended_at, game.started_at + 3 giờ) + 30 phút`.
3. Thử 2 phép gán phe: CustomAOV `a` = xanh, hoặc `b` = xanh. Với mỗi phép, đếm `hits` = số player provider có `(uid, world_id)` trùng snapshot `game_players` **và cùng đội**; `wrong` = số UID trùng nhưng **khác đội**.
4. Ứng viên hợp lệ khi `hits >= 3` **và** `hits > wrong`. `n` = số ứng viên.
5. `n = 1` → import trận, insert link, `sync_status='matched'`, `uid_hits=hits`. `n > 1` → `needs_review`. `n = 0` → `not_found`.
6. Đối soát tay: truyền cả `p_match_id` và `p_blue_team` → chỉ xét đúng trận đó, ghi `manual=true`. Thiếu một trong hai → 400.
7. Ván `cancelled_at IS NOT NULL` → `skipped`, không sinh stats. BYE/xử thua không tạo game thực chơi → không sinh stats. Các ván đã chơi hợp lệ trước khi xử thua vẫn tính.

**Không** tự chọn vì trận mới nhất, 1 UID trùng, hay kết quả trùng Host. Hai ván BO cùng 10 người/đảo màu được phân biệt bằng khung giờ + phép gán phe; nếu vẫn 2 ứng viên → `needs_review`.

### 3.3 Ghi nhận từng người & conflict

- Ghép `game_match_players` với `game_players` theo `(uid, world_id)` **và** phe đã đối chiếu màu. Chỉ cộng stats cho `room_members.user_id` tương ứng.
- Thiếu UID, UID khác tài khoản, hoặc UID khớp nhưng đội mâu thuẫn → không gán người thật; giữ thông số vị trí trong `Match Detail` nếu được phép và đánh dấu đối soát. Không suy đoán từ tên/tướng/lane.
- `result_conflict` = `series_games.winner <> winner theo win_camp sau quy đổi blue_team`. Khi conflict: giữ **cả hai** kết quả, hiển thị cảnh báo, **tạm giữ stats** ván đó (không vào WR/KDA/điểm), **không** tự đảo tỉ số BO/bracket/danh hiệu.
- Tỷ trọng sát thương/vàng/kill tính trên **cả 5 đồng đội** trong `game_match_players`, kể cả người chưa liên kết; view chỉ trả tổng đội khi `team_size = 5`, nếu không → `null` → FE hiện `—`.
- Đổi UID không cộng hồi tố: mọi ghép dùng snapshot tại `game_players`.
- Không lộ UID/lịch sử riêng chỉ vì provider trả về; backend kiểm quyền xem Room/Community/giải/Profile trước khi trả.

---

## 4. Contract FE/BE

Chi tiết endpoint đã ghi vào `docs/product/API.md` mục 10. Tóm tắt:

| Method | Path | Ai | Mục đích |
|---|---|---|---|
| GET | `/api/me/game-link` | đăng nhập | Xem UID/world/máy chủ, mốc đổi tiếp, trạng thái tự khai báo |
| POST | `/api/me/game-link` | đăng nhập | Liên kết/đổi UID (409 nếu chờ 15 ngày hoặc UID thuộc người khác) |
| DELETE | `/api/me/game-link` | đăng nhập | Gỡ liên kết, **giữ** mốc chờ |
| POST | `/api/games/:gameId/sync` | host/service | Kích hoạt/retry đồng bộ; idempotent |
| GET | `/api/games/:gameId/match-detail` | có quyền xem | Chi tiết ván (10 người, hero/lane, hiệu suất, điểm/trang bị) |
| GET | `/api/me/matches` | đăng nhập | Lịch sử cá nhân, nhóm theo BO, phân trang |
| GET | `/api/rooms/:code/matches` | thành viên | Lịch sử phòng, cùng schema item |
| GET | `/api/me/stats` | đăng nhập | Profile Statistics theo bộ lọc |

Schema zod sẽ nằm ở `packages/contracts/src/matchHistory.ts` (HUY-67/68), export qua `src/index.ts`:

- Enum: `SyncStatusSchema = pending|matched|not_found|needs_review|error`; `GameModeSchema = fun|tryhard|tournament|unspecified`; `LaneSchema = 1|2|3|4|5`; `SideSchema = a|b`; `ColorSchema = blue|red`.
- Body: `LinkGameUidBodySchema` (`worldId: int > 0`, `uid: /^[0-9]+$/`, `ingameName?`), `SyncGameParamsSchema` (optional `matchId` + `blueTeam`, phải đi cùng nhau).
- Response: `GameLinkSchema` (có `verified: boolean` — v1 luôn `false` vì tự khai báo chưa chứng minh quyền sở hữu), `MatchHistoryItemSchema`, `MatchDetailSchema`, `PlayerDetailSchema`, `ProfileStatsQuerySchema`, `ProfileStatsResponseSchema`.
- Missing data → `null` trong JSON; FE render `—`. Không dùng `0` cho dữ liệu thiếu (trừ KDA theo mẫu số `max(1, D)`).
- Lỗi dùng `ErrorBodySchema` có sẵn: 400 `VALIDATION`, 401 `UNAUTHENTICATED`, 403 `FORBIDDEN`/`CSRF`, 404 `NOT_FOUND`, 409 `CONFLICT` (chờ đổi UID/UID trùng/trạng thái), 429 `RATE_LIMITED`, 500 `INTERNAL`.

---

## 5. Profile Statistics

### 5.1 Bộ lọc (áp dụng theo thứ tự)

`mode[]` (chọn nhiều) → `from/to` → `communityId/teamId/tournamentId` → `heroId/lane/bestOf/color/won/mvp` → **`ORDER BY started_at DESC, game_no DESC LIMIT N`**.

- Mỗi ván thuộc đúng 1 mode; Room giải luôn `tournament`.
- Mọi response có `gameCount` (số ván làm căn cứ). Mỗi slice/đối tượng cũng có `gameCount` riêng.
- `last` ∈ `5|10|20|50|100|null`.

### 5.2 Công thức (theo README-2.md §4.3)

| Chỉ số | Cách tính |
|---|---|
| `recordRate` | `gamesWithStats / gameCount`, với `gamesWithStats` = ván có `kill != null` **và** `result_conflict = false` |
| `winRate` | `wins / resultCount`, `resultCount` = số ván có Host winner và không conflict |
| `kda` | `(sum(kill)+sum(assist)) / max(1, sum(death))` |
| `combatJoin`, `killShare`, `deathShare` | tổng `(K+A)`, `K`, `D` chia tổng kill/death của đội (5 người) trên cùng tập ván đủ tổng đội |
| `gpm`, `dpm`, `takenPm`, `turretPm` | `60 * sum(chỉ số) / sum(duration_sec)` trên tập có dữ liệu chỉ số đó |
| `goldEfficiency` | `1000 * sum(damage_to_hero) / sum(gold)` |
| `goldShare`, `damageShare`, `takenShare`, `turretShare` | cá nhân / tổng đội tương ứng |
| điểm/MVP | `avg/max/min(mvp_score)`; `winMvp/loseMvp` chia theo số ván **có dữ liệu MVP** của từng kết quả |
| WR Series | mỗi BO hoàn tất, có ít nhất 1 ván người đó tham gia → tính 1 lần (tách riêng, không gộp WR ván) |

Làm tròn chỉ khi hiển thị. Mẫu số 0/thiếu thành viên → `null` (`—`). Có thể tính lại từ lịch sử đã lưu, không gọi lại provider.

### 5.3 Góc nhìn

`GET /api/me/stats` trả: `overview`, `byMode[]`, `byHero[]`, `byLane[]`, `byTournament[]`, `form` (2 nhóm N không chồng lặp + chuỗi thắng/thua hiện tại/dài nhất + diễn biến WR/KDA/điểm/GPM/DPM dạng bảng), `teammates[]`, `opponents[]`, `records`.

- Hero ở 2 lane → tách dòng theo `(heroId, lane)`; ván thiếu điểm → vẫn xuất hiện trong lịch sử tướng nhưng không vào `avgScore`.
- Đồng đội/đối thủ chỉ hiện khi cả hai đã xác định và người xem có quyền; hiển thị tên, không lộ UID người khác.
- "Đấu sĩ chơi AD" được tính vào AD khi dữ liệu thực tế (`lane=2`) xác nhận; không suy từ `main_roles`.

---

## 6. Mock data & test (HUY-66)

- Giữ nguyên `tmp_docs_match_history/lienquan (2).txt` làm fixture gốc; copy vào `base-frontend-web/src/mocks/fixtures/` (mock data **chỉ** đặt trong `src/mocks/`).
- Provider adapter interface: `fetchRecent(uid, worldId) -> {ok, targetUid, logicWorldId, matchCount, matches[]}`; implementation mock đọc fixture, implementation thật sau này chỉ đổi adapter. Không hardcode fetch/key.
- Scenario cần có sẵn: 7/10 UID khớp, 2 trận type 6 cùng 10 UID đảo camp, trận trả lặp, API chậm/lỗi, conflict kết quả, `needs_review` (2 ứng viên), thiếu UID.
- Mốc thời gian: fixture gốc dùng epoch tháng 12/2026; mock adapter rebase về `MOCK_TODAY` (15/11/2026) khi hiển thị FE. Test backend dùng tương đối (`game.started_at` trong test) nên không phụ thuộc ngày hệ thống.
- Map acceptance README-2.md §5 vào test: BO3 API chậm, đảo màu, 7/10 + 20.000/80.000 = 25%, đổi UID 14/15 ngày, không UID, xử thua BO5, 2+3+1 = 6 và lọc 4, KDA=4/GPM=600, hero 2 lane/thiếu điểm, thiếu quyền/tranh chấp.

---

## 7. Rủi ro & trạng thái quyết định

| # | Nội dung | Quyết định hiện tại |
|---|---|---|
| 1 | Tên bảng mới `game_*` thay vì dùng lại `matches` như SQL mẫu | Chọn an toàn: giữ legacy, không DROP, tránh lệch Drizzle/schema hiện có |
| 2 | 2 UID cũ thiếu `world_id` | Owner chốt 21/12: backfill `world_id=1011` trong migration HUY-65; user không phải re-link, nhưng vẫn giữ mốc đổi UID 15 ngày |
| 3 | Ngưỡng tự ghép `hits >= 3 && hits > wrong`, cửa sổ ±30 phút | Owner chốt 21/12: giữ ngưỡng `hits > wrong`, đổi cửa sổ từ ±5 sang ±30 phút |
| 4 | `unspecified` là bucket thứ 4 nội bộ | Chỉ hiện trong "Tất cả"; không đếm vào 3 mode chính |
| 5 | `game_type = 6` = Đấu Tùy Chọn 5v5 | Owner xác nhận 21/12; không còn là điểm mở |
| 6 | Có route `/api/rooms/:code/matches` trong v1 | Có, để HUY-70 mở detail từ lịch sử phòng |
| 7 | Remote `supabase_migrations` trống dù schema đã có | HUY-65 tạo migration mới, không sửa migration cũ; cân nhắc baseline migration riêng |

---

## 8. Handoff

| Task | Việc từ thiết kế này |
|---|---|
| HUY-65 | Tạo migration theo §2 (không chạy `schema.sql`), trigger, view, RPC, RLS; **backfill `world_id=1011` cho row có `game_uid` và `world_id IS NULL`**; cập nhật `docs/database/DATABASE.md` |
| HUY-66 | Fixture + adapter mock theo §6 |
| HUY-67 | Contract zod + link/change/unlink UID + snapshot + `sync_game` theo §3; cập nhật `packages/contracts` |
| HUY-68 | History/detail/stats endpoints theo §4–5 |
| HUY-69/70/71 | UI link/sync, history/detail, dashboard; dùng `ListStatus`, missing value `—` |
| HUY-72 | Chạy 10 acceptance trong `README-2.md` §5, build/lint/test/e2e/screenshot; kiểm tra 2 UID cũ đã có `world_id=1011` sau migration |

---

## 9. Đặc tả luồng đồng bộ & lịch sử v2 (Quyết định Owner chốt 2026-12-24)

> Đặc tả này **thay các quyết định cũ khi mâu thuẫn**: thay §3.2 (thuật toán `hits >= 3 && hits > wrong`, đối chiếu 2 phép gán phe), §3.3 (ghép stats theo UID/link), §4 (đường dẫn REST `/api/...` → Edge Function `match-history/link|unlink|sync`), và §7 rủi ro #3 (cửa sổ). §1–§2 (schema đã apply 0003) và §5 (công thức `profile_stats`) vẫn là nền tảng.
> **Phạm vi đợt này: chỉ Case 2.** Case 1 (10/10 Hero ID) và 3 view lịch sử giải được tách thành issue riêng.
> Trạng thái: migration mới + Edge Function đã code và test local PASS; **chưa apply Prod, chưa deploy, chờ Owner duyệt SQL + kết quả test**.

### 9.1 Hai luồng độc lập sau khi Host xác nhận

Host/BTC chọn đội thắng, bấm **Xác nhận** → chạy hai luồng **độc lập**, không chặn nhau:

1. **Vận hành**: lưu kết quả Host, cập nhật tỉ số BO3/5/7, reset với BO1, cập nhật bracket nếu là giải (luật hiện có của `report_series_result` / `command_competition_room`, **không đổi**).
2. **Thống kê**: chạy **ngầm (background)**; truy vấn provider **lần lượt theo UID đã liên kết của 10 người**, **bỏ qua UID `null`**, **dừng ngay khi tìm được** trận hợp lệ duy nhất (`matched`) hoặc khi cần duyệt (`needs_review`).

Edge Function `supabase/functions/match-history/` (path `match-history/link`, `match-history/unlink`, `match-history/sync`): xác thực JWT, kiểm quyền, gọi lại `link_game_uid`, `unlink_game_uid`, `sync_game`. **Quyền sync = Host phòng hoặc BTC giải** (cùng quy tắc uỷ quyền với `require_room_organizer`: `rooms.host_user_id = auth.uid()` hoặc `competition_tournaments.btc_id = auth.uid()` cho phòng giải; chặn phiên anonymous / không phải `authenticated`). FE gọi sync sau khi xác nhận kết quả thành công, không block Room, lỗi hiển thị nút "Thử lại đồng bộ".

### 9.2 Cửa sổ thời gian (chỉ ±10 phút)

- **Bỏ hoàn toàn cửa sổ ±30 phút** của 0003. Mọi ứng viên phải thoả `abs(start_time - series_games.started_at) <= 10 phút`.
- Ngoài ±10 phút → không phải ứng viên (`not_found` nếu không có ứng viên khác), giữ nguyên kết quả Host.

### 9.3 Case 1 — Host đã khai đủ Hero + Lane (tách issue riêng)

> **Chưa triển khai trong đợt này** (xem issue riêng). Chỉ ghi lại quyết định để không mất ngữ cảnh; nguồn map `game_hero_id` chưa có (`dim_heroes` trống, `series_hero_catalog` chỉ có tên tướng, `heroes.json` không có `game_hero_id`).

- Điều kiện: `game_type = 6`; **±10 phút quanh `started_at`**; **khớp 10/10 Hero ID theo từng đội**; đội thắng khớp Host.
- Kết quả: mapping **Team + Hero ID**; Match Detail đủ 10 người, Lane lấy từ API; Profile Statistics ghi cho tài khoản CustomAOV kể cả chưa liên kết / dùng UID khác; **account ảo Host thêm nhanh không cộng stats cá nhân**.

### 9.4 Case 2 — Host không khai / khai một phần Hero + Lane (đợt này)

**Điều kiện hợp lệ của một ứng viên (tất cả phải đúng):**
- `game_type = 6` (Đấu Tùy Chọn), `player_count = 10`, không phải bot/AI/warm battle, `match_id` chưa được link;
- `start_time` nằm trong **±10 phút quanh `series_games.started_at`** (không còn ±30 phút);
- đối chiếu cả 2 hướng xanh/đỏ, **đội thắng suy từ `win_camp` sau quy đổi màu phải khớp `series_games.winner` (Host)**;
- trong số 10 slot đã liên kết của ván: `hits >= 2` **và** `hits > wrong`, với `hits` = số UID/world_id khớp đúng phe provider, `wrong` = số UID/world_id khớp nhưng **sai phe**.

**Kết quả:**
- **Đúng 1 trận hợp lệ** → `matched`: `import_matches` + `game_match_links` + `game_context.sync_status='matched'`, dừng quét các UID còn lại.
- **Nhiều hơn 1 trận hợp lệ** → `needs_review`: **không import, không link**, `game_context.sync_status='needs_review'`, chờ người vận hành duyệt; dừng quét các UID còn lại.
- **UID khớp nhưng sai đội (wrong camp)**: ván vẫn có thể khớp Case 2 nếu `hits >= 2 && hits > wrong`, nhưng **UID sai đội không được cộng stats dù có xuất hiện trong `v_player_games`**: `v_player_games.team_match = false` và `profile_stats` lọc `team_match IS NOT FALSE`.
- **UID không khớp, chưa liên kết hoặc Guest**: không suy đoán danh tính, không cộng Profile Statistics; Match Detail hiện tên mặc định + thông số nếu có link.
- **Khai Hero/Lane một phần hoặc không khai (`series_games.assignments` rỗng)** → đi theo **Case 2**, không dùng Hero ID để định danh.

### 9.5 Quy tắc chung & retry

- Không tìm thấy ứng viên ở UID này → **truy vấn UID tiếp theo** (bỏ qua UID `null`); hết UID → `not_found`, giữ kết quả Host.
- **Retry có giới hạn**: `MAX_PROVIDER_RETRIES = 2` (tối đa 3 lần/UID), `PROVIDER_BACKOFF_MS = 150ms`. **Chỉ retry lỗi tạm thời** (timeout/408/5xx/network/`internal`/`9999`/rate-limit); **không retry** lỗi validation/auth/quyền. Hết retry mà mọi UID đều lỗi → `sync_status='error'`, ghi `last_error` + `attempts`, FE có nút retry; Host vẫn vào ván kế.
- **Retry không tạo dữ liệu trùng**: `game_match_links(game_id)` và `(match_id)` unique + `import_matches ... ON CONFLICT DO NOTHING`; gọi lại khi đã `matched` trả `matched`.
- **Không tự đổi kết quả Host đã xác nhận** (kể cả khi `result_conflict`: giữ cả hai, cảnh báo, tạm giữ stats theo §3.3/§5).
- **Không làm gián đoạn Room và Tournament** (sync chạy ngầm, lỗi không chặn Host sang ván kế, không sửa tỉ số/bracket).

### 9.6 Phạm vi Room & Tournament

**Room:** tạo phòng → tạo match (BO1) hoặc series (BO3/5/7) → đánh xong ván nào lưu lịch sử và thông số ván đó, giống trong game. Nguồn dữ liệu: `series_games`, `game_players`, `game_context`, `game_match_links`, `game_matches`, `game_match_players`, `game_match_equips`.

**Tournament:** tạo giải → ghép nhánh → tạo phòng từ nhánh đấu. Vẫn lưu **từng ván theo đội hình như phòng thường** (cùng bảng `game_*`, bối cảnh `game_context.mode='tournament'`, `tournament_id`, `node_id`). Đồng thời xem được lịch sử giải / các series / từng ván bằng bảng/view sẵn có (`competition_tournaments`, `competition_matches`, `room_series`, `series_games`, `competition_game_snapshots`, `game_match_links`, `game_matches`, `game_match_players`, `game_match_equips`, `read_game_detail_v2`, `v_player_games`).

3 projection `tournament_history`, `tournament_series`, `tournament_series_detail` **chưa có** trong `customAOV/db/migrations/` và **tách thành issue riêng**; theo nguyên tắc "ưu tiên dùng bảng/view sẵn có", chưa tạo bảng mới.

### 9.7 Điểm đã chốt & issue tách riêng

| Quyết định | Kết quả chốt |
| --- | --- |
| Quyền sync | Host phòng **và** BTC giải (`competition_tournaments.btc_id`), cùng `require_room_organizer`; có test người ngoài bị 403 |
| Cửa sổ | **Chỉ ±10 phút quanh `started_at`**, bỏ hoàn toàn ±30 phút |
| Phạm vi đợt này | **Chỉ Case 2** (`hits >= 2 && hits > wrong`, đội thắng khớp Host, nhiều trận → `needs_review`) |
| Khai Hero/Lane một phần | Đi Case 2 |
| UID sai đội | Không cộng stats, kể cả `v_player_games` và `profile_stats` |
| Retry | Tối đa 3 lần/UID, chỉ lỗi tạm thời, backoff 150ms |
| Migration | File mới `customAOV/db/migrations/20261224_01_game_match_history_case2.sql`; **không sửa 0003**, **DO NOT REPLAY 0003** |

**Tách issue riêng (chưa làm trong đợt này):**
1. **Case 1**: 10/10 Hero ID, stats cho user chưa link / UID khác, trừ account ảo; cần chốt nguồn map `game_hero_id` trước.
2. **3 view lịch sử giải**: `tournament_history`, `tournament_series`, `tournament_series_detail` (ưu tiên view, không nhân bản dữ liệu).

### 9.8 Đồng bộ phía server (job định kỳ) — thiết kế chờ duyệt, CHƯA apply/deploy

Bổ sung cho HUY-67/68 để xử lý các ván còn `pending`/`error` ngay cả khi không có JWT người dùng, **kể cả ván giải do BTC xác nhận** (`command_competition_room` → `competition_core_confirm` set `ended_at`/`confirmed_at`/`confirmed_by`, nên job chỉ lọc `confirmed_at IS NOT NULL AND winner IN ('a','b')`, không phân biệt `confirmed_by` hay `mode`).

- **SQL** `customAOV/db/migrations/20261224_02_match_history_sync_job.sql` + seed/test `customAOV/db/verification/huy67_sync_job_seed_test_rollback.sql` + harness PGlite `huy67_sync_job_pglite_harness.mjs` (local 13/13 PASS).
  - `match_history_sync_state` / `match_history_sync_runs`: lease + audit mỗi tick; `pg_advisory_xact_lock` + `FOR UPDATE OF c SKIP LOCKED` + `lease_until` → **không chạy trùng**.
  - `match_history_sync_claim_batch(p_limit 1..50, p_cooldown, p_max_attempts, p_lease)`: bỏ qua ván đã link, đã huỷ, chưa xác nhận, `not_found`/`needs_review`, `attempts >= MAX_ATTEMPTS = 6`; đánh dấu `checked_at = now()` khi claim.
  - `match_history_finish_attempt` / `match_history_finish_run`: chốt kết quả, cộng `attempts` khi provider lỗi trước RPC (`p_attempts_delta`), nhả lease trong `finally`. Vì `game_context.sync_status` có CHECK chỉ cho phép `pending/matched/not_found/needs_review/error`, khi hết lượt thử vẫn lưu `error` + `last_error = 'MAX_ATTEMPTS_EXHAUSTED: ...'`; job không claim lại (`attempts >= max`), Host/BTC vẫn sync thủ công được.
- **Xác thực job (không JWT người dùng, không key trong git):** `match_history_rotate_job_secret()` tạo 32 byte ngẫu nhiên qua `extensions.gen_random_bytes` lưu trong Supabase Vault (`vault.create_secret/update_secret`, chỉ `postgres`); `match_history_verify_job_secret(text)` so sánh constant-time từng byte với `vault.decrypted_secrets`, chỉ cấp `EXECUTE` cho `service_role`, **không trả secret**. Edge Function `POST /functions/v1/match-history/sync-tick` (deploy với `verify_jwt=false`) đọc header `x-match-history-job-secret` rồi gọi RPC xác thực; các route `link/unlink/sync` vẫn bắt buộc JWT qua `requireUser`.
- **Lịch (chỉ sau khi Owner duyệt bật extension):** `match_history_sync_cron_register(url)` đăng ký `pg_cron` `*/2 * * * *` gọi `pg_net.http_post` tới `/match-history/sync-tick`, đính kèm secret đọc trực tiếp từ `vault.decrypted_secrets` lúc chạy. Prod hiện có `supabase_vault 0.3.1`, `pg_cron 1.6.4`/`pg_net 0.20.4` **chưa bật** (`installed_version: null`).
- **Edge Function/tests:** `supabase/functions/_shared/match_history_sync_tick.ts`, route trong `supabase/functions/match-history/index.ts`, `sync_tick.test.ts` (local 27/27 PASS với `core.test.ts`).
- **Trạng thái:** chờ Owner duyệt; **chưa apply 20261224_02, chưa xoay secret, chưa bật extension, chưa deploy Edge Function, chưa merge**.
