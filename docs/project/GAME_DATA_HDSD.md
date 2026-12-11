# Hướng dẫn sử dụng các file JSON dữ liệu game

Cập nhật: 11/12/2026. Vì sao làm, quyết định và thiết kế: xem `GAME_DATA.md`. Đường dẫn trong tài liệu này tính từ `base-frontend-web/`.

## 1. Cần gì thì mở file nào

| Bạn muốn | Mở |
|---|---|
| Dùng dữ liệu trong code | `src/game-data/index.ts` (mục 3, 4) |
| Sửa tên, mô tả, vai trò, giá... | `game-data/overrides.json` (mục 5) |
| Thêm tướng hoặc cào lại khi game cập nhật | `game-data/raw/` và `game-data/hero-catalog.json` (mục 6) |
| Biết một ảnh lấy từ đâu | `game-data/images.json` |

**Ba điều phải nhớ**

1. **Không sửa tay file trong `src/game-data/`.** Script sinh ra chúng, chạy lại là mất chỗ sửa. Test sẽ báo lỗi.
2. **Không import tĩnh `src/game-data`** vào trang. Dùng `React.lazy` hoặc `import()`, nếu không trang chủ phải tải cả dữ liệu tướng.
3. **Lưu vào database thì lưu mã, không lưu cả mục.** Tướng lưu `catalogName`, các loại khác lưu `id`.

## 2. Có những file nào

```
game-data/raw/*.json        ─┐
game-data/overrides.json     ├─► scripts/game-data/build.mjs ─► src/game-data/*.json ─► index.ts ─► giao diện
game-data/hero-catalog.json ─┘                               └► game-data/images.json ─► tải ảnh (G2)
```

| File | Nội dung | Sửa tay? |
|---|---|---|
| `game-data/raw/all_heroes_skills.json` | Tướng và chiêu, cào từ Garena | Chỉ ghi đè khi cào lại |
| `game-data/raw/all_equipment.json` | Trang bị | Chỉ ghi đè khi cào lại |
| `game-data/raw/all_runes.json` | Ngọc | Chỉ ghi đè khi cào lại |
| `game-data/raw/all_talents.json` | Phép bổ trợ | Chỉ ghi đè khi cào lại |
| `game-data/raw/all_enchantments.json` | Phù hiệu | Chỉ ghi đè khi cào lại |
| `game-data/overrides.json` | Mọi chỗ sửa so với file thô | **Có** |
| `game-data/hero-catalog.json` | 129 tên tướng, chép từ bảng `series_hero_catalog` | Có, khi database thêm tướng |
| `game-data/images.json` | Đường dẫn ảnh → link gốc | Không, script sinh ra |
| `src/game-data/*.json` (6 file) | Dữ liệu sạch cho giao diện | Không, script sinh ra |

## 3. Sáu file dữ liệu sạch

Mọi mục đều có `id` (không dấu, gạch ngang), `name` và `image` (đặt thẳng vào `<img src>`). Ảnh thật có sau task G2.

### `heroes.json`: 130 tướng

```json
{ "id": "telannas", "name": "Tel'Annas", "catalogName": "Tel'Annas", "role": "Xạ thủ", "image": "/game-data/heroes/telannas.webp" }
```

| Trường | Nghĩa |
|---|---|
| `catalogName` | Tên trong database, dùng để nối với ván đấu. `null` là tướng chưa có trong database (hiện chỉ có Evita) |
| `role` | `Đỡ đòn`, `Đấu sĩ`, `Sát thủ`, `Pháp sư`, `Xạ thủ` hoặc `Trợ thủ` |

### `hero-skills.json`: 4 chiêu của mỗi tướng

Là một object, khóa là `id` của tướng. Nên lấy qua `loadHero()` thay vì đọc trực tiếp.

```json
"airi": [{ "id": "airi-1", "type": "Nội tại", "name": "Sắc lẻm", "image": "/game-data/skills/airi-1.webp", "description": "Mỗi đòn đánh thường…" }]
```

`type` theo thứ tự: `Nội tại`, `Chiêu 1`, `Chiêu 2`, `Chiêu cuối`.

### `items.json`: 112 trang bị

