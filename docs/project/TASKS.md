# TASKS — Code các luồng theo mock đã duyệt

## Mục tiêu

Đưa ba luồng trong mock `docs/flow-mock/` (Chia đội nhanh, Phòng, Cộng đồng) vào app thật `base-frontend-web`, kèm SQL/RPC Supabase cho phần backend còn thiếu.

## Phạm vi và quyết định đã chốt (10/12/2026)

- **Spec giao diện:** `docs/flow-mock/`. Mở `index.html` bằng trình duyệt; thanh trên cùng cho đổi vai, nhảy bước, xem khổ điện thoại. Câu chữ theo `docs/flow-mock/COPY-STANDARD.md`. Mock là HTML tĩnh, không chép code mock vào app.
- **Giao diện:** giữ màu, font, component hiện có. Bản đổi giao diện Arena Night hoãn (nhánh `feat/ui-arena-foundation` không merge).
- **Backend:** làm cả SQL/RPC mới trong repo `customAOV` (github `suThyyy/customAOV`). Chỉ chạy trên Postgres tạm ở máy. Apply lên Supabase thật phải được Owner duyệt riêng từng lần.
- **Cộng đồng:** gộp mock với `CustomAOV_Community_Product_Blueprint_v0.2.md` (root repo, của Huy Hoàng). Mock làm khung, blueprint bổ sung phần MVP còn thiếu.
- **Match ID** khi nhập kết quả: không bắt buộc. Kết quả ghi là do chủ phòng nhập, chưa xác minh từ game.
- **Mở Liên Quân:** Android gọi `intent://open#Intent;scheme=ngame1137;package=com.garena.game.kgvn;...` (scheme lấy từ manifest bản Android 1.64.1.14), không mở được thì sang CH Play. iPhone mở App Store cho tới khi Owner xác nhận `ngame1137://` chạy trên Safari.
- **ID phòng trong game:** chủ phòng gửi mỗi ván, chỉ chủ phòng và 10 người trong đội hình thấy. Sang ván mới ID tự xóa, có nút "Dùng lại".

## Stack

- Frontend: React 19, TypeScript, Vite, Tailwind v4, React Router 7 (`base-frontend-web/`). Thuật toán chia đội ở `packages/team-core/`, kiểu dữ liệu chung ở `packages/contracts/`.
- Dữ liệu: hai mode `mock` và `supabase` (`src/api/sources.ts`). Supabase đã chạy thật cho auth, profile, rooms (Room Modes v2).
- Backend: repo `customAOV`, SQL trong `db/migrations/`, kiểm tra bằng Node + `embedded-postgres` (`tests/*.postgres.mjs`). Worktree test: `C:/Users/DELL/orca/workspaces/ProjectCustom/sql-test-env`. Trước khi chạy `npm run test:*` trong PowerShell, đặt tạm `$env:HUY31_PG_BIN = (Resolve-Path 'node_modules\@embedded-postgres\windows-x64\native\bin').Path`.

## Quy ước

- Mỗi task: một nhánh `feat/*`, `fix/*` hoặc `chore/*` từ `origin/dev` vừa fetch, một Orca worktree, PR vào `dev`. Push, mở PR, merge chỉ khi Owner đồng ý.
- Task giao diện làm chạy ở mode `mock` trước, rồi mới nối Supabase.
- Cập nhật `docs/project/` trong chính PR của task.
- **Kiểm tra FE** (trong `base-frontend-web/`): `npm.cmd run typecheck`, `npm.cmd run lint` (0 lỗi, giữ nguyên 2 warning cũ của AppContext), `npm.cmd test -- --run`, `npm.cmd run build`. Chạy Playwright script trong `scripts/` ở 390/768/1280/1440: không lỗi console, không tràn ngang, so với mock.
- **Kiểm tra BE** (trong worktree `customAOV`): `npm test` và bộ `npm run test:*` liên quan, có test trường hợp bị từ chối.

## Giai đoạn 0 — Chuẩn bị

- [x] **P0-1 — Đưa mock và file theo dõi vào `dev`**
  - File: `docs/flow-mock/`, `docs/project/`, `CLAUDE.md`. Nhánh `chore/project-tracking`.
  - Xong khi: Owner duyệt file này, PR merge vào `dev`.
  - Kiểm tra: `git diff --check`; mở `docs/flow-mock/index.html` bấm được cả ba trang.
