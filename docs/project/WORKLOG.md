# WORKLOG

Mục mới thêm lên đầu.

## 26/12/2026 · Claude (Opus 5.6) · HUY-156 Cộng đồng: thẻ kèo, lịch kèo, tổng kết sau trận

- Nhánh `feat/community-match-night` từ `origin/dev` 2c85833, chỉ sửa frontend. Theo mock v3 Owner chốt 26/12 (HUY-155).
- Tổng quan (`MatchCard.tsx`): mười chỗ bằng tranh tướng, đăng ký, dự bị, hủy ngay trên thẻ; phòng mở thì có nút Vào phòng; đấu xong thì hiện tỉ số, số ván thắng, thứ hạng tháng và nút đăng ký kèo kế tiếp.
- Lịch kèo, Đã đấu (`EventCard.tsx`): mười ô chân dung, thứ tự vào phòng chuyển vào phần mở rộng. Tin chia sẻ có số chỗ còn lại.
- `heroCards.ts` gán tướng theo đường chơi và thứ tự vào cộng đồng, chưa phải "tướng tủ" người chơi tự chọn. 38 ảnh ở `asset/heroes/cards`, mười ảnh khoảng 210 KB.
- Chủ phòng không còn nút Hủy đăng ký vì phòng luôn xếp chủ phòng vào chỗ số 1; đổi chủ phòng bằng Sửa kèo.
- Kiểm tra (Mock, Chrome): typecheck PASS; lint 0 lỗi, 2 warning cũ; vitest 1237 PASS; build mock và supabase PASS; `e2e-community.mjs` 115 mục PASS; 11 trạng thái ở 390/768/1280/1440 không tràn ngang, không cắt tên, tối đa một nút vàng.
- Chưa kiểm: điện thoại thật, Supabase thật, bản deploy.

## 25/12/2026 · Claude (Opus 5.6) · HUY-154 Video nền Murad Chí tôn thần kiếm

- Nhánh `feat/murad-video` từ `origin/dev` 8c2dd5c. Thêm `51-Murad-Chi-Ton-Than-Kiem`: 1080p 3,4 MB, 720p 1,3 MB cho điện thoại, ảnh khung đầu `.webp`. Thêm tên vào `src/platform/skins.ts`, hai test đếm video 14 → 15. Không đổi nền trang nào, không đổi SQL.
- Bản gốc 10 giây lặp không khớp (khung cuối nhắm mắt): hòa 1 giây cuối vào đầu, còn 9 giây. Đặt tiêu điểm riêng trong `FOCUS` (`skins.ts`) để điện thoại thấy mặt Murad; chạy lại typecheck, lint, build và 99 test liên quan, PASS.
- Kiểm tra (Mock, Chrome): typecheck PASS; lint 0 lỗi, 2 warning cũ; vitest 1217 PASS; build mock PASS; chọn video trong Super Admin, áp dụng cho trang Phòng, chạy ở 390/768/1440, không tràn ngang.
- Chưa kiểm: điện thoại thật, bản deploy.

## 25/12/2026 · Claude (Opus 5.6) và Antigravity Neon · HUY-139 Làm lại cửa sổ Trình chiếu

