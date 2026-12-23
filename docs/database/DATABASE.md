# Database (Supabase)

Tài liệu này mô tả schema database **thực tế** đang chạy trên Supabase project của customAOV (snapshot từ MCP Supabase, 21/12/2026). Số `rows` ghi tại thời điểm chụp, có thể thay đổi theo dữ liệu mới; cấu trúc cột/ràng buộc là phần cần dùng làm nguồn sự thật.

> **HUY-65 (đã apply prod 2026-12-22):** migration database/migrations/0003_game-match-history-v1.sql đã chạy xanh trên PGlite và đã được apply lên Supabase production mbgiwrocfacxianindfp qua Supabase MCP pply_migration (name: game_match_history_v1). **Prod chưa có lịch sử Drizzle/Supabase migration** (list_migrations rỗng; không có bảng lịch sử app migration trong public), nên lần apply này được ghi nhận thủ công tại đây (không chạy db:migrate). Trước khi apply đã có backup đầy đủ ngoài repo: D:\DH\LIQI\New folder\customaov-backups\prod-mbgiwrocfacxianindfp-2026-12-22-pre0003 (schema + data 45/45 bảng, row counts khớp; game_players=560, series_games=56, game_profiles=47, rooms=60, room_members=543). Rollback-test (1 transaction, lock_timeout 5s, tạo ván + thêm người chơi để kiểm tra 2 trigger, ROLLBACK) đã PASS trước khi apply. Sau apply: row counts không đổi, backfill game_profiles.world_id=1011 áp dụng cho 2 UID thiếu world, anon/authenticated không đọc được game_matches (chỉ service_role), dim_lanes đọc công khai. Migration có guard 	o_regclass/to_regprocedure, không DROP bảng legacy.

## Project

| Thuộc tính | Giá trị |
|---|---|
| Project name | `customAOV's Project` |
| Project ref / ID | `mbgiwrocfacxianindfp` |
| API URL | `https://mbgiwrocfacxianindfp.supabase.co` |
| Region | `ap-northeast-1` |
| Status | `ACTIVE_HEALTHY` |
| Postgres | 17 (`17.11.0.003`, engine 17, GA) |
| Schema chính | `public` |
| RLS | Bật trên **tất cả** bảng `public` (45/45) |
| Migrations (`supabase_migrations`) | Không có bản ghi (rỗng). `0003_game-match-history-v1` đã apply thủ công qua Supabase MCP ngày 2026-12-22; prod chưa có lịch sử Drizzle. |

> Ghi chú: `list_migrations` trả về rỗng và prod không có bảng lịch sử migration app/drizzle trong `public` (chỉ có `auth.schema_migrations`, `realtime.schema_migrations`, `storage.migrations`). Schema prod tồn tại nhưng lịch sử migration 0000–0002 không khớp repo. Migration 0003 được apply thủ công qua Supabase MCP (không chạy `db:migrate`). **Từ 2026-12-23, source-of-truth migration/schema DB vận hành là repo `D:\DH\LIQI\customAOV` (`db/migrations/`)**; repo `customaov-platform` không thêm migration mới (chỉ giữ lịch sử 0003). Khi thay đổi schema tiếp theo, tạo migration ở customAOV theo quy trình repo đó và ghi quyết định vào `docs/orchestration/DECISIONS.md`.

## Extensions đang cài (installed)

| Extension | Schema | Version | Mục đích |
|---|---|---:|---|
| `plpgsql` | `pg_catalog` | 1.0 | PL/pgSQL procedural language |
| `pg_stat_statements` | `extensions` | 1.11 | Theo dõi thống kê query |
| `pgcrypto` | `extensions` | 1.3 | Hàm crypto |
| `uuid-ossp` | `extensions` | 1.1 | Sinh UUID |
| `supabase_vault` | `vault` | 0.3.1 | Supabase Vault |

Các extension khác có sẵn nhưng chưa cài (available) không liệt kê ở đây.

## Tổng quan theo domain

