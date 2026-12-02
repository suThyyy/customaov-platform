# CustomAOV — hướng dẫn vận hành repository

## Phạm vi và kiến trúc

- Đọc yêu cầu hiện tại, Git status và hướng dẫn thư mục liên quan trước khi sửa. Bảo toàn thay đổi có sẵn; không mở rộng phạm vi ngoài task được duyệt.
- `base-frontend-web/`: React, TypeScript, Vite, React Router và Tailwind v4. Routes ở `src/App.tsx`, adapters ở `src/api/`, Mock domain/fixtures ở `src/mocks/`.
- `packages/team-core/`: thuật toán chia đội; `packages/contracts/`: domain Zod/types dùng bởi UI/Mock. Giữ contracts cần thiết dù REST service đã retire; không nhân bản thuật toán trong component.
- Repository `customAOV` sở hữu Supabase SQL/RPC/RLS, security và verification dependencies. Fastify/Drizzle service đã retire khỏi Frontend; historical Drizzle SQL được archive trong Backend, không apply vào Supabase.
- Contract Supabase/Room: [Supabase contracts](docs/product/SUPABASE_CONTRACTS.md), [Room Modes plan](docs/product/ROOM_MODES_IMPLEMENTATION_PLAN.md), [release register](docs/product/ROOM_MODES_RELEASE_REGISTER.md). Đối chiếu source thực tế khi tài liệu lịch sử khác implementation.
- Không sửa `_old_web_DO_NOT_EDIT/` hoặc `web_backup_*/`. Các thư mục `docs/dac-ta`, `design-api`, `nghiep-vu`, `tich-hop`, `hdsd`, `json`, `pdf` và `HUONG-DAN-AP-DUNG.md` chỉ là mẫu trình bày, không phải product requirements.
- Nếu dùng nhiều agent, theo [Orca orchestration](docs/orchestration/ORCHESTRATION.md), [state](docs/orchestration/STATE.md) và checkpoint task. Không tự suy ra yêu cầu dùng nhiều agent cho mọi task.

## Git và an toàn Production

- Tạo branch `feat/*`, `fix/*` hoặc `chore/*` từ `origin/dev` mới xác minh; review PR vào `dev`, sau đó PR `dev → main` khi được duyệt. Không commit trực tiếp main. Xem [CONTRIBUTING](CONTRIBUTING.md).
- Trước checkout/merge/cleanup: kiểm tra working tree, untracked/ignored files, ancestry và worktrees. Branch không bảo vệ file untracked. Không discard, reset, clean, force-push, xóa branch/worktree hoặc sửa history nếu chưa được cho phép rõ ràng.
- Commit, push, PR, merge và deployment tuân theo authorization của task hiện tại. Dev/main có thể kích hoạt deployment; không suy từ local build rằng đã deploy thành công.
- Không commit/log credentials, JWT, session, local env, private Production exports, diagnostic logs hoặc generated outputs. Public client configuration không phải quyền ghi Production.
- Không chạy Production mutation, DDL, migrations, Auth/RLS/gate/config changes hoặc test nghiệp vụ trên Production nếu chưa được duyệt riêng. Không dùng service-role key để vượt hạn chế MCP.
- SQL đã apply phải giữ nguyên bytes/checksums. Room Modes đã apply theo thứ tự **01–07 → 09 → 08**; Git publication không cho phép replay. Giữ verification scripts, historical evidence và Admin Correction Runbook trong Backend.
- Không cài dependencies, Docker/WSL, thay đổi máy hoặc cấu hình môi trường ngoài phạm vi được duyệt. Không thêm thư viện khi chưa được duyệt. Không nhúng đường dẫn máy cá nhân vào code.

## Data modes, roles và nghiệp vụ