- [x] **P0-2 — Môi trường test SQL** (10/12/2026)
  - Tạo worktree mới của `customAOV` từ `origin/dev`. Không dùng `D:\ProjectCustom`: bản clone đó đang ở nhánh cũ `redesign/ui-system` và có file sửa dở.
  - Xong khi: `npm ci`, `npm test`, `npm run test:room-modes` chạy PASS, hoặc ghi BLOCKED kèm lý do. Ghi chú 01/12/2026: PostgreSQL 18 cài sẵn thiếu `pgcrypto`, `HUY31_PG_BIN` chưa đặt. Cài thêm gì phải hỏi Owner.
  - Kết quả: PASS ở `C:/Users/DELL/orca/workspaces/ProjectCustom/sql-test-env`, dùng `embedded-postgres` trong `node_modules` (Owner duyệt). Chi tiết trong WORKLOG.
- [~] **P0-3 — Bảng đối chiếu mock, code và backend** (`GAP.md` đã viết 10/12/2026, chờ Owner xem và chọn hướng)
  - Với từng màn và hành động trong mock: đã có, cần sửa hay làm mới; thuộc FE hay BE; RPC nào dùng.
  - File ra: `docs/project/GAP.md`. Sau đó sửa lại task giai đoạn 1–3 nếu cần.
  - Chú ý: hiện chỉ Admin nền tảng tạo được phòng, thể thức và quyền riêng tư cố định lúc tạo (`create_room_v2`), `configure_room_v2` chỉ đổi mức độ và cách chia. Mock thì cấu hình ngay trong phòng và đổi quyền riêng tư lúc nào cũng được.
  - Xong khi: Owner xem `GAP.md`.

## Giai đoạn 1 — Chia đội nhanh (chỉ frontend, `/quick-team`)

Spec: `docs/flow-mock/quick.html`. File chính: `src/pages/QuickTeam.tsx`, `src/features/quick-team/`.

Q1–Q3 làm chung trên nhánh `feat/quick-team-flow` (10/12/2026). Owner chốt Q-1…Q-7 trong `GAP.md` theo mock: chia cân nhất (`splitOptimal5v5` trong `team-core`), mặc định Theo mâm, ô ID phòng gõ tự do tối đa 10 ký tự, chữ theo mock. Owner đã bấm thử và đồng ý (10/12/2026).

Phòng làm trên nhánh `feat/room-flow` (tách từ `feat/quick-team-flow`); backend trên nhánh `feat/room-flow-rpc` của `customAOV`.

- [x] **Q1 — Danh sách người chơi:** nhập tên, dán cả danh sách, chọn mâm hoặc rank cho từng người. Nút hiện rõ, không dùng menu `⋯`. Xong khi: giống mock ở 390 và 1440; có unit test cho phần tách danh sách dán vào.
- [x] **Q2 — Chia đội và kết quả:** chọn cách chia (ngẫu nhiên, theo mâm, theo rank), tổng điểm và chênh lệch, đổi chỗ, chia lại. Xong khi: dùng `team-core`, không viết lại thuật toán trong component; có test cho đổi chỗ.
- [x] **Q3 — Chia sẻ đội hình:** ô ID phòng trong game (không bắt buộc, chỉ nhận số), sao chép, chia sẻ qua Web Share nếu máy hỗ trợ. Rà chữ theo `COPY-STANDARD.md`. Xong khi: kiểm tra FE PASS, Owner bấm thử.

## Giai đoạn 2 — Phòng (`/rooms/:roomId`)

Spec: `docs/flow-mock/room.html`. File chính: `src/pages/RoomDetail.tsx`, `src/components/domain/SupabaseRoomView.tsx`, `src/components/domain/room-modes/`, `src/api/supabase/`.

Backend (repo `customAOV`):

- [x] **RB1 — Contract RPC cho phần thiếu** (10/12/2026, `docs/ROOM_FLOW_V2_CONTRACT.md` trong `customAOV`, nhánh `feat/room-flow-rpc`; Owner cho tự chốt theo A–M)**:** đổi thể thức hoặc lên BO cao hơn sau khi xong loạt, dừng loạt, hủy ván, ID phòng trong game theo ván, đổi quyền riêng tư, cấu hình trong phòng nếu `GAP.md` chốt bỏ bước chọn lúc tạo. Phải giữ: khóa đội hình sau START, kết quả đã xác nhận không sửa được. Xong khi: Owner duyệt tài liệu contract, chưa viết SQL.
- [x] **RB2 — Migration và test local** (10/12/2026, `20261210_10_room_flow_v2.sql`, `npm run test:room-flow` 106 PASS, chưa apply) cho RB1, có test bị từ chối (không phải chủ phòng, sai trạng thái, sai phiên bản). Xong khi: kiểm tra BE PASS. Không apply.
- [x] **RB3 — Apply lên Supabase** (11/12/2026, `_10`, `_11`, `_12`; postflight 104/104, chi tiết ở `docs/RELEASE_10_12.md` của `customAOV`)