| Domain | Bảng | Ghi chú |
|---|---|---|
| Auth/Profile | `profiles`, `game_profiles`, `platform_role_audit` | `profiles` nối `auth.users`; `game_profiles` là hồ sơ in-game |
| Match history (AOV) – legacy | `dim_heroes`, `dim_items`, `matches`, `match_details` | Dữ liệu trận/chi tiết trận cũ (hiện chưa có rows match); giữ nguyên |
| Match history v1.0 (HUY-65) | `dim_lanes`, `game_matches`, `game_match_players`, `game_match_equips`, `game_context`, `game_match_links` + view `v_player_games` | Bảng trận provider, bối cảnh ván, liên kết 1 ván ↔ 1 trận (đã apply prod 2026-12-22; ledger ở `D:\DH\LIQI\customAOV`) |
| Room / Custom game | `rooms`, `room_members`, `room_queue_entries`, `room_current_players`, `room_series`, `series_players`, `series_games`, `game_result_revisions`, `game_roster_snapshots`, `game_players`, `room_game_preparations`, `room_command_receipts`, `room_modes_release`, `admin_game_corrections`, `game_lobby_codes`, `series_hero_catalog` | Luồng phòng, queue, series/game, roster snapshot, kết quả, lobby code |
| Community | `communities`, `community_members`, `community_requests`, `community_invites`, `community_posts`, `community_post_likes`, `community_comments`, `community_post_reports`, `community_events`, `community_rsvps`, `community_command_receipts` | Cộng đồng, bài viết, event, RSVP |
| Competition / Tournament | `competition_teams`, `competition_team_members`, `competition_team_requests`, `competition_tournaments`, `competition_registrations`, `competition_matches`, `competition_achievements`, `competition_receipts`, `competition_lineups`, `competition_tie_orders`, `competition_game_snapshots` | Đội, giải đấu, đăng ký, bracket/match, lineup |

## Quan hệ chính (tóm tắt)

```text
auth.users
  ├─< profiles.id
  │    ├─< game_profiles.user_id
  │    ├─< matches.organizer_id
  │    └─< (indirect) match_details.game_profile_id -> game_profiles
  ├─< rooms.host_user_id
  ├─< room_members.user_id
  ├─< communities.owner_id
  ├─< community_* (actor/author/user refs)
  └─< competition_* (captain/btc/actor refs)

rooms
  ├─< room_members
  ├─< room_queue_entries (room_id, member_id -> room_members)
  ├─< room_current_players
  ├─< room_series
  │    ├─< series_players
  │    ├─< series_games
  │    │    ├─< game_result_revisions
  │    │    ├─< game_roster_snapshots
  │    │    │    └─< game_players
  │    │    ├─< game_lobby_codes
  │    │    └─< admin_game_corrections
  │    └─< room_game_preparations
  ├─< room_command_receipts
  ├─< room_game_preparations
  └─<> community_events / competition_matches (room link)

communities
  ├─< community_members / requests / invites / posts / events / command_receipts
  ├─< community_posts -> post_likes / comments / post_reports
  ├─< community_events -> community_rsvps
  ├─< competition_teams / competition_tournaments / competition_team_requests
  └─< competition_registrations/matches/...

competition_tournaments
  ├─< competition_registrations
  ├─< competition_matches (PK: tournament_id, node_id)
  ├─< competition_achievements
  └─< competition_tie_orders
```

## Chi tiết bảng

Ký hiệu cột: `PK` = primary key, `UQ` = unique, `NN` = not null, `FK ->` = foreign key, `CHK` = check, `DEF` = default.

### 1) Auth / Profile

#### `public.profiles` (rows: 27)
- PK: `id`
- Cột:
  - `id` uuid NN, FK -> `auth.users.id`
  - `role` text NULL, DEF `'player'`, CHK `player|organizer|admin`
  - `display_name` text NULL
  - `avatar_url` text NULL
  - `bio` text NULL
  - `created_at` timestamptz NULL, DEF `now()`
  - `role_approved_at` timestamptz NULL
- Được tham chiếu bởi: `matches.organizer_id`, `game_profiles.user_id`.