- Cùng một React source hỗ trợ đúng `mock`, `supabase`; mode `api` đã retire và phải báo lỗi cấu hình. Không tự đổi mode hoặc tạo codebase riêng theo mode.
- Từ `base-frontend-web/`: `npm.cmd run dev:mock` hoặc `npm.cmd run dev:supabase`. Nếu shared outputs chưa có, chạy `npm.cmd run build:shared` trước. Kiểm tra server cổng 5174 trước khi mở thêm; không tự dừng server người dùng.
- `.env.mock` chứa selector Mock; Supabase credentials ở `.env.supabase.local` ignored. Vite còn đọc `.env.local` và process environment; kiểm tra precedence mà không in key/token.
- Source thiếu/không hợp lệ là lỗi cấu hình, **không tự fallback Mock**. Supabase dùng Auth/Profile/Room thật; features chưa tích hợp theo `src/api/sources.ts` vẫn demo và phải hiển thị ranh giới dữ liệu mẫu. Không khôi phục HTTP/CSRF/WebSocket transport cũ để làm tính năng mới.
- Mock không gọi Supabase Production; persona/session/persistence Mock không được giả session hoặc quyền Supabase. Dùng dữ liệu ổn định, nhất quán trong `src/mocks/`; ngày fixture cố định chỉ áp dụng fixture tương ứng.
- Guest dùng Quick Team/public discovery; User tham gia; Admin tổ chức theo ownership; Super Admin quản trị theo capabilities thật. Role selector không cấp quyền Production. `RequireAuth`/`RequireRole` không thay thế RPC/RLS authorization.
- Routes/redirect theo `src/App.tsx` và `loginHref`; giữ `next` qua login, kiểm tra Guest/User/owner và nonowner Admin/Super Admin. Quick Team công khai, không tạo Room/Queue.
- Room Modes v2: NORMAL/COMPETITIVE BO1/3/5/7, authoritative Queue/version/receipts và per-Game snapshots. START khóa roster/team; Hero/Lane editable tới confirm kết quả thành công. Không sửa HUY-23/Quick Team hoặc legacy compatibility ngoài task.
- Community/Tournament có Mock groundwork, không đồng nghĩa Backend/hosted acceptance hoàn chỉnh. Không toast thành công nếu mutation không cập nhật authoritative state. Host-reported results không phải game-verified.

## UI, accessibility và regression constraints

- Giữ màu/font và shared components/layout hiện có. Tokens ở `base-frontend-web/src/index.css` (`@theme`, không có Tailwind config riêng).
- Typography: `text-xs`, `text-sm`, `text-base`, `text-lg`, `text-2xl`, `text-4xl`; `text-stat` chỉ cho số KPI. Spacing 4/8/12/16/24/32/48/64px; `rounded-btn`, `rounded-card`, `rounded-full`. Không thêm `text-[Npx]`, `rounded-[Npx]` hoặc spacing px tùy ý.
- Container page1200px, wide1440px cho Room; trang con không bọc Container lần hai trong AppShell. Tối đa một CTA gold đặc mỗi viewport nội dung; giữ ngoại lệ global navigation và CTA đầu/cuối trang dài.
- Banner lớn cho landing/chi tiết giải; trang nội bộ dùng PageHeader. Flex/grid children có `min-w-0`, bảng/bracket dùng `relative overflow-x-auto`; không hardcode chiều cao nội dung hoặc cắt ellipsis tiêu đề/tab. Mô tả dài bị cắt phải có tooltip.
- Copy tiếng Việt; nhãn form/button/icon, focus, keyboard, dialog semantics và reduced motion rõ ràng. Mỗi trang một h1; lists có loading/error/retry/empty states phù hợp adapter, không giả trạng thái network thật bằng Mock query.
- Contrast WCAG AA: chữ thường ≥4.5:1, chữ lớn ≥3:1; text trên ảnh cần overlay, team backgrounds dùng foreground tokens phù hợp. Không page-level horizontal overflow.
- Giữ Modal focus (`onClose` ổn định), skip link và route focus; tránh phá sticky bằng ancestor overflow. Auth/navigation transitions phải giữ redirect/session hiện có. Chi tiết workaround ở historical notes; xác minh còn áp dụng trước khi sửa.
- `cn()` không merge class conflicts. Giữ tests/selector expectations theo hành vi thực tế; không xóa test hoặc giảm security assertions để đạt PASS.
- Sửa file trực tiếp bằng editor/patch; không dùng script tạm/Python rewrite hàng loạt source/tài liệu. Chỉ deprecate/remove file sau khi kiểm tra references và được duyệt scope.