Frontend (chạy mode `mock` trước):

- [x] **R1 — Cấu hình trong phòng:** chọn thể thức (Từng ván, BO3/5/7) và mức độ, bắt buộc chọn, có popup xác nhận; thanh bước Cấu hình → Chia đội → Đang đấu → Kết quả.
- [x] **R2 — Gom người và hàng chờ** (tìm thành viên cộng đồng để sau, cần backend Cộng đồng)**:** thêm người bằng tên tự do hoặc tìm thành viên cộng đồng (CRE-13 trong blueprint), hàng chờ, chọn mâm hoặc rank, danh sách người chưa vào.
- [x] **R3 — Chia đội và bắt đầu:** công cụ chia, đổi chỗ, chia sẻ đội hình, popup Bắt đầu trận khóa đội hình.
- [x] **R4 — Đang đấu:** xếp đường và tướng, xếp tự động, ID phòng trong game (gửi, sửa, dùng lại, sao chép), nút Mở Liên Quân và Sao chép ID và mở game (chỉ điện thoại), hủy ván.
- [x] **R5 — Kết quả và loạt BO:** nhập kết quả (Match ID không bắt buộc), tỷ số loạt, ván tiếp theo, dừng loạt, Chơi tiếp lên BO cao hơn hoặc đổi thể thức sau khi xong loạt, giữ đội hoặc đổi người (Từng ván), đóng phòng, lịch sử ván.
- [x] **R6 — Thông tin phòng và vai:** quyền riêng tư đổi lúc nào cũng được, link mời, màn xem trước cho khách, sáu vai (chủ phòng, quản trị viên, người chơi, hàng chờ, người được mời, khách), breadcrumb, thanh nút dính đáy trên điện thoại.
- [~] **R7 — Nối Supabase** (adapter RPC đã viết; Supabase đã apply, chờ Owner bấm thử trên Preview) cho R1–R6 bằng RPC của RB2/RB3. Phần chưa có backend vẫn hiện ranh giới dữ liệu mẫu.

## Giai đoạn 3 — Cộng đồng (`/communities`)

Spec: `docs/flow-mock/community.html` và blueprint v0.2. File chính: `src/pages/Communities.tsx`, `src/components/domain/community/`, `src/api/community.ts`, `src/api/communityTypes.ts`, `src/mocks/communityFlow.ts`.

Cộng đồng làm trên nhánh `feat/community-flow` (tách từ `feat/room-flow`); backend trên nhánh `feat/community-rpc` của `customAOV` (tách từ `feat/room-flow-rpc`).

- [x] **C0 — Chốt phạm vi gộp** (10/12/2026, `docs/project/COMMUNITY_SCOPE.md`; Owner cho tự chốt, chưa bàn với Huy Hoàng)**:** đối chiếu blueprint với mock, liệt kê phần blueprint chưa có (chế độ tham gia 3 kiểu, chế độ đăng bài, mỗi tài khoản sở hữu tối đa 1 cộng đồng...) và chỗ mâu thuẫn. Thống nhất với Huy Hoàng về nhánh `feat/community_mock_UI` (trang `CommunityLab`) để không làm trùng. File ra: `docs/project/COMMUNITY_SCOPE.md`. Xong khi: Owner duyệt.
- [x] **CB1 — Backend thành viên** (CB1–CB4: migration `_11`, `_12`, `npm run test:community` 141 PASS, chưa apply)**:** bảng cộng đồng, thành viên và vai trò, yêu cầu tham gia, lời mời, RLS. Test local.
- [x] **CB2 — Backend bài viết:** bài, duyệt bài, ghim, ẩn, xóa, báo cáo, thích, bình luận.
- [x] **CB3 — Backend kèo** (phòng không tự mở bằng hẹn giờ: người đầu tiên bấm Vào phòng từ 15 phút trước giờ hẹn sẽ mở, quyết định 8 trong `COMMUNITY_SCOPE.md`)**:** kèo, đăng ký, dự bị, hủy đăng ký, thứ tự ưu tiên (đăng ký sớm → dự bị → vào sau), phòng gắn kèo tự mở trước 15 phút.
- [x] **CB4 — Backend lịch sử và xếp hạng** (Đã đấu lấy từ ván đã xác nhận trong phòng gắn kèo; xếp hạng tính ở frontend từ dữ liệu đó).
- [x] **C1 — Khám phá, Của tôi, tạo cộng đồng, tham gia, yêu cầu, lời mời.**
- [x] **C2 — Bảng tin:** đăng bài, duyệt, ghim, ẩn, xóa, báo cáo, thích, bình luận.
- [x] **C3 — Lịch kèo:** tạo, sửa, hủy kèo; đăng ký, dự bị, hủy đăng ký; danh sách đăng ký; tự mở phòng; vào phòng.
- [x] **C4 — Thành viên và quản trị** (hồ sơ rank/đường lấy từ hồ sơ game, chưa có màn sửa hồ sơ trong cộng đồng)**:** danh sách, hồ sơ trong cộng đồng (rank, đường, mâm), quản lý thành viên, quyền quản trị, cài đặt, xóa cộng đồng, rời cộng đồng.
- [x] **C5 — Xếp hạng và Đã đấu.**
- [~] **C6 — Nối Supabase** (đã bật ở mode Supabase 11/12/2026, chờ Owner bấm thử trên Preview) cho C1–C5 (mỗi phần apply backend cần Owner duyệt riêng).