#### `public.game_profiles` (rows: 27)
- PK: `id`
- Cột:
  - `id` uuid NN, DEF `gen_random_uuid()`
  - `user_id` uuid NN, UQ, FK -> `profiles.id`
  - `ingame_name` text NN
  - `game_uid` text NULL
  - `current_tier` text NULL
  - `current_rank` text NULL
  - `main_roles` text[] NULL, DEF `'{}'::text[]`
  - `system_mmr` int4 NULL, DEF `1000`
  - `created_at` timestamptz NULL, DEF `now()`
  - `uid_changed_at` timestamptz NULL
  - `uid_change_available_at` timestamptz NULL
  - **HUY-65**: `world_id` int4 NULL; unique index `(coalesce(world_id, 0), game_uid)` WHERE `game_uid IS NOT NULL`; backfill `world_id = 1011` cho row có UID mà thiếu world.
- Được tham chiếu bởi: `match_details.game_profile_id`.

#### `public.platform_role_audit` (rows: 2)
- PK: `id` (bigint identity ALWAYS)
- Cột:
  - `id` bigint NN
  - `target_user_id` uuid NN, FK -> `auth.users.id`
  - `old_role` text NULL
  - `new_role` text NN
  - `operator_reference` text NN, CHK không rỗng
  - `execution_session` name NN
  - `execution_role` name NN
  - `jwt_role` text NULL
  - `reason` text NN, CHK không rỗng
  - `changed_at` timestamptz NN, DEF `statement_timestamp()`

### 2) Match history

#### `public.dim_heroes` (rows: 0)
- PK: `hero_id` (int4, seq `dim_heroes_hero_id_seq`)
- Cột: `hero_id`, `hero_name` text NN UQ, `primary_role` text NN.
- **HUY-65** (thêm cột, không xoá cột cũ): `game_hero_id` int4 NULL + unique partial index, `slug` text NULL, `avatar_url` text NULL, `roles` text[] NN DEF `'{}'`, `skins_count` int4 NULL.
- Được tham chiếu bởi: `match_details.hero_id`, `game_match_players.hero_id` (sau HUY-65).

#### `public.dim_items` (rows: 0)
- PK: `item_id` (int4, seq `dim_items_item_id_seq`)
- Cột: `item_id`, `item_name` text NN UQ, `tier` int4 NULL DEF `3`.
- **HUY-65** (thêm cột, không xoá cột cũ): `game_item_id` int4 NULL + unique partial index, `slug` text NULL, `icon_url` text NULL, `category` text NULL, `price_gold` int4 NULL.

#### `public.matches` (rows: 0)
- PK: `match_id` (uuid, DEF `gen_random_uuid()`)
- Cột:
  - `match_id` uuid NN
  - `organizer_id` uuid NULL, FK -> `profiles.id`
  - `match_type` text NULL, DEF `'casual'`, CHK `casual|competitive|tournament`
  - `duration_sec` int4 NULL
  - `blue_team_score` int4 NULL, DEF `0`
  - `red_team_score` int4 NULL, DEF `0`
  - `winner_team` text NULL, CHK `blue|red`
  - `played_at` timestamptz NULL, DEF `now()`
- Được tham chiếu bởi: `match_details.match_id`.

#### `public.match_details` (rows: 0)
- PK: `detail_id` (uuid, DEF `gen_random_uuid()`)
- Cột:
  - `detail_id` uuid NN
  - `match_id` uuid NN, FK -> `matches.match_id`
  - `game_profile_id` uuid NULL, FK -> `game_profiles.id`
  - `hero_id` int4 NULL, FK -> `dim_heroes.hero_id`
  - `team_side` text NN, CHK `blue|red`
  - `lane` text NULL
  - `match_score` numeric NULL
  - `is_mvp` bool NULL, DEF `false`
  - `kills/deaths/assists` int4 NULL, DEF `0`
  - `gold_earned` int4 NULL, DEF `0`
  - `dmg_dealt` int4 NULL, DEF `0`
  - `dmg_dealt_pct` numeric NULL
  - `dmg_taken` int4 NULL, DEF `0`
  - `dmg_taken_pct` numeric NULL
  - `combat_join_pct` numeric NULL
  - `items_build` jsonb NULL, DEF `'[]'::jsonb`

