# CustomAOV React frontend

React + TypeScript + Vite + Tailwind v4, dùng chung source cho Mock và Supabase. Standalone Fastify/HTTP API đã retire. Đây là workspace trong monorepo; dependency installation chỉ thực hiện ở root khi được duyệt, không tạo lockfile riêng trong frontend.

## Chạy local

Node theo package.json/CI (CI dùng Node22). Nếu dependencies đã có, từ thư mục này:

```powershell
npm.cmd run build:shared
npm.cmd run dev:mock
# Hoặc, chạy riêng khi server trước đã dừng:
npm.cmd run dev:supabase
```

Vite dùng cổng5174 và strictPort. Kiểm tra server đang chạy trước khi mở thêm; không tự dừng tiến trình người dùng. Hai mode scripts không có predev hook riêng nên cần shared build khi packages outputs chưa có. Default dev/build giữ nguyên.

- `.env.mock` được commit, chọn `VITE_DATA_SOURCE=mock`. Mock Auth/Room/domain không gọi Supabase Production.
- `.env.supabase.local` ignored, chứa selector supabase và Supabase URL/publishable client key được cấp. Không in/commit credentials; không dùng service-role key.
- Vite cũng đọc `.env.local`; process-level variables có thể override mode files. Kiểm tra conflict bằng tên biến/selector, không log key/token. Không tự rewrite cấu hình local.
- Source thiếu/sai hoặc `api` hiển thị lỗi cấu hình, không tự fallback Mock. Xem [architecture separation](../docs/product/ARCHITECTURE_SEPARATION.md); các đoạn REST trong [frontend boundaries](../docs/product/FRONTEND_BOUNDARIES.md) chỉ còn là lịch sử.

Supabase mode dùng Auth/Profile/Room thật. Features chưa tích hợp theo `src/api/sources.ts` vẫn demo; Community/Tournament Mock không phải dữ liệu Production. Không chạy mutation fixtures trên Production chỉ vì localhost đang dùng Supabase.

## Kiến trúc và quyền

Routes ở `src/App.tsx`; adapter selection ở `src/api/source.ts`, `sources.ts`, `adapters.ts`; Mock fixtures/state ở `src/mocks/`; reusable UI/layout ở `src/components/`. Shared packages `@customaov/team-core` và `@customaov/contracts` cung cấp algorithms/contracts; không nhân bản trong component.

Guest dùng Quick Team/public discovery; User tham gia; Admin tổ chức theo ownership; Super Admin dùng capabilities thật. Mock persona switch không cấp quyền Supabase. Route guards không thay RPC/RLS authorization.

Room Modes v2 đã được PO chấp nhận; START khóa roster/team theo Game, Hero/Lane khóa sau confirm thành công. Community/Tournament còn Mock groundwork; UI tồn tại không đồng nghĩa hosted acceptance hoàn chỉnh.

## Verification

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test -- --run
npm.cmd run build
npm.cmd run build -- --mode supabase
```

Supabase-mode build chỉ compile; không xác nhận Auth/PostgREST/Realtime hoặc hosted E2E. Nếu process environment override selector, dùng process-local selector đúng mode và khôi phục sau build; không sửa env files.

Tại root monorepo: `npm.cmd run build`, `npm.cmd run lint`, `npm.cmd test` để kiểm tra mọi workspace; thêm `git diff --check`. Có hai warnings AppContext đã biết; không tăng warnings hoặc xóa test để làm xanh kết quả.

Browser fixtures là Node/Playwright scripts trong scripts; kiểm tra target URL/mode trước khi chạy. Chỉ Mock/local disposable cho mutations. Screenshots/logs/dist/local env tiếp tục ignored; không xóa evidence lịch sử.

## Hướng dẫn và release

- [AGENTS](../AGENTS.md), [CONTRIBUTING](../CONTRIBUTING.md): conventions và workflow feat/fix/chore →dev →main.
- [Room Modes release](../docs/product/ROOM_MODES_RELEASE_FINALIZATION.md), [migration register](../docs/product/ROOM_MODES_RELEASE_REGISTER.md): SQL đã áp dụng, không replay.
- [Vercel playbook](../docs/VERCEL_CI_CD.md): deployment do người phụ trách khác quản lý. Actual deployed commit/Preview acceptance cần evidence riêng.