## Giai đoạn 3B — Vai trò và đề xuất kèo

Đặc tả: `EVENT_PROPOSAL_FLOW.md` (V1–V3), `PLATFORM_ADMIN_FLOW.md` (V4–V6). Owner yêu cầu 11/12/2026.

Làm theo thứ tự V6 → V1 → V2 → V3 → V4 → V5. Vì các nhánh trước chưa vào `dev`, code FE làm thẳng trên `chore/project-tracking` (Owner chọn 11/12/2026); phần SQL tách từ `feat/community-rpc` của `customAOV`. Kiểm tra FE, BE như mục Quy ước.

- [x] **V6 — Thẻ trang chủ** (11/12/2026, nhỏ, chỉ FE)
  - File: `src/pages/HomeGuest.tsx`, `src/pages/HomeUser.tsx`, `src/components/layout/RequireRole.tsx`.
  - Xong khi: đúng mục 7 của `PLATFORM_ADMIN_FLOW.md`; User bấm hết thẻ trang chủ không gặp trang thiếu quyền.
  - Kiểm tra: kiểm tra FE; `node scripts/e2e-roles.mjs http://localhost:5174`.
- [x] **V1 — Bỏ chuyển quyền chủ** (11/12/2026, FE, mock, SQL)
  - File FE: `MembersTab.tsx`, `CommunityDetail.tsx`, `CommunityList.tsx`, `src/api/community.ts`, `src/api/communityTypes.ts`, `src/mocks/communityFlow.ts` và test.
  - File BE: `db/migrations/20261210_11_community_core.sql`, `tests/community.postgres.mjs`, `docs/COMMUNITY_CONTRACT.md`.
  - Xong khi: đúng mục 7 của `EVENT_PROPOSAL_FLOW.md`; tìm `transfer_owner` và `owner_must_transfer` trong code không còn kết quả.
  - Kiểm tra: kiểm tra FE; `node scripts/e2e-community.mjs http://localhost:5174`; `npm run test:community`.
- [ ] **V2 — Đề xuất kèo: SQL** (phụ thuộc V1)
  - File: như phần BE của V1.
  - Xong khi: có bảng, ba action và `proposals` trong `read_community` đúng mục 4 và 6 của `EVENT_PROPOSAL_FLOW.md`; có test cho P1, P2, P6, P9, P10, P12 và các trường hợp bị từ chối. Không apply.
  - Kiểm tra: `npm test`, `npm run test:community`, `npm run test:room-flow`.
- [ ] **V3 — Đề xuất kèo: giao diện và mock** (phụ thuộc V2)
  - File: `ScheduleTab.tsx`, `CommunityDetail.tsx` (Cần xử lý), `communityUi.ts`, `src/api/community.ts`, `src/api/communityTypes.ts`, `src/mocks/communityFlow.ts` và test, `scripts/e2e-community.mjs`.
  - Xong khi: đạt tiêu chí 1–7 của `EVENT_PROPOSAL_FLOW.md` ở mode mock; thẻ `Tham gia kèo` (`HomeGuest.tsx`) đổi mô tả sang câu có "đề xuất kèo" (mục 7 của `PLATFORM_ADMIN_FLOW.md`); khổ 390 và 1280; trình duyệt còn dữ liệu mock cũ vẫn mở được trang.
  - Kiểm tra: kiểm tra FE; `e2e-community.mjs` có thêm đoạn đề xuất, duyệt, từ chối, rút.