### 2b) Match history v1.0 (HUY-65 - đã apply prod 2026-12-22)

Migration: `database/migrations/0003_game-match-history-v1.sql` (đã apply prod `mbgiwrocfacxianindfp` qua Supabase MCP `apply_migration`, 2026-12-22). Các block phụ thuộc bảng Supabase được bọc `to_regclass/to_regprocedure` nên an toàn với dữ liệu hiện có. Mọi bảng mới đều `ENABLE ROW LEVEL SECURITY`; `anon`/`authenticated` bị `REVOKE ALL`, chỉ `service_role` có quyền (ngoại lệ `dim_lanes` cho đọc công khai).

#### `public.dim_lanes`
- PK: `id` smallint; `name` text NN. Seed: 1 Caesar, 2 AD, 3 Giữa, 4 Trợ thủ, 5 Rừng.

#### `public.game_matches`
- PK: `match_id` text. `provider` text NN DEF `'aov'`, `world_id` int4, `desk_id`/`desk_seq` int8, `game_type` int4, `game_type_name` text, `map_id`/`map_type` int4, `start_time` timestamptz NN, `duration_sec` int4 NN, `win_camp` smallint NN CHK `1|2`, `is_bot_match`/`is_ai_mode`/`is_warm_battle` bool NN DEF false, `player_count` smallint, `imported_at` timestamptz NN DEF `now()`.
- Chỉ import trận `game_type = 6` (Đấu Tùy Chọn 5v5).

#### `public.game_match_players`
- PK: `(match_id, uid)`; FK `match_id -> game_matches(match_id)` ON DELETE CASCADE; `uid` text NN, `world_id` int4 NN, `name` text NN, `camp` smallint CHK `1|2`, `win` bool NN, `result` generated (`WIN`/`LOSS`).
- Thông số: `hero_id` (FK `dim_heroes.game_hero_id`, deferrable), `hero_name`, `skin_id`, `hero_level`, `player_level`, `lane` (FK `dim_lanes.id`), `kill/death/assist/gold`, `damage_to_hero/damage_taken_from_hero/damage_to_turret`, `mvp`, `is_mvp`, `mvp_score`, `mvp_score_raw`, `badges` text[], `rongyu_flag`.
- Index: `(uid, world_id)`, `(match_id, camp)`.

#### `public.game_match_equips`
- PK: `(match_id, uid, slot)`; FK composite -> `game_match_players`; `item_id` FK `dim_items.game_item_id` (deferrable), `count` smallint NN > 0.

#### `public.game_context`
- PK: `game_id` uuid (FK `series_games.id` ON DELETE CASCADE). `room_id`, `series_id` uuid NN; `best_of` int4; `mode` text NN CHK `fun|tryhard|tournament|unspecified`; `community_id`, `tournament_id`, `node_id`, `team_a_id`, `team_b_id`; `sync_status` text NN DEF `pending` CHK `pending|matched|not_found|needs_review|error`; `uid_hits` smallint; `attempts` int4 NN DEF 0; `checked_at`, `last_error`.
- Trigger `series_games_context`: chụp bối cảnh lúc INSERT `series_games` (ưu tiên `mode='tournament'` nếu room có `competition_tournament_id`, else `coalesce(play_style,'unspecified')`).

#### `public.game_match_links`
- PK: `game_id` uuid (FK `series_games.id`); `match_id` text NN UQ FK `game_matches`; `blue_team` text NN CHK `a|b`; `manual` bool NN DEF false; `linked_at` timestamptz NN DEF `now()`. Quan hệ 1 ván ↔ 1 trận.