```json
{ "id": "guom-loki", "name": "Gươm Loki", "group": "Đi rừng", "tier": 3, "price": 2000, "image": "…",
  "description": "+150 Công phép\n+5% Giảm hồi chiêu\nNội tại duy nhất – Lùng diệt: Bản thân hoặc…" }
```

| Trường | Nghĩa |
|---|---|
| `group` | `Công`, `Phép`, `Thủ`, `Tốc độ`, `Đi rừng` hoặc `Trợ thủ` |
| `tier` | Cấp 1, 2, 3 |
| `price` | Giá vàng |
| `description` | Nhiều dòng, ngăn bằng `\n`. Dòng bắt đầu bằng `+` là chỉ số, còn lại là hiệu ứng |

### `runes.json`: 90 ngọc

```json
{ "id": "do-iii-cong-vat-ly-hut-mau", "name": "Đỏ III Công vật lý/Hút máu", "color": "do", "tier": 3, "image": "…", "description": "Công vật lý +2.5\nHút máu +0.5%" }
```

`color` là `do`, `tim`, `xanh`. `description` mỗi dòng một chỉ số. `id` sinh từ tên, nên đổi tên ngọc là đổi `id`.

### `spells.json`: 9 phép bổ trợ

```json
{ "id": "toc-bien", "name": "Tốc biến", "cooldown": 120, "image": "…", "description": "Dịch chuyển trong 1 khoảng cách…" }
```

`cooldown` là hồi chiêu, tính bằng giây.

### `badges.json`: 31 phù hiệu

```json
{ "id": "tuong-phan", "name": "Tương phản", "effect": "Tăng sát thương", "branch": "Tháp quang minh", "tier": 1, "image": "…", "description": "…" }
```

`branch` là nhánh (Thành khởi nguyên, Tháp quang minh, Vực hỗn mang, Rừng nguyên sinh), `tier` là bậc, `effect` là công dụng ngắn.

## 4. Dùng trong code

`src/game-data/index.ts` có sẵn kiểu dữ liệu và các hàm:

| Hàm | Trả về |
|---|---|
| `HEROES` | Danh sách 130 tướng, không có chiêu |
| `heroByCatalogName('Yorn')` | Một tướng, theo tên trong database. Không có thì `undefined` |
| `await loadHero('yorn')` | Một tướng kèm 4 chiêu, theo `id` |
| `await loadItems()`, `loadRunes()`, `loadSpells()`, `loadBadges()` | Cả danh sách từng loại |

**Ảnh tướng cạnh tên người chơi.** Tướng không có trong dữ liệu thì không hiện ảnh, không được báo lỗi.

```tsx
// src/components/domain/game/HeroAvatar.tsx
import { heroByCatalogName } from '../../../game-data'

export default function HeroAvatar({ name }: { name: string }) {
  const hero = heroByCatalogName(name)
  return hero ? <img src={hero.image} alt="" width={32} height={32} loading="lazy" /> : null
}
```

```tsx
// nơi dùng
const HeroAvatar = lazy(() => import('../game/HeroAvatar'))

<Suspense fallback={null}><HeroAvatar name={assignment.hero} /></Suspense>
```

**Lịch sử đấu.** Ai chơi tướng nào nằm ở Supabase; ảnh và vai trò lấy ở đây.

```ts
const { heroByCatalogName } = await import('../game-data')
const detail = await detailGameV2(gameId)                       // src/api/roomModes.ts
const rows = detail.roster.players.map(player => {
  const hero = detail.game.assignments.find(a => a.member_id === player.member_id)?.hero
  return { name: player.display_name, hero: hero ? heroByCatalogName(hero) : undefined }
})
```

**Danh sách mã trang bị → trang bị.** Hiện database chưa lưu trang bị; khi có thì lưu `id`.

```ts
const { loadItems } = await import('../game-data')
const itemById = new Map((await loadItems()).map(item => [item.id, item]))
const build = ['guom-loki', 'giay-thuat-si'].flatMap(id => itemById.get(id) ?? [])
```

**Tách chỉ số và hiệu ứng của trang bị**

```ts
const lines = item.description.split('\n')
const stats = lines.filter(line => line.startsWith('+'))
const effects = lines.filter(line => !line.startsWith('+'))
```

## 5. Sửa dữ liệu

1. Sửa `game-data/overrides.json`.
2. Chạy `node scripts/game-data/build.mjs`.
3. Xem `git diff src/game-data` có đúng ý không, rồi chạy `npm.cmd test -- --run src/game-data`.