- [x] **V4 — Cấp quyền Admin: SQL** (gộp vào S1, 22/12/2026; migration là `_24`, không phải `_14`)
  - File: `db/migrations/20261211_14_platform_role_admin.sql`, test mới `tests/platform-role-admin.postgres.mjs` và script `test:platform-role-admin`, preflight và postflight trong `db/verification/`.
  - Xong khi: đạt tiêu chí 1–6 của `PLATFORM_ADMIN_FLOW.md`. Không apply.
  - Kiểm tra: `npm test`, `npm run test:platform-role-admin`, `npm run test:room-modes`.
- [x] **V5 — Cấp quyền Admin: giao diện và mock** (gộp vào S1, 22/12/2026)
  - File: `src/pages/PlatformAdmin.tsx` mới, `src/App.tsx`, `src/api/platformAdmin.ts` mới, `src/mocks/platformAccounts.ts` mới và test, `scripts/e2e-roles.mjs`.
  - Xong khi: đúng mục 5 của `PLATFORM_ADMIN_FLOW.md`, đạt tiêu chí 7.
  - Kiểm tra: kiểm tra FE; `e2e-roles.mjs` có thêm đoạn cấp và thu quyền.

## Giai đoạn 3C — Dữ liệu game và Bách khoa

Đặc tả: `GAME_DATA.md`. Owner yêu cầu 11/12/2026, đã chốt D1–D4: làm **G1 → G4 trước V2**. Mỗi task một phiên, đường dẫn tính từ `base-frontend-web/`. Chỉ FE, trừ G7. Không sửa chung file với V2–V5, trừ `App.tsx` và `nav.ts`.

- [x] **G1 — Làm sạch dữ liệu** (11/12/2026)
  - File: `game-data/` (`raw/*.json`, `overrides.json`, `hero-catalog.json`, `images.json`), `scripts/game-data/build.mjs`, `src/game-data/` và test; sửa `docs/product/PRD.md` theo D1.
  - Xong khi: đạt tiêu chí 1–3 của `GAME_DATA.md`; lỗi ở mục 3 đã sửa, hoặc để trống và ghi vào `Chờ Owner`.
  - Kiểm tra: kiểm tra FE; chạy script hai lần, `git diff` không đổi.
- [x] **G2 — Ảnh** (25/12/2026, HUY-99, nhánh `feat/wiki-tier-list`; 754 ảnh, 4,2 MB. Chân dung tướng dùng bộ có sẵn ở `asset/heroes/portraits`)
  - File: `scripts/game-data/images.mjs` (đọc `game-data/images.json`: đường dẫn ảnh → link gốc), `public/game-data/`.
  - Xong khi: đủ 878 ảnh gốc (ảnh dùng chung chỉ lưu một lần), WebP 128px, tổng dưới 6 MB; test báo lỗi khi dữ liệu trỏ tới ảnh không có.
  - Kiểm tra: kiểm tra FE; mở 10 ảnh bất kỳ.
- [ ] **G3 — Chọn tướng trong phòng** (phụ thuộc G2)
  - File: `RoomFlowParts.tsx` (`AssignSheet`), `RoomModesConsole.tsx`, `src/components/domain/game/HeroAvatar.tsx` và `HeroPicker.tsx` mới, test.
  - Xong khi: đúng mục 6 "Chọn tướng"; đạt tiêu chí 5; tướng không có trong dữ liệu vẫn chọn được bằng chữ.
  - Kiểm tra: kiểm tra FE; `node scripts/e2e-room-flow.mjs`; xem ở 390 và 1280, mode mock và supabase.
- [ ] **G4 — Ảnh tướng ở các màn khác của phòng** (phụ thuộc G3)
  - File: `RoomModesConsole.tsx`, `RoomFlowParts.tsx` (thẻ người chơi, kết quả, chi tiết ván).
  - Xong khi: ảnh tướng hiện lúc đang đấu, kết quả, lịch sử; tên dài không tràn ở 390px.
  - Kiểm tra: như G3.
- [~] **G5 — Bách khoa: tướng** (HUY-99: code và kiểm tra xong, chờ Owner bấm thử. Có thêm `/wiki/tier-list` kéo thả S/A/B/C/D)
  - File: `src/pages/wiki/` mới, `src/App.tsx`, `src/components/layout/nav.ts`, `Footer.tsx`, `scripts/e2e-wiki.mjs` mới.
  - Xong khi: `/wiki/heroes` và trang từng tướng đúng mục 6; khách xem được; header không chồng chữ ở 768–1310px (xem `BUGS.md`).
  - Kiểm tra: kiểm tra FE; `e2e-wiki.mjs`, `e2e-roles.mjs`.