#### View / hàm / trigger
- `v_player_games`: gộp `game_players` + `series_games` + `game_context` + link + chi tiết provider, có `won`, `result_conflict`, `color` và số liệu đồng đội (chỉ khi đủ 5 người).
- `profile_stats(p_user, p_modes, p_from, p_to, p_hero, p_lane, p_last, p_community, p_team, p_tournament, p_bo, p_color, p_won, p_mvp) -> jsonb`: `games`, `games_with_stats`, `record_rate`, `win_rate`, `results`, `overview` (KDA, share, per-minute, MVP,…). Bỏ qua trận `result_conflict`.
- `import_matches(jsonb) -> int`: lưu trận type 6 + 10 player + equips; idempotent theo `match_id`.
- `sync_game(p_game, p_payload, p_match_id, p_blue_team) -> text`: đối chiếu UID/world, cửa sổ **±30 phút**, `game_type=6`, `player_count=10`, không bot/AI/warm; `hits >= 3 && hits > wrong`; trả `matched|not_found|needs_review|skipped`.
- `link_game_uid(p_user, p_world, p_uid, p_name)`, `unlink_game_uid(p_user)`: đổi UID, giữ mốc chờ 15 ngày khi gỡ; `map_equip(p_game_id, p_slug)`.
- Trigger `game_players_uid`: snapshot `game_uid/world_id` từ `game_profiles` khi INSERT `game_players`.

### 3) Room / Custom game

#### `public.rooms` (rows: 55)
- PK: `id` (uuid, DEF `gen_random_uuid()`)
- Cột chính:
  - `host_user_id` uuid NN, FK -> `auth.users.id`
  - `invite_code` text NN UQ, CHK độ dài 12..128
  - `status` text NN, DEF `'open'`, CHK `open|closed`
  - `current_round_no` int4 NN, DEF `0`, CHK `>= 0`
  - `current_round_state` text NN, DEF `'idle'`, CHK `idle|preparing|active|ended`
  - `version` int8 NN, DEF `0`
  - `created_at` timestamptz NN, DEF `statement_timestamp()`
  - `closed_at` timestamptz NULL
  - `room_name` text NULL, CHK trim length 1..80
  - `best_of` int4 NULL, CHK `1|3|5|7`
  - `visibility` text NN, DEF `'private'`, CHK `public|private`
  - `play_style` text NULL, CHK `fun|tryhard`
  - `allocation_mode` text NULL, CHK `random|tier|rank`
  - `room_mode` text NULL, CHK `NORMAL|COMPETITIVE`
  - `lifecycle_contract_version` int2 NN, DEF `1`, CHK `1|2`
  - `phase_v2` text NULL, CHK `OPEN|PREPARING|IN_GAME|BETWEEN_GAMES|MATCH_COMPLETE|SERIES_COMPLETE|CLOSED`
- Liên kết community/competition:
  - `community_event_id` uuid NULL UQ, FK -> `community_events.id`
  - `competition_tournament_id` uuid NULL, FK -> `competition_tournaments.id`
  - `competition_node_id` text NULL
  - `competition_team_a_id` uuid NULL, FK -> `competition_teams.id`
  - `competition_team_b_id` uuid NULL, FK -> `competition_teams.id`
  - FK ghép `competition_room_match`: (`competition_tournament_id`,`competition_node_id`) -> `competition_matches(tournament_id,node_id)`

#### `public.room_members` (rows: 487)
- PK: `id`; có quan hệ composite được tham chiếu bởi `(room_id,id)`.
- Cột: `room_id` FK -> `rooms.id`, `user_id` NULL FK -> `auth.users.id`, `member_kind` (`account|guest`), `display_name` (trim 1..40), `status` (`active|left|kicked`, DEF `active`), `joined_at`, `left_at`.

#### `public.room_queue_entries` (rows: 533)
- PK: `id`; composite `(room_id,id)` được tham chiếu.
- Cột: `room_id`, `member_id` (composite FK -> `room_members(room_id,id)`), `queue_seq` bigint identity ALWAYS, `status` (`waiting|selected|played|removed`), `joined_at`, `selected_round_no`.

#### `public.room_current_players` (rows: 268)
- PK: `(room_id, member_id)`.
- Cột: `room_id` FK rooms, `round_no` > 0, `member_id` composite FK room_members, `queue_entry_id` composite FK room_queue_entries, `slot` 1..10, `ready_state` (`pending|ready|not_ready`), `team` NULL/`a|b`, `skill_mode` NULL/`random|tier|rank`, `skill_value`, `skill_score` numeric (0 < x < 100000), `preparation_id` FK -> `room_game_preparations.id`.