`overrides.json` có ba loại sửa:

| Phần | Dùng khi |
|---|---|
| `text` | Sửa lỗi gõ, áp dụng cho mọi loại: `["chữ sai", "chữ đúng"]` |
| `heroes`, `items`, `runes`, `spells`, `badges` | Sửa một mục. Khóa là `id` trong **file thô** (ngọc có dấu `/`, phù hiệu dạng `badge1723-group1-skill1`) |
| `add` | Thêm mục Garena chưa có, viết theo kiểu file thô |

Ví dụ (dòng `//` chỉ để giải thích, không chép vào file):

```jsonc
// sửa vài trường của một mục; "note" để ghi nguồn, không xuất ra
"items": { "giap-cuong-no": { "note": "Owner chốt 11/12/2026", "tier": 3, "price": 1900 } }

// thay một đoạn trong mô tả (chữ cũ lấy từ file đã xuất ra)
"items": { "guom-loki": { "replace": [["chữ cũ", "chữ mới"]] } }

// sửa một chiêu: heroSkill-1 là nội tại, 2 và 3 là chiêu 1 và 2, 4 là chiêu cuối
"heroes": { "richter": { "skills": { "heroSkill-3": { "name": "Công thủ toàn diện" } } } }

// thêm trang bị mới
"add": { "items": [{ "id": "vo-anh-tien", "name": "Vô ảnh tiễn", "category": "Công", "tier": "Cấp 3",
  "price_gold": 2000, "icon_url": "https://…", "description": "+40 Công vật lý\n+20% Tốc đánh" }] }
```

Mô tả trang bị và ngọc được tự chỉnh về chuẩn. Mô tả chiêu, phép, phù hiệu ghi trong phần sửa từng mục thì giữ nguyên chữ bạn gõ, nên hãy viết theo bảng chuẩn ở mục 3 của `GAME_DATA.md`.

## 6. Khi game ra bản mới

1. Cào lại, ghi đè 5 file trong `game-data/raw/`, giữ nguyên tên file và tên trường. Chú ý chữ trong `<...>` dễ bị mất (xem `BUGS.md`).
2. Đọc thông báo cập nhật của Garena: trang học viện thường cập nhật chậm hơn game. Chỗ nào chưa đúng thì sửa bằng `overrides.json`.
3. Chạy `node scripts/game-data/build.mjs`. Có lỗi thì xem bảng dưới.
4. Có thêm mục mới thì sửa số lượng trong `src/game-data/gameData.test.ts`.
5. Có tướng mới: thêm vào bảng `series_hero_catalog` bằng migration trong repo `customAOV` trước, rồi thêm đúng tên đó vào `hero-catalog.json`.
6. Tải ảnh mới (task G2).

| Lỗi script báo | Cách xử lý |
|---|---|
| `items không có …` (hoặc loại khác) | Sai `id`, hoặc Garena đã bỏ mục đó. Sửa hoặc xóa phần sửa tương ứng |
| `không còn chữ nào khớp "…"` hoặc `… không còn chữ "…"` | Garena đã tự sửa lỗi đó. Xóa dòng sửa |
| `Trùng id trong …` | Garena đã thêm mục mà mình tự thêm. Xóa khỏi `add` |
| `mô tả không khớp tên` | Tên ngọc và chỉ số lệch nhau. Đối chiếu rồi sửa trong `runes` |
| `Chỉ số lạ: …` | Dòng chỉ số viết sai, hoặc chỉ số mới: thêm vào `ITEM_STATS` trong `scripts/game-data/normalize.mjs` |
| `vai trò lạ`, `Cấp lạ`, `Màu ngọc lạ`, `loại chiêu lạ` | File thô có giá trị mới. Sửa bằng `overrides.json` (vai trò), hoặc thêm vào đầu `build.mjs` |
| `Thiếu ảnh: …` | Mục đó chưa có link ảnh |
| `Tên trong series_hero_catalog không khớp đúng một tướng` | Tên trong `hero-catalog.json` khác tên tướng. Sửa `name` của tướng trong `heroes` |
| `File xuất ra đã cũ` (khi chạy test) | Quên chạy `build.mjs`, hoặc có người sửa tay `src/game-data/` |