- [~] **G6 — Bách khoa: trang bị, ngọc, phép bổ trợ, phù hiệu** (HUY-99: code và kiểm tra xong, chờ Owner bấm thử)
  - File: `src/pages/wiki/`, `scripts/e2e-wiki.mjs`.
  - Xong khi: đạt tiêu chí 4 và 6.
  - Kiểm tra: như G5.
- [ ] **G7 — Thêm Evita vào danh mục tướng** (không cần SQL riêng nữa: sau khi apply `_25`, Super Admin thêm ở Danh mục > Tướng)
  - File: migration số kế tiếp trong `customAOV`, test; Owner duyệt apply riêng.
  - Xong khi: Evita chọn được trong phòng; G1 báo khớp 130 tướng.
  - Kiểm tra: `npm test`, `npm run test:room-flow`.

## Giai đoạn 3D — Trang giới thiệu và đại chiêu chia đội

Owner yêu cầu 15/12/2026: trang kể chuyện dự án cho người ngoài, gửi link đọc được. Nhánh `feat/about-page` (worktree `about-page`, tách từ `origin/dev`). Chia việc: Codex khảo sát và dựng animation, Antigravity chụp ảnh và review chéo, Claude viết trang và nghiệm thu.

- [x] **A1 — Spec và mock đại chiêu** (Codex, 15/12/2026; Owner bỏ review chéo)
  - File: `docs/product/ULTIMATE_SPLIT_ANIMATION.md`, `src/components/domain/ultimate-split/`, khối `ULTIMATE SPLIT (demo)` cuối `index.css`, `scripts/record-ultimate-gif.mjs`, `public/about/ultimate-*.gif`.
  - Xong khi: hai kiểu Thần trận (Ilumia) và Triệu hồi hắc ám (Evita) chạy trên `/gioi-thieu`, chia đội bằng `splitOptimal5v5`, có Bỏ qua và giảm chuyển động, hiệu ứng tự vẽ; có GIF ≤ 3MB.
  - Kiểm tra: kiểm tra FE; unit test của `ultimatePlan`; review chéo của Antigravity.
- [x] **A2 — Ảnh minh họa** (Antigravity, 15/12/2026)
  - File: `scripts/screenshot-about.mjs`, `public/about/*.webp`.
  - Xong khi: đủ ảnh Chia đội nhanh, Phòng (chia đội, đang đấu, kết quả), Cộng đồng (bảng tin, lịch kèo), Giải đấu, hai ảnh điện thoại; mỗi ảnh ≤ 400KB.
- [~] **A3 — Trang `/gioi-thieu`** (Claude; build PASS, chưa soát Playwright 4 khổ vì Owner muốn làm nhanh)
  - File: `src/pages/About.tsx`, `src/App.tsx`, `src/components/layout/Footer.tsx`.
  - Xong khi: route công khai, một h1, không tràn ngang ở 390/768/1280/1440, không lỗi console, nội dung khớp source `dev`.
  - Kiểm tra: kiểm tra FE; Playwright 4 khổ ở mode mock.
- [ ] **A4 — Đưa đại chiêu vào app thật** (sau A1, chờ Owner duyệt spec): Chia đội nhanh, Phòng (`TeamReveal`), Chế độ trình chiếu.

## Giai đoạn 3E — Super Admin

Đặc tả: `SUPER_ADMIN_PROPOSAL.md`, mock `docs/flow-mock/super-admin.html`. Owner duyệt và yêu cầu làm 22/12/2026, trước G2–G4 và V2–V3. FE: nhánh `feat/super-admin`, code ở `src/platform/`, `src/pages/platform-admin/`, `src/api/platformAdmin.ts`, `src/api/platformPublic.ts`, `src/mocks/platformAdmin.ts`. BE: nhánh `feat/super-admin-rpc`, contract `docs/PLATFORM_ADMIN_CONTRACT.md` trong `customAOV`.

