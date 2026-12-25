# Dữ liệu game: tướng, trang bị, ngọc, phép bổ trợ, phù hiệu

Cập nhật: 11/12/2026 · Đặc tả cho task G1–G7 trong `TASKS.md`. Đã xong G1.

Cách đọc, sửa các file JSON: `GAME_DATA_HDSD.md`.

**Tóm tắt:** Biến 5 file JSON Owner đã cào thành bộ dữ liệu sạch kèm ảnh nằm trong web. Dùng trước ở chỗ chọn tướng trong phòng, sau đó làm trang Bách khoa.

## 1. Thuật ngữ

| Gọi là | Nghĩa |
|---|---|
| **Dữ liệu game tĩnh** (static game data) | Thông tin chỉ đổi khi game cập nhật: tướng, chiêu, trang bị... Riot phát hành bộ tương tự cho Liên Minh, tên là Data Dragon. Garena không có bộ công khai nên phải cào. |
| **Quy trình xử lý dữ liệu** (data pipeline) | Script đọc file thô, sửa lỗi, tải ảnh, xuất file web dùng được. Game cập nhật thì chạy lại. |
| **Bách khoa** (wiki, codex) | Trang để người chơi tra cứu dữ liệu đó. |

## 2. Dữ liệu đang có

Bản gốc: `base-frontend-web/game-data/raw/` (chép từ `D:\CustomAOV\game-data-raw\`). Riêng tướng lấy bản `all_heroes_skills (1).json` cào ngày 11/12 vì mới hơn bản 19/11: thêm Evita, 65 tướng có chiêu thay đổi.

| Loại | Số lượng | Có gì | Nén gzip |
|---|---|---|---|
| Tướng | 130, mỗi tướng đủ 4 chiêu | ảnh, vai trò, tên, ảnh và mô tả chiêu | 68 KB |
| Trang bị | 114 | nhóm, cấp, giá vàng, mô tả | 11 KB |
| Ngọc | 88 (sau G1: 90) | màu, cấp, chỉ số | 4 KB |
| Phù hiệu | 31 | nhánh, bậc, mô tả | 2 KB |
| Phép bổ trợ | 9 | hồi chiêu, mô tả | 1 KB |

878 ảnh, đều ở `lienquan.garena.vn`. Đã kiểm tra 873 ảnh của bản cũ: tải được hết, tổng 24 MB. Đổi sang WebP 128px ước còn khoảng 4 MB.

**Không có trong dữ liệu:** đường đi của tướng, tỷ lệ thắng, cách lên đồ, bảng ngọc khuyên dùng, khắc chế, ảnh trang phục.

## 3. Lỗi phải xử lý ở G1

Không tự bịa nội dung. Chỗ nào không biết thì để trống, giao diện hiện `Chưa có mô tả`.

| Lỗi | Xử lý |
|---|---|
| 62 ngọc có `id` chứa dấu `/`, tướng Edras có `id` là `11596` | Tạo lại `id` dạng chữ thường và gạch ngang |
| Hai tướng cùng tên Flowborn | `flowborn` (Xạ thủ) ứng với `Flowborn`, `flowborn-2` (Pháp sư) ứng với `Flowborn Pháp Sư` trong database |
| 6 tên tướng dùng dấu `’`, database dùng `'` (Tel'Annas, D'Arcy, Kil'Groth, Azzen'Ka, Eland'orr, Y'bneth) | Thêm trường `catalogName` đúng như database; tên này đã lưu trong các ván cũ, không đổi được |
| Evita chưa có trong `series_hero_catalog` | Task G7 |
| Gildur, Grakk có vai trò `Khác` | Owner xác nhận vai trò, chưa có thì giữ `Khác` |
| Yue: chiêu 1 và chiêu 2 cùng mô tả | Owner đối chiếu trong game |
| Phù hiệu `Nhạy bén`, `Sinh tồn` bị dán nhầm mô tả của phù hiệu khác; `Tương phản` và `Thánh châu` bị tráo tên nhóm | Để trống mô tả sai, sửa tên nhóm |
| Ngọc: 2 viên thiếu mô tả; `Tím II Hút máu/Giáp phép` trùng chỉ số cấp III; `Xanh I Tốc đánh/Xuyên giáp phép` ghi "Xuyên giáp"; `Đỏ II Công phép/Xuyên giáp phép` dư dấu `%`; tím cấp III chỉ có 8 viên, các nhóm khác 10 | Owner đối chiếu trong game |
| Chữ: tên VIẾT HOA HẾT (ngọc đỏ cấp I, phép bổ trợ), `chí mạng1`, `vậy lý`, `Giám hồi chiêu`, `duy n hất` | Sửa thẳng |

**Kết quả G1:** đã xử lý hết bảng trên, không còn mục nào trống mô tả. Owner chốt vai trò, cấp trang bị; phần còn lại tra từ thông báo cập nhật của Garena và báo game. Nguồn từng chỗ ghi ở `note` trong `overrides.json`. Hai ngọc tím cấp III Garena thiếu đã thêm vào (tạm dùng ảnh viên cùng hình), nên có 90 ngọc.

**Cách viết chuẩn** (code ở `scripts/game-data/normalize.mjs`, test kiểm tra):

| Phần | Chuẩn |
|---|---|
| `id` | Không dấu, chữ thường, gạch ngang; chiêu là `airi-1` … `airi-4` |
| Tên | Viết hoa chữ đầu và tên riêng: `Long kiếm`, `Gươm Loki` |
| Chiêu | Loại: `Nội tại`, `Chiêu 1`, `Chiêu 2`, `Chiêu cuối` |
| Trang bị | Mỗi dòng một ý: `+60 Công vật lý`, `Nội tại duy nhất – Tên: mô tả.`, `Kích hoạt – Tên: mô tả.` |
| Ngọc | `Màu Cấp Chỉ số/Chỉ số`, tên chỉ số viết đủ (`Xanh I Máu tối đa/Giảm hồi chiêu`); mô tả theo đúng thứ tự trong tên |
| Phép bổ trợ | Hồi chiêu tách ra trường `cooldown`, tính bằng giây |
| Chữ | `3 giây`, `50 – 78`, `0.5`, `hóa`, `tỷ lệ`; cuối câu có dấu chấm |

Garena cập nhật trang chậm hơn game: bản 29/09/2026 có thêm vài mục chưa có trong dữ liệu, xem `Việc phát sinh` trong `TASKS.md`.

## 4. Quyết định

Owner chốt 11/12/2026.

| # | Việc | Quyết định |
|---|---|---|
| D1 | Dùng ảnh và nội dung game | Có. Đã sửa `PRD.md` (mục 3.2, 4, 9) |
| D2 | Ảnh để ở đâu | Trong repo (`public/game-data/`). Lấy thẳng link Garena thì nhanh nhưng họ đổi link là mất ảnh, và tốn băng thông của họ |
| D3 | Tên trên menu | `Bách khoa` |
| D4 | Thứ tự so với V2–V5 | G1 → G4 trước V2 |

**Rủi ro của D1, D2:** ảnh và chữ là của Garena. Không tìm thấy quy định riêng cho web của người hâm mộ; điều khoản chung chỉ cho dùng cá nhân và cấm sao chép nội dung ([điều khoản Garena](https://contentgarena-a.akamaihd.net/legal/tos/tos_vn.html), [Free Fire](https://cdn.vn.garenanow.com/web/ddt/legal/tos.html)). Repo `customaov-platform` đang công khai nên ảnh trong repo ai cũng tải được. Giảm rủi ro: không bán quảng cáo, giữ dòng "không liên kết với Garena" ở chân trang, ghi nguồn ở trang Bách khoa, gỡ khi bị yêu cầu.

## 5. Thiết kế

```mermaid
flowchart LR
    A[game-data/raw/*.json] --> C[scripts/game-data/build.mjs]
    B[game-data/overrides.json<br/>sửa tay] --> C
    K[game-data/hero-catalog.json<br/>chép từ database] --> C
    C --> D[src/game-data/*.json]
    C --> L[game-data/images.json<br/>ảnh nào lấy từ link nào]
    L --> E[scripts/game-data/images.mjs]
    E --> F[public/game-data/**/*.webp]
    D --> G[src/game-data/index.ts]
    F --> G
    G --> H[Chọn tướng trong phòng]
    G --> I[Trang Bách khoa]
```

- Đường dẫn trên tính từ `base-frontend-web/`. Không thêm thư viện, không thêm bảng database: dữ liệu chỉ đọc và giống nhau ở cả hai mode `mock`, `supabase`.
- **Sửa dữ liệu chỉ sửa `overrides.json`** rồi chạy `node scripts/game-data/build.mjs`, không sửa file thô hay file xuất ra. Test báo lỗi nếu quên chạy lại, hoặc nếu `overrides.json` sửa một chỗ không còn trong file thô.
- Tải nhẹ: danh sách tướng (id, tên, vai trò) nạp cùng lúc cần; mô tả chiêu và các loại khác nạp sau bằng `import()`. `App.tsx` không tách gói, nên component dùng `src/game-data` phải nạp qua `React.lazy`, không thì danh sách tướng vào luôn gói của trang chủ. Ảnh dùng `loading="lazy"`, có `width`, `height`.
- Đổi ảnh sang WebP bằng Chromium của Playwright có sẵn trong repo. Tải tối đa 4 ảnh một lúc, bỏ qua ảnh đã có.

```ts
interface HeroSummary { id: string; name: string; catalogName: string | null; role: HeroRole; image: string }
interface HeroSkill { id: string; type: 'Nội tại' | 'Chiêu 1' | 'Chiêu 2' | 'Chiêu cuối'; name: string; image: string; description: string | null }
interface HeroDetail extends HeroSummary { skills: HeroSkill[] }
interface Item { id: string; name: string; group: ItemGroup; tier: 1 | 2 | 3; price: number; image: string; description: string }
interface Rune { id: string; name: string; color: 'do' | 'tim' | 'xanh'; tier: 1 | 2 | 3; image: string; description: string }
interface Spell { id: string; name: string; cooldown: number | null; image: string; description: string | null }
interface Badge { id: string; name: string; effect: string; branch: string; tier: 1 | 2 | 3; image: string; description: string | null } // name: Tương phản, effect: Tăng sát thương
HEROES: HeroSummary[]
heroByCatalogName(name: string): HeroSummary | undefined
loadHero(id): Promise<HeroDetail | undefined>; loadItems(), loadRunes(), loadSpells(), loadBadges()
```

**Quy tắc quan trọng:** danh sách tướng chọn được trong phòng vẫn lấy từ `series_hero_catalog`. Dữ liệu game chỉ thêm ảnh và vai trò. Tướng không khớp tên thì hiện chữ như hiện nay, không lỗi. Giá trị gửi lên server vẫn là `catalogName`.

## 6. Màn hình

**Chọn tướng trong phòng (G3).** Hiện là 129 nút chữ, không tìm kiếm được.

```
Tướng
[ Tìm tướng…                    ]
[Tất cả][Đỡ đòn][Đấu sĩ][Sát thủ][Pháp sư][Xạ thủ][Trợ thủ]
┌────┐┌────┐┌────┐┌────┐
│ảnh ││ảnh ││ảnh ││ảnh │   4 cột ở 390px, 6 cột từ 640px
│Airi││Aya ││Enzo││Yan │
└────┘└────┘└────┘└────┘
```

- Tìm không dấu: gõ `dieu thuyen`, `telannas` đều ra.
- Tướng đồng đội đã chọn: mờ, không bấm được. Giữ bàn phím và `radiogroup` như hiện tại.
- Thẻ người chơi (G4): ảnh tướng 32px cạnh tên, ở lúc đang đấu, kết quả và chi tiết ván.

**Bách khoa (G5, G6).** Công khai, khách xem được.

| Đường dẫn | Nội dung |
|---|---|
| `/wiki` | Chuyển tới `/wiki/heroes` |
| `/wiki/heroes` | Lưới tướng, tìm kiếm, lọc vai trò |
| `/wiki/heroes/:id` | Ảnh, vai trò, 4 chiêu |
| `/wiki/items` | Lọc nhóm và cấp, xếp theo giá |
| `/wiki/runes` | Lọc màu và cấp |
| `/wiki/spells`, `/wiki/badges` | Danh sách; phù hiệu chia theo 4 nhánh |

- Thanh chuyển 5 mục dùng component `Tabs` hoặc `FilterChips` có sẵn. Bộ lọc nằm trên URL để chia sẻ được.
- Menu: mục phụ `Bách khoa` cạnh `Cộng đồng`; điện thoại vào từ chân trang (thanh đáy đã đủ 6 mục).
- Cuối trang: `Hình ảnh và nội dung game thuộc Garena. Dữ liệu cập nhật ngày …`

## 7. Tiêu chí nghiệm thu

1. Chạy lại script không có gì đổi thì file xuất ra giống hệt.
2. Đủ 130 tướng, 114 trang bị, 90 ngọc, 11 phép bổ trợ, 33 phù hiệu; mọi mục có ảnh; không trùng `id`.
3. Mọi tên trong `series_hero_catalog` khớp đúng một tướng.
4. Tổng ảnh dưới 6 MB. Mở trang chủ không tải dữ liệu game.
5. Trong phòng: chọn tướng, xếp tự động, nhập kết quả chạy như cũ ở cả hai mode; ván cũ hiện đúng ảnh.
6. Bách khoa: không tràn ngang ở 390/768/1280/1440, dùng được bằng bàn phím, không gọi ra `garena.vn`.

## 8. Ngoài phạm vi

Gợi ý lên đồ và bảng ngọc, tỷ lệ thắng, khắc chế, cấm chọn tướng, trang phục, "tướng hay chơi" ở hồ sơ, xếp tướng tự động theo vai trò. Các mục này cần thêm dữ liệu hoặc quyết định riêng.