#### `public.room_series` (rows: 29)
- PK: `id`.
- Cột: `room_id` FK rooms, `round_no`, `best_of` (`1|3|5|7`), `blue_wins` DEF 0, `red_wins` DEF 0, `complete` bool DEF false, `rules_version` (`1|2`) DEF 1, `aborted` bool DEF false.

#### `public.series_players` (rows: 20)
- PK: `(series_id, member_id)`.
- Cột: `series_id` FK room_series, `member_id`, `display_name`, `slot` 1..10, `team` `a|b`.

#### `public.series_games` (rows: 51)
- PK: `id`.
- Cột: `series_id` FK room_series, `game_no` 1..99, `started_at`, `ended_at`, `source` DEF `'aov'`, `match_id` NULL (1..128), `winner` NULL `a|b`, `loser` generated (`a`<->`b`), `assignments` jsonb DEF `[]`, `assignment_mode` NULL `automatic|manual`, `auto_generated` bool DEF false, `confirmed_at`, `confirmed_by`, `cancelled_at`.

#### `public.game_result_revisions` (rows: 49)
- PK: `id` (bigint identity ALWAYS).
- Cột: `game_id` FK series_games, `match_id` NULL, `winner` `a|b`, `reporter` uuid, `reported_at` DEF `statement_timestamp()`, `provenance` DEF `'HOST_REPORTED'`, `verification` DEF `'UNVERIFIED'`.

#### `public.series_hero_catalog` (rows: 129)
- PK: `hero` (text). Danh mục hero dùng cho series/game.

#### `public.game_roster_snapshots` (rows: 51)
- PK: `game_id` (cũng FK -> `series_games.id`).
- Cột: `room_id` FK rooms, `snapshot_origin` (`legacy_series_backfill|legacy_start_capture|game_start_v2`), `source_version` 1|2 DEF 1, `captured_at`, `sealed` bool DEF false.

#### `public.game_players` (rows: 510)
- PK: `(game_id, member_id)`.
- Cột: `game_id` FK -> `game_roster_snapshots.game_id`, `member_id`, `display_name`, `slot` 1..10, `team` `a|b`, `skill_mode/value/score` snapshot.
- **HUY-65** (thêm cột): `game_uid` text NULL, `world_id` int4 NULL; index `(game_uid, world_id)` WHERE `game_uid IS NOT NULL`; trigger `game_players_uid` điền từ `game_profiles` lúc INSERT.

#### `public.room_game_preparations` (rows: 22)
- PK: `id`.
- Cột: `room_id` FK rooms, `series_id` NULL FK room_series, `completed_game_id` NULL FK series_games, `planned_game_no` 1..99, `revision` >=0, `state` (`draft|consumed|discarded`), `rotation` NULL (`keep|refresh|requeue`).

#### `public.room_command_receipts` (rows: 242)
- PK: `(room_id, command_id)`.
- Cột: `room_id` FK rooms, `command_id` uuid, `actor_id` uuid, `operation` text non-empty, `payload_hash` text length 64, `result_reference` jsonb, `created_at`.

#### `public.room_modes_release` (rows: 1)
- PK: `singleton` (bool DEF true, CHK singleton).
- Cột: `create_enabled` bool DEF false, `operate_enabled` bool DEF false, `results_locked` bool DEF false. (Cờ rollout cho room modes).

#### `public.admin_game_corrections` (rows: 0)
- PK: `case_id` (text length 3..200).
- Cột: `game_id` FK series_games, `old_match_id` NULL, `new_match_id` NN, `confirmed_winner` `a|b`, `reason` 10..2000, `database_operator` name, `execution_role` name, `corrected_at`, `transaction_id` int8, `backend_pid` int4, `consumed` bool DEF false.

#### `public.game_lobby_codes` (rows: 8)
- PK: `game_id` (FK -> series_games).
- Cột: `room_id` FK rooms, `code` (alnum 1..20), `updated_by` uuid, `updated_at`.