- [x] **S1 — Tài khoản và quyền:** cấp, thu quyền Admin; link mời; cấm chat, khóa; xác thực hai bước; nhật ký (`_24`).
- [x] **S2 — Cài đặt:** công tắc, giới hạn, bảo trì (`_24`, `_25`).
- [x] **S3 — Danh mục:** điểm rank, mâm, tướng, trang bị, ngọc, phù hiệu, phép (`_25`).
- [x] **S4 — Giao diện:** bộ màu, logo, chữ, khối trang chủ, ảnh, chân trang; có xem trước và quay lại bản cũ (`_25`).
- [x] **S5 — Kiểm duyệt:** báo cáo, khóa cộng đồng, đóng phòng, hủy giải, gán lại người phụ trách (`_26`).
- [x] **S6 — Thông báo:** thông báo hệ thống, hộp thư ở nút chuông (`_26`).
- [~] **S7 — Apply `_24`–`_26` lên Supabase** (đã apply 24/12/2026, postflight 221/221; đăng nhập, TOTP, sửa Giao diện đã chạy thật; đã merge vào `dev` (FE #42, BE #28); còn thử các màn khác và Preview)
  - Theo `docs/RELEASE_24_26.md` trong `customAOV` (preflight, postflight đã viết và test local 24/12/2026).
  - Xong khi: postflight PASS; Owner đăng nhập, cài TOTP và mở được `/platform-admin` trên Preview.

## Giai đoạn 3F — Khai báo đội hình nhanh (Quick Pick)

Trạng thái, quyết định và task QP1–QP9: `QUICK_PICK_TASKS.md`. Owner duyệt 24/12/2026. Thay G3 và phần "đang đấu" của G4.

## Giai đoạn 4 — Hoàn thiện

- [ ] **F1 — Rà toàn app:** chữ theo `COPY-STANDARD.md`, responsive 390/768/1280/1440, bàn phím, focus, contrast.
- [ ] **F2 — Phát hành:** PR `dev → main` khi Owner duyệt, UAT trên Preview.

## Chờ Owner

- Thử `ngame1137://` trên Safari iPhone và nút Mở Liên Quân trên Android.

## Việc phát sinh

- [~] Cộng đồng: thẻ kèo ở Tổng quan, lịch kèo và tổng kết sau trận (HUY-156, gồm HUY-157 đến HUY-159, nhánh `feat/community-match-night`): xong ở local, chờ Owner bấm thử và duyệt để push.
- [ ] `PageHeader.test.tsx` trường hợp `/wiki/heroes` rớt khi chạy riêng file, xem `BUGS.md`.
- [~] Thêm video nền Murad Chí tôn thần kiếm (HUY-154, nhánh `feat/murad-video`): xong ở local, chờ Owner duyệt để push.
- [~] Làm lại cửa sổ Trình chiếu theo Thiên Quang (HUY-139, gồm HUY-140 đến HUY-144): đã lên `main` 25/12/2026 (PR #61, #62).
  - Còn kiểm: OBS Studio thật, nghe âm thanh, Supabase thật.
- [ ] Trình chiếu dùng ảnh người chơi thật thay ảnh tướng: cảnh đã nhận `Player.photo`, còn phần gửi ảnh và duyệt ảnh.
- [~] Chia đội nhanh: không mất danh sách, quay lại đội hình trước, tên dài, thanh Tier (HUY-133): đã lên `main` 25/12/2026.
- [~] Tối ưu hiệu năng và phân trang (HUY-134, gồm HUY-135 đến HUY-138): PR `customaov-platform` #59 và `customAOV` #35 đã lên `main` 25/12/2026, migration 33 đã apply.
  - Còn kiểm: nhiều người cùng một phòng giải trên Supabase thật; độ nét video 720p trên điện thoại.
- [~] Video nền 1080p, 14 video (HUY-132): đã lên `main` 25/12/2026.
- [x] Làm gọn header và thanh dưới (HUY-98): đã lên `main` (PR #48, #49).
- [x] Nền các trang chạy video (HUY-97): đã lên `main` (PR #48, #49).
- [~] Công tắc "Phát sóng OBS" tắt được OBS v2: migration `_28` và phần web đã code, test local PASS (24/12/2026, nhánh `fix/obs-v2-toggle` ở cả hai repo). Còn lại: apply `_28` trước khi bật `VITE_BROADCAST_V2`.
- [x] Migration `_27` (OBS, PR `customAOV` #27) gọi `install_platform_write_guards()` (24/12/2026, commit `8cd8a6f`, đã apply Supabase). Danh sách migration trong hai bộ test đã đủ `_24`–`_28`.
- [ ] Bốn kịch bản `e2e-community`, `e2e-quick-team`, `e2e-room-flow`, `e2e-room-modes-v2` FAIL cả ở `origin/dev` (040085a): kịch bản cũ hơn giao diện. Cần viết lại theo màn hiện tại.
- [ ] User vẫn tạo được giải: `create_tournament` không kiểm tra vai nền tảng (Owner bảo làm sau).
- [ ] Số liệu người chơi, phòng, giải ở trang chủ là số bịa (`src/mocks/home.ts`): đếm số thật hoặc ẩn.
- [ ] Đổi chữ Chủ, Quản trị cộng đồng thành Trưởng, Phó cộng đồng ở web (chờ Owner). Chưa chốt Phó có được sửa tên, nội quy, chế độ tham gia không.
- [ ] Cấp Super Admin cho Huy Hoàng (chạy trong database, chờ Owner).
- [ ] Trang bị, ngọc, phù hiệu, phép sửa ở Danh mục mới chỉ được lưu; Bách khoa chưa đọc được phần sửa này vì cấu hình công khai chưa trả về nhóm `gamedata` (cần sửa backend).
- [x] Thêm mục mới của bản 29/09/2026: trang bị Khiên thánh quang, Vô ảnh tiễn; phép Dịch chuyển, Ma chủng hắc ám; phù hiệu Sân nhà, Cứu viện (25/12/2026, HUY-99, ở `game-data/overrides.json`). Ma chủng hắc ám giới hạn theo mùa, sang mùa mới thì xem lại.
- [x] Sửa header chồng chữ, thông báo che hộp thoại, tab Cộng đồng, phòng mẫu dùng giao diện cũ (11/12/2026).
- [x] Vai trò theo Huy Hoàng: chỉ Admin tạo phòng, cộng đồng, giải đấu (11/12/2026).
- Thẻ "Tạo phòng nhanh" ở trang chủ: chuyển thành task V6.
- [x] `LoginModal.test.tsx` và `configuration.test.tsx` chập chờn khi máy tải nặng (11/12/2026, xem `BUGS.md`).
- [x] Sửa nốt chữ mời tạo phòng, tổ chức giải ở trang chủ khách, dashboard của User và chân trang (11/12/2026).
- [x] Bảng "Phòng custom đang hoạt động" ở dashboard: chủ phòng, số người, trạng thái thật, nút đúng theo thành viên (11/12/2026, migration `_13` đã apply).

## Bộ ảnh thương hiệu (HUY-110)

- [~] **BA1 — Bộ ảnh gốc:** 6 cúp pixel, logo đội dựng từ chữ cái trong tên, hai cánh chữ V cho bên xanh và bên đỏ. Xem nhanh: `docs/brand-assets/tong-quan.webp`. Owner chọn hướng 2 (chữ số áo đấu) và 4 (pixel) ngày 25/12, sau khi loại bộ động vật cắt mảng và bộ tranh 3D. Ảnh pixel tạo bằng AI, chưa chốt quyền sử dụng; logo đội và hai cánh vẽ tay bằng SVG. Avatar: Owner loại 12 mặt pixel tự nghĩ ra vì không liên quan tướng Liên Quân, giữ 40 chibi cũ và thêm 40 tướng kiểu pixel (Owner duyệt kiểu 25/12); ảnh mặc định lấy từ cả hai bộ. Cúp và logo đội Owner tạm dùng.
- [~] **BA2 — Gắn làm ảnh mặc định (HUY-112):** đã vào `dev` 25/12 (PR #51). Gồm cả biểu tượng bên xanh, bên đỏ thay con sói và con chim. Ảnh trong app ở `base-frontend-web/src/brand/`, chọn ảnh ở `defaults.ts`.
- [~] **BA3 — Màn chọn avatar (HUY-117):** đã vào `dev` 25/12 (PR #51), chờ Owner bấm thử. Hộp Sửa hồ sơ chọn Tướng pixel hoặc Chibi; lưu mã `avatar:<tên file>` vào `profiles.avatar_url`, không cần migration. Không đổi tên file ảnh vì mã nằm trong hồ sơ người dùng.
- [~] **BA3b — Tải ảnh lên, người khác thấy avatar (HUY-118):** code và test local xong 25/12. Backend nhánh `feat/avatars`, migration `20261225_29_avatars.sql` Owner đã duyệt nhưng chưa apply vì kết nối Supabase đang chỉ đọc; chưa apply thì web chạy với avatar mặc định, chưa tải ảnh lên được. PR: web #51, backend #30. Còn: thử hai tài khoản thật.
- [~] **BA3d — Super Admin gỡ ảnh vi phạm (HUY-125):** code và test local xong 25/12, PR web #54, backend #33. Migration `20261225_30_avatar_takedown.sql` Owner đã duyệt, chưa apply, chạy sau `_29`.
- [ ] **BA3c — Màn chọn logo đội:** chưa kiểm RPC đội có nhận mã ảnh có sẵn không.
- [ ] **BA4 — Dọn ảnh cũ:** thay phù hiệu Garena trên OBS (`TEAM_CREST`), chờ Owner duyệt.