- Nhánh `suThyyy/stage-thien-quang` từ `origin/dev` e0084a6, gộp `hotfix_room_obs` của Hoàng. File: `base-frontend-web/src/presentation/` (cảnh mới ở `stage/`), `scripts/shot-stage.mjs`, `scripts/e2e-live-draft.mjs`.
- Năm cảnh mới: chờ và mở trận, đối đầu theo lane, bảng đội hình, kết quả, nhà vô địch. Mở trận dài tối đa 23 giây.
- Phím 1 = Chờ, 2 = Mở trận, 3 = Kết quả. Giữa hai ván "Mở trận" bị khóa, "Kết quả" mở lại được ván vừa xong. Tắt âm được nhớ.
- Cặp tranh nền chọn theo phòng và số ván (`stage/artPool.ts`, 11 tranh lạnh, 11 tranh nóng): ván sau khác ván trước, tải lại trang vẫn đúng cặp.
- `stage/faces.ts` ghi vị trí khuôn mặt của 53 tướng cho dải tranh hẹp. Thêm tướng mới mà mặt bị cắt thì bổ sung ở đây.
- Review chéo: Neon soi phần của Claude, báo 7 lỗi, sửa 6. Không sửa timer 40ms ngắt âm vì không ảnh hưởng người dùng.
- Kiểm tra (Mock, Edge): typecheck PASS; lint 0 lỗi, 2 warning cũ; vitest 1185 PASS; build PASS; `e2e-live-draft` `room`, `cup` PASS, `remote` PASS 6/6 lần; `shot-stage.mjs` đủ 9 cảnh. Lúc kiểm lộ thêm lỗi trắng trang phòng khi đóng cửa sổ, có sẵn trên `main`, đã sửa (xem `BUGS.md`).
- Đã lên `main` (PR #61 vào `dev`, #62 vào `main`), Vercel deploy xong.
- Chưa kiểm: OBS Studio, nghe âm thanh thật, Supabase thật.

## 25/12/2026 · Claude (Opus 5.6) · HUY-133 Chia đội nhanh: không mất dữ liệu, quay lại được đội hình

- Nhánh `fix/quick-team-recovery` từ `origin/dev` 66787f2, PR vào `dev`. File: `pages/QuickTeam.tsx`, `features/quick-team/session.ts` (mới), `arena.css` và test.
- Danh sách, cách chia, đội hình lưu trong `sessionStorage` của tab; ID phòng trong game không lưu. Giữ một đội hình ngay trước đó, nút `Đội hình trước` bấm qua bấm lại được. Thêm `Xem lại đội hình` ở màn danh sách. Nút vàng ở kết quả đổi từ `Chia lại` sang `Chia sẻ đội hình`.
- Tên dài xuống tối đa 2 dòng, cột không giãn. Dưới 1024px chọn Tier bằng bảng chọn như điện thoại. Bỏ thông báo sau khi dán đủ tên.
- Kiểm tra (Mock, Chrome): typecheck PASS; lint 0 lỗi, 2 warning cũ; vitest 1096 PASS; build mock PASS; script đi hết các ca bấm nhầm ở 390/768/1024/1280/1440 PASS, không tràn ngang, không lỗi console. Chưa thử Safari iPhone. `e2e-quick-team.mjs` vẫn cũ (HUY-111).

## 25/12/2026 · Claude (Opus 5.6) · HUY-134 Tối ưu hiệu năng và phân trang

- Nhánh `perf/web-performance` từ `origin/dev` a5f9ffa; backend nhánh `perf/room-discovery-page` trong `customAOV`. PR #59 và `customAOV` #35, migration 33 chưa apply.
- **Tải trang (HUY-135):** mỗi trang một gói JS; thiếu file cũ sau deploy thì tự tải lại một lần rồi mới báo lỗi (`PageBoundary.tsx`); `/assets/*` cache 1 năm; Tulen, Alice sang WebP; font WOFF2. Link có `#mục` chờ trang tải xong rồi mới cuộn.
- **Video (HUY-136):** 14 clip 720p trong `asset/skins-mobile/` cho màn hẹp hơn 768px hoặc thấp hơn 500px.
- **Polling (HUY-137):** phòng giải hỏi lại mỗi 4 giây, chỉ giãn ra 20 giây khi tab đã thật sự nhận tin realtime. Phòng thường chỉ tải lại lịch sử khi danh sách ván đổi.
- **Phân trang (HUY-138):** giải và cộng đồng 12, thành viên và bảng xếp hạng 20, bài viết 10 mục mỗi trang, chia ở trình duyệt. Phòng công khai chia ở máy chủ bằng `discover_rooms_page_v2` (migration 33), chưa có hàm này thì chạy như cũ.

| Thử | Trước → sau | Kết quả |
|---|---|---|
| Tách gói JS, font WOFF2 (chữ hiện, 390px, 4G chậm, CPU chậm 4 lần) | Trang chủ 3,9–4,3 → 2,9–3,1 giây | Giữ |
| Bỏ `zod` khỏi gói chính | JS 272 → 243 KB; trang chủ → 2,8 giây, Chia đội nhanh 4,0 → 2,45 giây | Giữ |
| `modulepreload` cho gói App | Trong mức dao động | Bỏ |
| Nhịp hỏi phòng giải khi không có thay đổi | 120 → 12 lượt gọi mỗi phút (người trong phòng), 48 (người xem) | Giữ |
| Danh sách 2.007 phòng (PostgreSQL tạm) | 591 KB, 33 ms → 15 KB, 5 ms mỗi trang | Giữ |

- Kiểm tra: typecheck PASS; lint 0 lỗi, 2 warning cũ; vitest 1.104 PASS; build production, mock và supabase (cấu hình giả) PASS; Chrome 13 trang ở 390/768/1280/1440 không tràn, không lỗi console. Backend 47 test và `test:rooms-page` PASS.
- Một lượt trước đó `broadcast/v2/control/integration.test.tsx` trượt 1 lần khi máy tải nặng; chạy riêng 3 lần và chạy lại cả nhóm đều qua.
- Chưa kiểm: Supabase thật nhiều người, bản deploy, video 720p trên điện thoại thật.

## 25/12/2026 · Claude (Opus 5.6) · HUY-132 Video nền 1080p

- Nhánh `feat/video-backgrounds-1080p` từ `origin/dev` ff94057. Thay 8 video 720p trong `asset/skins/05-Tranh-dong/` bằng bản 1080p của Owner, giữ tên file; thêm 6 video `45`–`50`. Không đổi trang nào dùng video nào, không đổi SQL.
- Nén bằng ffmpeg: H.264 CRF 23, trần 4.5 Mbps, bỏ tiếng, 3–7 MB mỗi video. Ảnh khung đầu `.webp` xuất lại ở 1920×1080.
- Lauriel Lạc thần không lặp khớp vì máy quay zoom dần: hòa 1 giây cuối vào đầu, còn 9 giây.
- Kiểm tra (Mock, Chrome): typecheck PASS; lint 0 lỗi, 2 warning cũ; vitest 872 PASS (chạy lại màn Super Admin sau khi sửa số video trong test); build mock PASS; `shot-video-backgrounds.mjs` PASS 60 lượt ở 390/768/1280/1440. Tương phản chữ phụ trên lớp tối 72% (tính trên điểm ảnh thu nhỏ): 99% diện tích đạt từ 4.57:1 ở cả 14 video. Chưa thử Safari iPhone.

## 25/12/2026 · Claude (Opus 5.6) · HUY-99 Bách khoa và Tier List kéo thả

- Nhánh `feat/wiki-tier-list` từ `origin/dev` 25c0961, chưa push. Code ở `src/pages/wiki/`, nạp bằng `React.lazy`. Không thêm thư viện, không đổi backend.
- Bách khoa: tướng và bộ chiêu, trang bị, ngọc, phù hiệu, phép bổ trợ; tìm không dấu, bộ lọc nằm trên URL.
- Tier List có hai bảng riêng, Tướng (`/wiki/tier-list`) và Trang bị (`/wiki/tier-list/items`, mặc định lọc cấp III): kéo thả bằng chuột, giữ để kéo trên cảm ứng, hoặc chọn nhiều tướng rồi chọn hàng (dùng được bằng bàn phím); sửa hàng, hoàn tác, tự lưu ở `localStorage`, tải PNG. Link chia sẻ chứa cả bảng trong phần `#`, không gửi lên máy chủ; mở link không ghi đè bảng đang có.
- Thêm 6 mục của bản 29/09/2026 mà trang học viện Garena chưa có, theo thông báo cập nhật và bản chỉnh 17/11/2026; giá hai trang bị (2040) lấy từ wiki Fandom vì Garena không ghi. Đã so tên trang bị và phép với hai nguồn khác, không còn thiếu.
- Menu: header từ 1024px, menu tài khoản, chân trang. Thanh dưới trên điện thoại giữ nguyên 4 mục.
- Kiểm tra (Mock, Edge): typecheck PASS; lint 0 lỗi, 2 warning cũ; vitest 872 PASS; build mock PASS, dữ liệu game không nằm trong gói trang chủ; `e2e-wiki.mjs` 105 PASS ở 390/768/1280/1440; `e2e-roles.mjs` 96 PASS (chạy khoảng 135 giây). Chưa thử trên điện thoại thật và chế độ Supabase.

## 25/12/2026 · Claude (Opus 5.6) · Super Admin gỡ ảnh đại diện vi phạm (HUY-125)

- Backend, migration `_30` (chưa apply): Super Admin đã xác thực hai lớp xóa được file trong kho `avatars`, trừ ảnh của Super Admin khác. RPC `remove_account_avatar` chỉ gỡ đúng ảnh đang xem, từ chối khi file chưa xóa, ghi nhật ký và báo lý do cho người bị gỡ.
- Web: nút "Gỡ ảnh đại diện" trong chi tiết tài khoản, chỉ hiện với ảnh tự tải. Bản mock có Phúc T dùng ảnh tự tải.
- Kiểm tra: 877 test web, 47 test backend, `test:avatars` và 506 kiểm tra Super Admin đạt; typecheck đạt, lint 0 lỗi (2 cảnh báo cũ), build mock và build chế độ Supabase đạt. Bấm thử bằng Chrome ở mock tại 390, 768, 1280, 1440. Chưa thử với Supabase thật.

## 25/12/2026 · Claude (Opus 5.6) · Tải avatar lên và thấy avatar của nhau (HUY-118)

- Backend, migration `_29` (chưa apply): kho ảnh `avatars` chỉ nhận JPEG tới 200 KB, mỗi người ghi và xóa trong thư mục của mình, tối đa 5 file. RPC `read_avatars` trả mã `avatar:` hoặc `upload:`, không trả link ngoài; tài khoản bị khóa thì ảnh tải lên bị ẩn.
- Web: `src/lib/squareImage.ts` cắt vuông 256px và bỏ dữ liệu ẩn của ảnh trước khi gửi. `src/api/avatars.ts` gộp các lượt hỏi avatar trên trang; RPC lỗi thì vẫn hiện ảnh mặc định. Hiện ở phòng, kết quả, giải, đội và danh sách thành viên cộng đồng. Bỏ ô dán link.
- Kiểm tra: 874 test web, 89 test contract, 47 test backend, test Postgres cho avatar và 506 kiểm tra Super Admin đạt; typecheck, lint 0 lỗi, build mock và build chế độ Supabase đạt. Bấm thử bằng Chrome ở mock: ảnh hỏng, ảnh 3000×1600, lưu. Chưa thử với Supabase thật.

## 25/12/2026 · Claude (Opus 5.6) · Chọn avatar: chibi hoặc tướng pixel (HUY-117)

- 40 avatar tướng kiểu pixel ở `src/brand/avatars/` (176 KB). `BRAND_AVATARS` trong `src/brand/defaults.ts` gộp với 40 chibi; ảnh mặc định lấy từ cả hai.
- `AvatarPicker` trong hộp Sửa hồ sơ. Contract `avatarUrl` nhận thêm mã `avatar:...`; adapter đổi mã thành link khi đọc. Bản mock giờ đổi ảnh thật tới khi tải lại trang.
- Kiểm tra: typecheck đạt, lint 0 lỗi (2 cảnh báo cũ), 870 test frontend và 89 test contract đạt, build mock đạt. Bấm thử bằng Chrome ở 390, 768, 1280, 1440: chọn, đổi bộ, phím mũi tên, lưu. Chưa thử Supabase thật.

## 25/12/2026 · Claude (Opus 5.6) · Bộ ảnh thương hiệu làm ảnh mặc định (HUY-112)

- Bộ pixel và chữ số áo đấu theo hướng Owner chọn, thay bộ tranh 3D. `src/brand/`: `cups/` 6 ảnh, `TeamCrest.tsx` dựng logo đội từ tên (4 dáng, 10 màu theo id) và `SideMark` cho hai bên.
- `Avatar` nhận `seed`, `Crest` nhận `team` hoặc `person`; ảnh lỗi thì lùi về ảnh mặc định, rồi chữ cái. Avatar mặc định vẫn là 40 chibi cũ (`asset/avatar/chi-*.jpg`): Owner loại 12 mặt pixel tự nghĩ ra.
- Trong phòng, khách nhận ảnh chưa ai dùng (`roomAvatars`); người có tài khoản giữ ảnh như ở hồ sơ, nên hai tài khoản vẫn có thể trùng.
- Kiểm tra: typecheck đạt, lint 0 lỗi (2 cảnh báo cũ), 868 test đạt, build mock đạt. Mở bằng Chrome ở 390, 768, 1280, 1440: phòng, Chia đội nhanh, đội, 3 giải không tràn ngang, không lỗi console; đã xem cảnh trình chiếu. Chưa xem cảnh OBS, chưa thử Supabase thật.

## 25/12/2026 · Claude (Opus 5.6) · HUY-98 Làm gọn header và thanh dưới

- Cùng nhánh `feat/video-backgrounds`, PR vào `dev`. Header còn 4 mục phẳng: Chia đội, Phòng, Giải đấu, Cộng đồng. Bỏ ô tìm kiếm (`SearchDialog`), menu "Thêm", mục Trang chủ và Bảng xếp hạng (chưa làm). Thanh dưới cùng 4 mục, Admin có thêm nút Tạo phòng ở giữa; Trang chủ vào bằng logo, Hồ sơ vào bằng avatar.
- Header trong suốt ở đầu trang, nền đặc khi cuộn. Giữ `searchAdapter` trong `src/api`, hiện không nơi nào dùng.
- Kiểm tra (Mock, Chrome): typecheck PASS; lint 0 lỗi, 2 warning cũ; vitest 862 PASS; build mock PASS; 4 vai × 23 cỡ từ 320 đến 1440 không chồng chữ, không tràn; chữ header thấp nhất 6.0:1 trên 8 video; `shot-video-backgrounds.mjs` PASS; build mode supabase (cấu hình giả) PASS. Chưa thử Safari iPhone.

## 25/12/2026 · Claude (Opus 5.6) · HUY-97 Nền các trang chạy video

- Nhánh `feat/video-backgrounds` từ `origin/dev` 5d5ba9b, PR vào `dev`. 8 video của Owner ở `asset/skins/05-Tranh-dong/`, mỗi video kèm ảnh khung đầu `.webp`. Theo góp ý của Owner: mỗi trang một video phủ kín màn hình, đứng yên sau nội dung (`PageArt.tsx`, `MotionArt.tsx`), bỏ banner nửa trang. Phòng, phòng giải, Chia đội nhanh lấy nền theo route ở `AppShell`. Thẻ trong danh sách, OBS và trang Super Admin không có video.
- Giảm chuyển động hoặc tiết kiệm dữ liệu: không tải video. Video lỗi: về ảnh tĩnh.
- Lớp tối 72% ở vùng nội dung để chữ phụ đạt 4.5:1 trên cả 8 video; cuộn xuống thì nền tối thêm (trình duyệt có `animation-timeline`).
- Đổi quy tắc cũ "mỗi vị trí một ảnh riêng" trong `PageHeader.test.tsx`: 8 video cho 19 vị trí nên có lặp, chỉ các trang chính là không lặp.
- Kiểm tra (Mock, Chrome): typecheck PASS; lint 0 lỗi, 2 warning cũ; vitest 862 PASS; build mock PASS; `scripts/shot-video-backgrounds.mjs` 15 trang ở 390/768/1280/1440 PASS. Chưa thử Safari iPhone.
- Super Admin → Giao diện → Nền từng trang: tách nhóm Video động và Ảnh tĩnh, khung xem trước chạy video. Không đổi SQL. Thử ở Mock: đổi nền trang Phòng, áp dụng, mở trang Phòng thấy video mới.

## 24/12/2026 · Claude + worker Opus 5.6, Neon · Quick Pick QP2–QP6

- Khai tướng và đường ngay trong phòng thường và phòng giải, tự lưu; OBS đọc thẳng từ phòng, có `Phát đội hình`, `Xem đội hình`, `Hiện game`, tự đổi cảnh theo thao tác của chủ phòng. Nhánh `feat/quick-pick`, PR #44 vào `dev`.
- Script mới `e2e-quick-pick.mjs`, `e2e-quick-pick-cup.mjs`; cập nhật `e2e-obs-v2.mjs`, `e2e-room-flow.mjs`.
- Kiểm tra (Mock, Edge): typecheck PASS; lint 0 lỗi, 2 warning cũ; vitest 843 PASS; build mock và supabase (cấu hình giả) PASS; `e2e-quick-pick` 6/6, `e2e-quick-pick-cup` 7/7, `e2e-obs-v2` 8/8, `e2e-room-flow` PASS. Chưa thử Supabase thật, OBS Studio.

## 24/12/2026 · Claude (Opus 5.6) · Công tắc "Phát sóng OBS" cho OBS v2

- BE, nhánh `fix/obs-v2-toggle`: `_28` dùng hai trigger. Tắt công tắc thì ẩn ngay mọi kênh đang phát; phát mới báo `FEATURE_OFF`; Ẩn, Tắt link, Kết thúc vẫn dùng được. Bật lại không tự hiện cảnh cũ. Có preflight, postflight. Chưa apply Supabase.
- FE, nhánh `fix/obs-v2-toggle`: khóa nút Phát kèm lý do, mock chạy giống database, sửa chữ mô tả ở Cài đặt.
- Kiểm tra: BE `npm test` 47, `test:broadcast-v2`, `test:platform-admin` 506, `test:release-24-26` 18 PASS; hai bộ test nạp đủ `_24`–`_28`. FE typecheck PASS, lint 0 lỗi, 2 warning cũ, vitest 739 PASS, `e2e-obs-v2` 8/8, `e2e-super-admin` PASS (mock).

## 24/12/2026 · Claude (Opus 5.6) · S7 Merge vào `dev`, sửa tiêu đề trang chủ

- Owner duyệt merge vào `dev`: BE `customAOV` #28, #27; FE `customaov-platform` #41, #42. Chỗ trùng ở `src/main.tsx`: giữ cả `startAppConfig()` lẫn route `/overlay`. Chưa đưa lên `main`.
- Theo yêu cầu của Owner, sửa tiêu đề trang chủ trên Supabase thật về "Lập đội chơi" bằng `commit_app_config` chạy qua database (bản 3, nhật ký đứng tên người đã áp dụng bản 2, lý do ghi rõ). Đọc lại đúng, các mục khác không đổi.
- Kiểm tra bản gộp: typecheck PASS; lint 0 lỗi, 2 warning cũ; vitest 738 PASS; mock: `e2e-super-admin`, `e2e-roles`, `e2e-invite`, `e2e-obs-v2` (8/8) PASS.

## 24/12/2026 · Claude (Opus 5.6) · S7 Mở PR Super Admin

- Mở PR vào `dev`: FE `customaov-platform` #42, BE `customAOV` #28. Chưa merge.
- Kiểm tra lại: typecheck PASS; lint 0 lỗi, 2 warning cũ; vitest 632 PASS; build mock PASS; `e2e-super-admin`, `e2e-roles`, `e2e-auth`, `e2e-invite` PASS (mock, Chrome cài sẵn). BE: `npm test` 47, `test:platform-admin` 506, `test:release-24-26` 18 PASS.
- Thử gộp với OBS v2: FE trùng `src/main.tsx`; BE gộp sạch. Bản `_27` lúc thử thiếu guard ghi; nhánh OBS đã thêm (`8cd8a6f`) trước khi apply.
- Đọc cấu hình thật bằng khóa công khai: tiêu đề trang chủ vẫn là chữ thử (bản 2). Các màn khác chưa thử trên Supabase thật.

## 24/12/2026 · Claude (Opus 5.6) · S7 Apply Supabase `_24`–`_26`

- Backend: `db/verification/release_24_26_preflight.sql`, `release_24_26_postflight.sql`, `tests/release-24-26.postgres.mjs`, hướng dẫn `docs/RELEASE_24_26.md`. Test local PASS (18 lượt, 61 dòng preflight, 221 dòng postflight); `test:platform-admin` 506 và `npm test` 47 PASS.
- Supabase thật, chỉ đọc bằng khóa công khai: đã có `_14`–`_23`, chưa có `_24`–`_26`. Web nhánh `feat/super-admin` chạy với database này ở vai khách: trang công khai hiện đúng ở 390 và 1440, `/platform-admin` đưa về đăng nhập; console chỉ có lỗi 404 của hai RPC chưa apply.
- Apply theo yêu cầu của Owner qua SQL Editor: preflight READY 61/61, postflight DONE 221/221, số liệu cũ không đổi. Cài Supabase MCP chỉ đọc cho dự án.
- Có một chủ phòng đang mở 8 phòng, trên giới hạn mặc định 5: phòng cũ giữ nguyên, không mở thêm được cho tới khi đóng bớt hoặc nâng giới hạn ở Cài đặt.
- Owner đăng nhập, cài TOTP (`aal2`) và đổi tiêu đề trang chủ trên Supabase thật: database lên bản 2, nhật ký đúng, bản chạy ở máy hiện chữ mới không cần build. Các màn khác chưa thử trên dữ liệu thật.

## 22/12/2026 · Claude (Opus 5.6) · S1–S6 Màn Super Admin

- Backend `customAOV`, nhánh `feat/super-admin-rpc`: `_24` tài khoản, quyền, nhật ký, bảo trì; `_25` cấu hình có phiên bản; `_26` kiểm duyệt, thông báo. Mọi lệnh quản trị đòi Super Admin và xác thực hai bước (`aal2`); khóa tài khoản, bảo trì, công tắc chặn bằng trigger nên áp dụng cho mọi đường ghi. Contract: `docs/PLATFORM_ADMIN_CONTRACT.md`. Chưa apply Supabase.
- Frontend, nhánh `feat/super-admin`: 8 màn ở `/platform-admin`, trang nhận quyền, nút chuông thật, thanh thông báo và bảo trì, ẩn tính năng khi tắt công tắc. Màu viết cứng chuyển sang token để đổi bộ màu ăn toàn web.
- Database chưa có RPC mới hoặc mất mạng thì web dùng cấu hình mặc định trong code, trang công khai vẫn chạy.
- Kiểm tra FE: typecheck PASS; lint 0 lỗi, 2 warning cũ; vitest 64 file, 632 test PASS; build mode mock và supabase PASS. Trình duyệt (mock): `e2e-super-admin` (mới, 21 màn × 390/768/1280/1440), `e2e-roles`, `e2e-auth`, `e2e-invite` PASS. Bốn kịch bản e2e khác FAIL giống hệt ở `origin/dev`, ghi ở Việc phát sinh.
- Kiểm tra BE trên Postgres local: `test:platform-admin` (506), `npm test`, `test:room-flow`, `test:community`, `test:room-discovery`, `test:release-10-12`, `test:foundation`, `test:admin-correction`, `test:room-modes`, `test:audit`, `test:concurrency`, `test:phase3` PASS.
- Chưa kiểm: đăng nhập và TOTP trên Supabase thật.

## 15/12/2026 · Claude (Opus 5.5) + Codex + Antigravity · A1–A3 Trang giới thiệu và đại chiêu

- Codex (A1): spec `docs/product/ULTIMATE_SPLIT_ANIMATION.md`, `src/components/domain/ultimate-split/` (Thần trận · Ilumia, Triệu hồi hắc ám · Evita; `splitOptimal5v5` seed cố định; Bỏ qua, autoplay, giảm chuyển động), khối CSS `ULTIMATE SPLIT (demo)` cuối `index.css`, `scripts/record-ultimate-gif.mjs`, 2 GIF 720px ~185KB.
- Antigravity (A2): `scripts/screenshot-about.mjs`, 9 ảnh WebP trong `public/about/` (≤ 149KB), 0 lỗi console.
- Claude (A3): `src/pages/About.tsx`, route `/gioi-thieu`, link chân trang "Câu chuyện CustomAOV". Nội dung đối chiếu source `dev`.
- Owner bỏ review chéo và bộ test để làm nhanh. Kiểm tra: Codex chạy typecheck, lint 0 lỗi/2 warning cũ, 390 test, build mock PASS; Claude chạy `npm.cmd run build` PASS, `git diff --check` sạch. Chưa soát trang bằng Playwright ở 4 khổ.

## 11/12/2026 · Claude (Opus 5.5) · G1 Làm sạch dữ liệu game

- Owner chốt D1–D4: dùng ảnh và nội dung game, ảnh để trong repo, tên `Bách khoa`, làm G1 → G4 trước V2. Sửa `PRD.md` theo D1.
- Script `scripts/game-data/build.mjs` đọc file thô và `overrides.json`, xuất 6 file JSON trong `src/game-data/` và `game-data/images.json` (878 ảnh, cho G2). Chưa có màn hình nào dùng.
- Khác đặc tả: thêm `hero-catalog.json` (129 tên chép từ migration `_04`), trường `cooldown` cho phép bổ trợ. Phù hiệu: `name` là tên (Tương phản), `effect` là công dụng (Tăng sát thương).
- Theo yêu cầu của Owner: tra nguồn cho mọi chỗ nghi sai và viết lại toàn bộ tên, mô tả theo một chuẩn (`normalize.mjs`). Thêm 2 ngọc tím cấp III Garena thiếu. Lỗi rớt chữ khi cào ghi ở `BUGS.md`. Thêm hướng dẫn sử dụng `GAME_DATA_HDSD.md`.
- Kiểm tra: typecheck, build, build mode mock PASS; lint 0 lỗi, 2 warning cũ; test 384/384; chạy script hai lần không đổi file nào; sửa tay file xuất ra thì test báo lỗi.

## 11/12/2026 · Claude (Opus 5.5) · Khảo sát dữ liệu game

- Chỉ viết tài liệu, không sửa code. Thêm `GAME_DATA.md` và Giai đoạn 3C (G1–G7) trong `TASKS.md`. Chép 5 file JSON của Owner sang `D:\CustomAOV\game-data-raw\` (ngoài repo).
- Đã kiểm tra: 130 tướng, 112 trang bị, 88 ngọc, 9 phép bổ trợ, 31 phù hiệu; 873 ảnh tải được; 129 tên tướng trong database đều khớp. Lỗi dữ liệu liệt kê ở mục 3 của `GAME_DATA.md`.

## 11/12/2026 · Claude (Opus 5.5) · Bảng phòng đang hoạt động ở dashboard

- Backend: migration `20261211_13_room_discovery.sql` (đã apply lên Supabase) cho `discover_rooms_v2` trả thêm chủ phòng, số người, trạng thái, đã ở trong phòng hay chưa. Test `npm run test:room-discovery`.
- Frontend: bảng hiện chủ phòng, thể thức, số người, trạng thái; nút "Vào phòng" nếu đã ở trong, "Tham gia" nếu chưa; bỏ mã UUID và hai nút chưa có chức năng (Xem tất cả, dấu ba chấm) ở mode Supabase. File: `RoomsTable.tsx`, `HomeUser.tsx`, `api/supabase/index.ts`, `configuration.ts`.
- Kiểm tra: typecheck PASS; lint 0 lỗi, 2 warning cũ; test 376/376; `e2e-roles.mjs` 95 PASS; xem với Supabase thật bằng tài khoản mẫu, không tràn ngang ở 390/768/1280.

## 11/12/2026 · Claude (Opus 5.5) · Sửa cột phòng ở dashboard

- `MyRoomsCard.tsx` mới thay khối "Phòng bạn đang tham gia" (xem `BUGS.md`); sửa thanh thông báo trên cùng còn ghi Cộng đồng là demo (`App.tsx`).
- Kiểm tra: typecheck PASS; lint 0 lỗi, 2 warning cũ; test 374/374; `e2e-roles.mjs` 95 PASS; xem với Supabase thật, không tràn ngang ở 390/768/1280.

## 11/12/2026 · Claude (Opus 5.5) · Dữ liệu mẫu trên Supabase

- Theo yêu cầu của Owner: cấp Admin cho tài khoản Owner, xóa 1 phòng cũ trống của tài khoản đó, thêm 20 tài khoản mẫu, 3 cộng đồng, 13 kèo, 17 phòng đủ trạng thái. Không đụng 30 phòng của người khác.
- SQL, bản lưu phòng đã xóa và mật khẩu tài khoản mẫu ở `D:\CustomAOV\seed-2026-12-11\`, ngoài repo. Mọi dòng mẫu có id bắt đầu `5eed0000-`.
- Kiểm tra: chạy thử trên Postgres local trước; đọc lại trên Supabase khớp; đăng nhập tài khoản mẫu ở máy với Supabase thật, xem được dashboard, Cộng đồng (4 tab) và phòng. Chưa thử thao tác ghi qua giao diện.
- Ván đã xác nhận bị khóa xóa (`finalized_game_guard`), nên muốn dọn dữ liệu mẫu phải có script riêng.

## 11/12/2026 · Claude (Opus 5.5) · RB3 Apply Supabase, bật Cộng đồng thật

- Apply `_10`, `_11`, `_12` lên Supabase theo yêu cầu của Owner, chạy trong SQL Editor (Edge của Owner). Preflight READY 78/78, postflight DONE 104/104, dữ liệu cũ không đổi. Thêm script kiểm tra và `docs/RELEASE_10_12.md` trong `customAOV`.
- Bỏ cờ `COMMUNITY_RPC_APPLIED` (`src/api/community.ts`, `src/pages/Communities.tsx`): mode Supabase dùng Cộng đồng thật.
- Kiểm tra: typecheck PASS; lint 0 lỗi, 2 warning cũ; test 372/372; chạy ở máy với Supabase thật, vai khách, chỉ đọc: trang Cộng đồng tải đúng danh sách trống. Chưa thử tài khoản đăng nhập, chưa merge `main`.

## 11/12/2026 · Claude (Opus 5.5) · V1 Bỏ chuyển quyền chủ

- Gỡ chuyển quyền chủ khỏi giao diện, mock và SQL: hộp quản lý thành viên không còn nút này; hai câu gợi ý ở Thiết lập và trang tạo cộng đồng bỏ phần nhắc chuyển quyền. Chủ bấm rời nhận lỗi `owner_cannot_leave`.
- Backend (`customAOV`, nhánh `feat/community-rpc`): sửa thẳng migration `_11` (chưa apply), cuối `community.postgres.mjs` viết lại bằng xóa cộng đồng, cập nhật `COMMUNITY_CONTRACT.md`.
- File FE: `MembersTab.tsx`, `CommunityDetail.tsx`, `CommunityList.tsx`, `community.ts`, `communityTypes.ts`, `communityFlow.ts` và test, `scripts/e2e-community.mjs` (thêm đoạn mở hộp quản lý thành viên).
- Kiểm tra: FE typecheck, build PASS; lint 0 lỗi, 2 warning cũ; test 372/372; `e2e-community.mjs` 82 PASS ở mode mock (390/768/1280/1440). BE `npm test` 35/35, `test:community` 139 PASS (trước là 143, bớt các kiểm tra của phần đã gỡ). Chưa chạy với Supabase.

## 11/12/2026 · Claude (Opus 5.5) · V6 Thẻ trang chủ

- Thẻ "Tạo phòng nhanh" đổi thành "Tham gia kèo", dẫn thẳng tới `/communities`; đổi bước 1 và hai câu mở đầu từ "Tạo phòng" sang "Vào phòng"; màn thiếu quyền có thêm nút "Về trang chủ". Mô tả thẻ chưa nhắc "đề xuất kèo" vì V3 chưa xong.
- Sửa nốt chữ mời việc User không có quyền: ba bước, ô trống, khối cuối trang, chân trang; dashboard của User hiện "Giải đấu cộng đồng" thay cho "Tổ chức giải đấu".
- Hết hai test chập chờn (`LoginModal.test.tsx`, `configuration.test.tsx`), chi tiết trong `BUGS.md`.
- File: `HomeGuest.tsx`, `HomeUser.tsx`, `RequireRole.tsx`, `RoomsTable.tsx`, `Footer.tsx`, test liên quan, `scripts/e2e-roles.mjs` (thêm đoạn vai User mở hết thẻ và liên kết ở trang chủ).
- Kiểm tra: typecheck, build, build mode mock PASS; lint 0 lỗi, 2 warning cũ; test 372/372 PASS (3 lần liền); `e2e-roles.mjs` 95 PASS ở mode mock; không lỗi console, không tràn ngang ở 390/768/1280/1440. Chưa chạy với Supabase.

## 11/12/2026 · Claude (Opus 5.5) · Đặc tả đề xuất kèo, cấp quyền Admin

- Chỉ viết tài liệu, không sửa code. Owner chốt: thành viên đề xuất kèo, người có quyền duyệt; bỏ chuyển quyền chủ; làm màn cấp quyền Admin; sửa thẻ "Tạo phòng nhanh".
- Thêm `EVENT_PROPOSAL_FLOW.md`, `PLATFORM_ADMIN_FLOW.md` và Giai đoạn 3B (V1–V6) trong `TASKS.md`. Cập nhật `COMMUNITY_SCOPE.md`, `COPY-STANDARD.md` (dòng 23), `HANDOFF.md`.
- Khảo sát thấy: thành viên rời cộng đồng vẫn là chủ phòng của kèo chưa mở (đưa vào V2, quy tắc P10).

## 11/12/2026 · Claude (Opus 5.5) · Vai trò theo Huy Hoàng

- Owner và Huy Hoàng chốt: Super Admin quản lý hệ thống; Admin do Super Admin cấp, được tạo phòng, cộng đồng, giải đấu; User chỉ đăng ký, đăng nhập và tham gia. Hoàn tác commit cho người chơi thường tạo phòng (`cb5f523`).
- Tạo cộng đồng giờ chỉ dành cho Admin và Super Admin: route `/communities/new` qua `RequireRole`, ẩn nút với vai khác; SQL `create_community` (migration `_11`, chưa apply) trả `not_organizer`. Chân trang đổi "Tạo phòng custom" thành "Chia đội nhanh" với người không tạo được phòng.
- Kiểm tra: FE typecheck, build PASS; lint 0 lỗi, 2 warning cũ; test 371/372, `LoginModal.test.tsx` trượt, chạy riêng qua; e2e Chia đội nhanh, Phòng, Cộng đồng, phân quyền PASS ở mode mock. BE `test:community` 143 PASS, `test:room-flow` 106 PASS.

## 11/12/2026 · Claude (Opus 5.5) · Sửa layout và phòng mẫu

- Đã làm: header không còn chồng chữ (`TopNav.tsx`); thông báo trên điện thoại chuyển lên đầu màn hình và chỉ hiện cái mới nhất (`AppContext.tsx`); bốn tab Cộng đồng vừa khổ 390px (`CommunityDetail.tsx`); phòng mẫu `AOV-1024`…`AOV-1028` mở bằng luồng Phòng mới (`mocks/roomModes.ts`, `api/roomModes.ts`). Test của giao diện phòng cũ giờ render thẳng `MockRoomDetail`.
- Kiểm tra: typecheck, build PASS; lint 0 lỗi, 2 warning cũ; test 372/372 PASS; e2e Chia đội nhanh, Phòng, Cộng đồng, phân quyền PASS ở mode mock. Chưa chạy với Supabase.

## 10/12/2026 · Claude (Opus 5.5) · C0, CB1–CB4, C1–C6 Cộng đồng theo mock

- C0: `docs/project/COMMUNITY_SCOPE.md` ghi 16 quyết định tự chốt theo GAP (Owner cho tự làm). Đáng xem: mọi tài khoản được tạo cộng đồng, tối đa làm chủ 1; không có hẹn giờ mở phòng, người đầu tiên bấm Vào phòng từ 15 phút trước giờ hẹn sẽ mở; chủ phòng của kèo là thành viên thường vẫn điều hành được phòng đó.
- Backend (`customAOV`, nhánh `feat/community-rpc`, commit local `6391d64`): migration `20261210_11_community_core.sql` (11 bảng, RLS, `list_communities`, `read_community`, `create_community`, `command_community`, `search_invitable_users`) và `20261210_12_community_event_rooms.sql` (`rooms.community_event_id`, `open_event_room`, định nghĩa lại `require_room_organizer` để chủ phòng của kèo vai `user` điều hành đúng phòng đó). Contract ở `docs/COMMUNITY_CONTRACT.md`.
- Frontend (nhánh `feat/community-flow`): viết lại `/communities` theo `community.html`: Của tôi/Khám phá, lời mời, tạo cộng đồng (bỏ giới hạn chỉ admin), màn người ngoài và khách, 4 tab Lịch kèo/Xếp hạng/Thành viên/Bảng tin, hộp Cần xử lý, Thiết lập và xóa, gợi ý 3 việc đầu tiên. Mở phòng từ kèo tạo phòng riêng tư, người đăng ký vào hàng chờ theo thứ tự, phòng lấy sẵn thể thức của kèo. Ở mode mock có ô "Xem với tư cách" để duyệt mọi vai. Bỏ code Cộng đồng cũ (`mocks/communities.ts`, `CommunityAnnouncements`).
- Kiểm tra: BE `test:community` 141 PASS; test, room-flow, room-modes, foundation, phase3, admin-correction, audit, concurrency đều PASS. FE typecheck PASS; lint 0 lỗi, 2 warning cũ; test 369/369 PASS; build PASS; `scripts/e2e-community.mjs` 74 PASS, `e2e-room-flow.mjs` 40 PASS, `e2e-roles.mjs` 84 PASS (đã sửa đoạn Cộng đồng cũ), không tràn ngang ở 390/768/1280/1440, không gọi Supabase.
- Chưa làm: apply `_10`, `_11`, `_12` lên Supabase cần Owner duyệt (migration `_12` định nghĩa lại `require_room_organizer`, cần xem lại gate fingerprint khi apply). Chưa bàn với Huy Hoàng về nhánh `feat/community_mock_UI`. Chưa có màn sửa hồ sơ rank/đường trong cộng đồng. `LoginModal.test.tsx` một lần FAIL khi máy tải nặng, chạy lại PASS.

## 10/12/2026 · Claude (Opus 5.5) · RB1–RB2, R1–R7 Phòng theo mock

- Backend (`customAOV`, nhánh `feat/room-flow-rpc`, worktree `C:/Users/DELL/orca/workspaces/ProjectCustom/sql-test-env`, commit local `92db72b`): migration `20261210_10_room_flow_v2.sql` thêm đổi quyền riêng tư, đổi thể thức trong phòng, lên BO cao hơn, hủy ván, dừng loạt, chuẩn bị loạt mới, đưa người về hàng chờ, ID phòng trong game theo ván, màn xem trước link mời. Chủ phòng vào phòng ngay khi tạo; Match ID không bắt buộc; lịch sử ẩn ván bị hủy. Contract ở `docs/ROOM_FLOW_V2_CONTRACT.md`. Không sửa migration đã apply.
- Frontend (nhánh `feat/room-flow`): viết lại console Phòng theo `room.html` (thanh bước, cấu hình, gom người, mâm/rank, bảng người chơi, chia đội, popup bắt đầu, đường/tướng, ID phòng trong game, kết quả, loạt BO, lịch sử, thông tin phòng, hàng chờ); tạo phòng còn một bước; trang mời có màn xem trước. Mock và adapter Supabase có đủ hành động mới.
- Kiểm tra: BE `test:room-flow` 106 PASS, các bộ test, foundation, room-modes, admin-correction, audit, phase3, concurrency đều PASS. FE typecheck PASS; lint 0 lỗi, 2 warning cũ; test 370/370 PASS; build PASS; `scripts/e2e-room-flow.mjs` 40 PASS, không tràn ngang ở 390/768/1280/1440, không gọi Supabase.
- Chưa làm: RB3 (apply Supabase) cần Owner duyệt riêng, nên R7 chưa chạy với Supabase thật. Mức chia đội và cấu hình đã xác nhận đang lưu ở trình duyệt (localStorage), chưa có cột backend. Tìm thành viên cộng đồng để thêm vào phòng chờ backend Cộng đồng. Script cũ `scripts/e2e-room-modes-v2.mjs` không còn chạy với giao diện mới; giữ lại làm bằng chứng lịch sử, có ghi chú đầu file.

## 10/12/2026 · Claude (Opus 5.5) · Q1–Q3 Chia đội nhanh theo mock

- Đã làm: viết lại `/quick-team` theo `quick.html`: 3 nút cách chia (mặc định Theo mâm), danh sách 10 hàng liền khối, dán danh sách (hộp thoại và dán thẳng vào ô), nút xóa tên, phím Enter/Backspace, chọn mâm 1–5 (bảng trượt đáy trên điện thoại), chọn rank 2 cấp, kiểm tra khi bấm Chia đội, thanh cân bằng, đổi chỗ có xem trước chênh lệch và hoàn tác 6 giây, kết quả cũ, xóa danh sách có xác nhận, hộp Chia sẻ đội hình (ID phòng trong game, xem trước, Sao chép, Web Share), chuyển danh sách ↔ kết quả và thanh dính đáy trên điện thoại. Thêm `splitOptimal5v5` vào `team-core` (chọn ngẫu nhiên trong các cách chia chênh ít nhất, tránh lặp Đội Xanh lần trước); luồng Phòng vẫn dùng `splitTeams5v5` như cũ. `Modal` có thêm kiểu `sheet`.
- Nhánh `feat/quick-team-flow` (tách từ `chore/project-tracking`), worktree `C:/Users/DELL/orca/workspaces/base-workspace/quick-team-flow`.
- Kiểm tra: typecheck PASS; lint 0 lỗi, 2 warning cũ; `npm test -- --run` 358/358 PASS; build PASS; `team-core` 18/18 PASS; `scripts/e2e-quick-team.mjs` PASS ở 390/768/1280/1440 (không lỗi console, không tràn ngang, không gọi Supabase).
- Chưa làm: Owner chưa bấm thử. Toast chung của app nằm trên hộp thoại (z-index có sẵn), không sửa trong task này.

## 10/12/2026 · Claude (Opus 5.5) · P0-3 Bảng đối chiếu GAP.md

- Đã làm: đối chiếu từng màn và hành động trong `quick.html`, `room.html`, `community.html` với code FE và SQL `customAOV` (`sql-test-env`), viết `docs/project/GAP.md`. Có bảng cho ba luồng, danh sách RPC còn thiếu, 7 câu hỏi Chia đội nhanh (Q-1…Q-7), 13 chỗ Phòng khác backend (A–M), các điểm cho C0, và đề xuất sửa task giai đoạn 1–3 (chưa áp dụng vào `TASKS.md`).
- Kiểm tra: đọc trực tiếp SQL cho các mục A, B, F, H (`create_room_v2` đòi vai tổ chức, cấu hình cố định lúc tạo, Match ID bắt buộc, `refresh` đưa người ra khỏi phòng). Chưa bấm thử mock hay app trên trình duyệt.
- Phát hiện: nghi lỗi Rời/Vào lại phòng v2 (cần `invite_code` sau khi đã mất quyền đọc), chưa tái hiện. Backend Cộng đồng chưa có bảng hay RPC nào.

## 10/12/2026 · Claude (Opus 5.5) · P0-2 Môi trường test SQL

- Đã làm: clone mới `suThyyy/customAOV` vào `C:/Users/DELL/orca/workspaces/ProjectCustom/sql-test-env`, nhánh `chore/sql-test-env` từ `origin/dev` (`8ec2994`). Không dùng `D:\ProjectCustom`. Owner chọn chạy test Postgres bằng bản `embedded-postgres` mà `npm ci` cài vào `node_modules` (có sẵn `pgcrypto`), đặt `HUY31_PG_BIN` tạm trong lệnh, không đổi môi trường máy.
- Kiểm tra: `npm ci` PASS; `npm test` PASS 35/35; `npm run test:room-modes` PASS 203 assertion; `npm run test:foundation` PASS 106 assertion. Postgres tạm tắt và thư mục tạm bị xóa sau test.
- Giới hạn: test foundation ghi rõ chưa chạy được gate fingerprint Production của migration02 (dùng fixture thay thế). PostgreSQL 18 cài sẵn trên máy vẫn thiếu `pgcrypto`, không dùng.

## 10/12/2026 · Claude (Opus 5.5) · P0-1 Khởi tạo theo dõi dự án

- Đã làm: đối chiếu mock với code hiện có, blueprint Cộng đồng v0.2 và Room Modes v2; chốt với Owner bốn điểm (làm cả SQL/RPC, gộp mock với blueprint, file ở `docs/project/`, Match ID không bắt buộc). Tạo `TASKS.md`, `HANDOFF.md`, `WORKLOG.md`, `BUGS.md`; chép `docs/flow-mock/` từ nhánh `docs/flow-mock`; thêm phần quy trình vào `CLAUDE.md`.
- File chính: `docs/project/*`, `docs/flow-mock/*`, `CLAUDE.md`.
- Kiểm tra: `git diff --check` sạch. Chưa push, chờ Owner duyệt.

## 07–09/12/2026 · Claude (Opus 5.5) + Neon (Antigravity) · Mock luồng

- Dựng mock HTML tĩnh cho Chia đội nhanh, Phòng, Cộng đồng; Owner duyệt từng vòng (bản artifact 1–10).
- Chuẩn hóa câu chữ (`COPY-STANDARD.md`), breadcrumb, popup xác nhận; thêm ID phòng trong game, nút Mở Liên Quân.
- Kiểm tra: Playwright ở 390 và 1440 cho cả ba trang, không lỗi trang, không tràn ngang; luồng BO3 1–0 → 2–1 → lên BO5 giữ tỷ số.