### 4) Community

#### `public.communities` (rows: 4)
- PK: `id`.
- Cột: `name` 1..80, `description` <=500, `rules` <=2000, `join_mode` (`open|approval|invite`), `moderated` bool, `owner_id` FK auth.users, `version` int DEF 0, `created_at`, `deleted_at` NULL.

#### `public.community_members` (rows: 41)
- PK: `(community_id, user_id)`.
- Cột: `community_id` FK communities, `user_id` FK auth.users, `role` (`owner|admin|member`), `tier` NULL 1..5, `joined_at`.

#### `public.community_requests` (rows: 5)
- PK: `id`.
- Cột: `community_id`, `user_id`, `status` (`pending|approved|rejected|cancelled`), `seq` identity, `created_at`, `decided_at`, `decided_by`.

#### `public.community_invites` (rows: 2)
- PK: `id`.
- Cột: `community_id`, `user_id`, `invited_by`, `status` (`pending|accepted|declined|revoked`), `created_at`, `decided_at`.

#### `public.community_posts` (rows: 9)
- PK: `id`.
- Cột: `community_id`, `author_id`, `body` 1..2000, `announcement` bool, `pinned` bool, `status` (`pending|published|hidden`), `created_at`, `deleted_at`.

#### `public.community_post_likes` (rows: 22)
- PK: `(post_id, user_id)`. FK -> posts/users.

#### `public.community_comments` (rows: 4)
- PK: `id`. Cột: `post_id`, `author_id`, `body` 1..500, `created_at`, `deleted_at`.

#### `public.community_post_reports` (rows: 2)
- PK: `(post_id, user_id)`. Cột: `reason` 1..200, `created_at`, `dismissed_at`.

#### `public.community_events` (rows: 15)
- PK: `id`.
- Cột: `community_id`, `name` 1..80, `starts_at`, `format` (`single|bo3|bo5|bo7`), `host_id` FK auth.users, `note` <=500, `recurring` bool, `cancelled_at`, `room_id` NULL UQ FK rooms, `previous_event_id` NULL UQ self-FK, `created_at`.

#### `public.community_rsvps` (rows: 117)
- PK: `(event_id, user_id)`.
- Cột: `kind` (`going|reserve`), `seq` identity, `created_at`.

#### `public.community_command_receipts` (rows: 159)
- PK: `(community_id, command_id)`.
- Cột: `actor_id`, `operation`, `payload_hash` length 64, `result` jsonb DEF `{}`, `created_at`.

### 5) Competition / Tournament

#### `public.competition_teams` (rows: 0)
- PK: `id`; có unique composite `(id, community_id)` để team_members ràng buộc cùng community.
- Cột: `community_id` FK communities, `name` trim 1..80, `logo` DEF `''`, `captain_id` FK auth.users, `version` bigint DEF 0, `deleted_at`, `created_at`.

#### `public.competition_team_members` (rows: 0)
- PK: `(team_id, account_id)`.
- Cột: `team_id`, `community_id`, `account_id`.
- FK: `(team_id,community_id)` -> `competition_teams(id,community_id)`; `account_id` -> `auth.users`; `(community_id,account_id)` -> `community_members(community_id,user_id)` (thành viên đội phải là member community).

#### `public.competition_team_requests` (rows: 0)
- PK: `id`.
- Cột: `community_id`, `requester_id`, `name`, `logo`, `status` (`pending|approved|rejected`), `team_id` NULL, `reviewer_id` NULL, `reason` NULL, timestamps.

#### `public.competition_tournaments` (rows: 1)
- PK: `id`.
- Cột chính: `community_id`, `btc_id` (organizer) FK auth.users, `name` 1..120, `description/rules/banner` text, `scope` (`INTERNAL|PUBLIC|INVITATION`), `format` (`SE|DE|GROUP_KNOCKOUT`), `state` (`DRAFT|REGISTRATION_OPEN|REGISTRATION_CLOSED|READY|IN_PROGRESS|COMPLETED`), `starts_at/ends_at/registration_ends_at` NULL, `invite_hash` NULL, `version` bigint, `graph_version` int, `points_per_win` NULL (1..1000000), `graph` jsonb, `placements` jsonb DEF `{}`, `locked_at`, `champion_team_id` FK teams, `created_at`, `completed_at`.