## Kiểm tra và MCP

- Root: `npm.cmd run build`, `npm.cmd run lint`, `npm.cmd test`. Frontend: `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test -- --run`, `npm.cmd run build`; thêm Supabase-mode build khi liên quan. Chạy `git diff --check`, secret/allowlist checks và migration checksums khi phù hợp.
- AppContext có hai lint warnings đã biết; yêu cầu0 errors, không tăng warnings. Checks phải phù hợp thay đổi; không gắn PASS cho lịch sử hoặc checks chưa chạy.
- UI/auth/routes thay đổi: dùng Node/Playwright scripts hiện có trong `base-frontend-web/scripts/`; không giả định có `@playwright/test`. Chỉ Mock hoặc backend local/disposable đã xác minh cho mutations. Giữ screenshots/evidence ignored; không xóa ảnh lịch sử.
- Responsive390/768/1280/1440; thêm375 khi so baseline UI refactor. Git Bash cần `MSYS_NO_PATHCONV=1` khi truyền route bắt đầu bằng slash.
- Chrome DevTools MCP: UI, Console/Network, responsive trên đúng URL/mode. Supabase MCP: mặc định chỉ đọc metadata theo task và kiểm tra project scope. Linear MCP: chỉ cập nhật issues/evidence khi được cho phép, không suy local PASS thành hosted acceptance. Vercel MCP: chỉ inspect/deploy/config khi task cho phép, không expose secrets.
- Báo riêng source/unit PASS, disposable PostgreSQL PASS, Supabase runtime integration và hosted Preview/Production E2E. Thiếu tool/runtime/fixture ghi BLOCKED/NOT RUN; không dùng Production hoặc Mock để giả E2E.
- Deployment procedures ở [Vercel playbook](docs/VERCEL_CI_CD.md); database/recovery procedures ở release register và Backend runbook. Repo dự kiến dev Preview/main Production; actual mapping/deployed SHA cần evidence riêng. Vercel do người phụ trách khác quản lý trong cleanup này.

## Hướng dẫn lịch sử

Phase B theo quyết định PO thay thế hướng dẫn Phase A về giữ API mode: xem [architecture separation](docs/product/ARCHITECTURE_SEPARATION.md). Checkpoint Phase A được giữ trong Git; nguyên bản UI archive bên dưới không thay đổi.

[UI_REFACTOR_NOTES.md](docs/ui-refactor/UI_REFACTOR_NOTES.md) lưu **nguyên byte AGENTS.md trước cleanup**. Đây là lịch sử UI tháng11/2026, không phải chỉ thị toàn cục mới. Giữ [checklist](docs/ui-refactor/UI_UX_CHECKLIST.md) và [changelog](docs/ui-refactor/CHANGELOG-UI.md).

Quy tắc chuyển khỏi active instructions: thứ tự/điểm dừng Phase4–5 đã hoàn tất; luôn dùng tài khoản suthy; cố định mọi fixture ở15/11/2026; danh sách8 giải/8 screenshot routes và selectors cũ; menu Community “Sắp có”; guard cũ áp mọi rooms routes; đường dẫn backup thay git diff; ghi chú file đã xóa. Chúng không mô tả đầy đủ routes, roles, data modes và Room Modes hiện hành. Không mất nội dung: tra nguyên bản trong archive; dùng current source/contracts cho task mới.