#### `public.competition_registrations` (rows: 0)
- PK: `id`.
- Cột: `tournament_id`, `team_id`, `status` (`pending|approved|rejected`), `team_name`, `team_logo`, `submitted_by`, `reviewer_id`, `reason`, `created_at`, `historical_roster` jsonb NULL.

#### `public.competition_matches` (rows: 0)
- PK: `(tournament_id, node_id)`.
- Cột: `graph_version`, `team_a/team_b` NULL FK teams, `best_of` 1|3|5|7, `scheduled_at`, `room_id` NULL UQ FK rooms, `series_id` NULL UQ FK room_series, `result_type` NULL (`PLAYED|FORFEIT|BYE`), `winner_id/loser_id` NULL, `score_a/score_b` >=0, `reason`, `finalized_at`, `actor_id`.
- Quan hệ ngược: `rooms.competition_room_match` tham chiếu composite tới bảng này.

#### `public.competition_achievements` (rows: 0)
- PK: `(tournament_id, account_id, kind)`.
- Cột: `kind` DEF `'CHAMPION'`, `team_id`, `tournament_name`, `team_name`, `earned_at`.

#### `public.competition_receipts` (rows: 2)
- PK: `(actor_id, command_id)`.
- Cột: `payload` jsonb, `result` jsonb, `created_at`.

#### `public.competition_lineups` (rows: 0)
- PK: `(room_id, account_id)`.
- Cột: `side` `a|b`, `slot` 1..5. FK -> `auth.users`, `rooms`.

#### `public.competition_tie_orders` (rows: 0)
- PK: `(tournament_id, group_no)`.
- Cột: `team_order` uuid[] (ARRAY), `actor_id` FK auth.users.

#### `public.competition_game_snapshots` (rows: 0)
- PK: `game_id` FK -> `game_roster_snapshots.game_id`.
- Cột: `players` jsonb (object có đúng 10 phần tử theo CHK).

## Ghi chú vận hành

- **Nguồn sự thật schema:** schema đang tồn tại trên Supabase remote; repo `database/migrations/` là nơi quản lý migration của dự án. Prod hiện **chưa có lịch sử Drizzle** (`list_migrations` rỗng), nên khi apply thủ công phải ghi nhận rõ trong doc này và giữ backup ngoài repo trước khi chạy.
- **RLS:** mọi bảng public đều bật RLS; khi thêm bảng/cột/policy mới phải kiểm tra policy và quyền truy cập.
- **Tên miền dữ liệu:** `matches/match_details` (match history/AOV) tách khỏi `series_games/game_*` (room/series runtime). Hai nhóm cùng nói về "trận" nhưng phục vụ mục đích khác.
- **Room lifecycle:** có cả trường v1 (`status/current_round_state`) và v2 (`lifecycle_contract_version/phase_v2`) — cần giữ tương thích khi refactor.
- **Idempotency/audit:** có các bảng receipt (`room_command_receipts`, `community_command_receipts`, `competition_receipts`) và audit/correction (`platform_role_audit`, `admin_game_corrections`, `game_result_revisions`).
- **Match History v1.0 (HUY-65):** đã apply migration `0003_game-match-history-v1.sql` lên prod `mbgiwrocfacxianindfp` ngày 2026-12-22 qua Supabase MCP `apply_migration` (name `game_match_history_v1`). Rollback-test đã PASS trước apply (1 transaction + `lock_timeout 5s` + tạo ván/thêm người chơi kiểm tra 2 trigger + ROLLBACK). Sau apply: `game_players=560`, `series_games=56`, `game_profiles=47` (không đổi), 2 UID thiếu world được backfill `world_id=1011`, anon/authenticated bị chặn đọc `game_matches` (service_role được). Prod chưa có lịch sử Drizzle.
