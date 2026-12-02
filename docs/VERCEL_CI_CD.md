# CI/CD và triển khai CustomAOV trên Vercel

> Phase B local amendment: root build/lint/test now cover React + team-core + contracts only. Fastify workspace and API integration tests are retired. GitHub Actions and Vercel configuration files are unchanged; the existing `verify` job consumes the updated root scripts. No deployment or live mapping verification was performed in Phase B.

> Cập nhật 02/12/2026: Vercel project `customaov-platform` (team `suthy`) đã được tạo từ repo `suThyyy/customaov-platform` và deploy Production thành công. Xem [Trạng thái triển khai](#trạng-thái-triển-khai). Ghi chú ngày 01/12/2026 về việc Vercel do người khác quản lý không còn mô tả project này.

Kiến trúc: một Vercel Project kết nối GitHub, `dev` dùng Preview/QA và `main` dùng Production.

| Thao tác | GitHub Actions | Vercel |
| --- | --- | --- |
| Mở hoặc cập nhật PR từ `feat/*` vào `dev` | Chạy job `verify` | |
| Merge hoặc push vào `dev` | Chạy job `verify` | Build và deploy Preview |
| Mở hoặc cập nhật PR từ `dev` vào `main` | Chạy job `verify` | |
| Merge PR vào `main` | Chạy lại job `verify` | Build và deploy Production |

Job `verify` chạy build, lint, typecheck và unit test của frontend, team-core và contracts. Sau khi Preview trên `dev` đã được kiểm thử, mở PR `dev` → `main` và đợi `verify` PASS trên PR trước khi merge. GitHub Actions và Vercel cùng nhận sự kiện push, vì vậy việc kiểm tra trước khi merge là bước chặn phát hành.

## Thiết lập ban đầu

1. Trong Vercel, import đúng repo **`suThyyy/customaov-platform`**. Repo `suThyyy/customAOV` là Backend (SQL/RPC/RLS), không có frontend và build sẽ lỗi `vite: command not found`. Chọn **Root Directory** là gốc repo (`./`) và **Production Branch** là `main`. [Vercel Git deployments](https://vercel.com/docs/git)
2. Dùng [`vercel.json` ở gốc repo](../vercel.json). File này chạy `npm ci`, build bằng `npm run build --workspace base-frontend-web`, xuất `base-frontend-web/dist` và cấu hình SPA rewrite để URL con tải lại được. Không override Build, Output hoặc Install Command trên dashboard.
3. Trong **Settings → Environment Variables**, cấu hình riêng cho **Preview** và **Production**. `VITE_DATA_SOURCE` là bắt buộc. Nếu thiếu biến này, ứng dụng báo lỗi cấu hình và không tự chuyển sang Mock. Khi build, Vercel không đọc `.env.mock`, còn `.env.local` không có trên Git.
   - Demo: `VITE_DATA_SOURCE=mock`.
   - Supabase: `VITE_DATA_SOURCE=supabase`, `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` (chỉ anon/publishable key, không dùng service-role key).
   - Biến `VITE_*` được nhúng lúc build, nên sau khi đổi biến phải chạy **Redeploy**.
4. Trong **Settings → General**, đặt **Node.js Version** là `22.x` cho khớp CI.
5. Với mode Supabase, thêm domain Vercel vào Supabase **Authentication → URL Configuration** (Site URL / Redirect URLs). Đây là thay đổi cấu hình Auth trên Production, cần người phụ trách duyệt.
6. Trên GitHub, quản trị viên bảo vệ `main` bằng **Require a pull request before merging** và **Require status checks to pass before merging**. Chọn job `verify` làm check bắt buộc. [GitHub branch protection](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
7. Sau khi merge vào `dev`, kiểm tra Vercel hiển thị deployment **Preview** từ commit mới, rồi mở và tải lại trực tiếp `/tournaments`. Sau khi PR `dev` → `main` đạt yêu cầu, merge và kiểm tra commit của **Production** trên domain chính.

## Xử lý lỗi build thường gặp

| Log | Nguyên nhân | Cách xử lý |
| --- | --- | --- |
| `vite: command not found` | Import nhầm repo Backend `customAOV` | Tạo project từ `customaov-platform` |
| `Cannot find module '@customaov/team-core'` | Lockfile có link workspace trỏ ra ngoài repo (đã sửa ở [PR #16](https://github.com/suThyyy/customaov-platform/pull/16)) | Khai báo package nội bộ bằng `"*"` thay vì `file:../...`; kiểm tra bằng clone sạch + `npm ci` + build |
| Trang báo `Cần cấu hình VITE_DATA_SOURCE...` | Thiếu biến môi trường | Thêm biến rồi Redeploy |

## Kiểm tra deployment bằng Vercel MCP

MCP cho phép agent tra deployment và đọc log trong phạm vi quyền đã cấp. Git integration của Vercel tự chạy pipeline khi có thay đổi trên các nhánh đã cấu hình. Để kết nối MCP trên Windows, chạy lệnh dưới đây và hoàn tất OAuth nếu được yêu cầu. [Vercel MCP](https://vercel.com/docs/agent-resources/vercel-mcp)

```powershell
codex.cmd mcp add vercel --url https://mcp.vercel.com
codex.cmd mcp list
```

## Trạng thái triển khai

Kiểm tra ngày 02/12/2026 qua GitHub commit status và trình duyệt headless:

| Mục | Evidence |
| --- | --- |
| Vercel project | `suthy/customaov-platform` |
| Production domain | https://customaov-platform.vercel.app |
| Production SHA | `1fa60ed` (merge [PR #17](https://github.com/suThyyy/customaov-platform/pull/17) `dev` → `main`), Vercel status `success` |
| Data mode trên Production | `supabase` (quan sát qua request tới Supabase project, không đọc giá trị biến) |
| Smoke Production | `/`, `/tournaments`, `/quick-team` trả 200, h1 đúng, không có lỗi cấu hình; reload trực tiếp `/tournaments` không 404 |
| `dev` | Merge commit `d3d346b` có Vercel status `success` |
| GitHub branch protection | `protected=false` cho `dev` và `main`; mục 6 vẫn là chính sách đề xuất |

Vấn đề còn mở:

- Khách chưa đăng nhập mở trang chủ thì Console có lỗi `401 permission denied for function read_room_capabilities`. Anon key hợp lệ; nguyên nhân là RPC chỉ cấp quyền cho `authenticated` trong khi frontend gọi cả khi chưa đăng nhập. Cần task riêng.
- Nhánh `fix/team-core-workspace-link` cũng nhận Vercel status `success`, dù `vercel.json` đặt `"**": false`. Cần kiểm tra trong Vercel dashboard xem nhánh ngoài `dev`/`main` có thực sự tạo Preview hay không.
- Chưa xác minh Preview acceptance cho HUY-38; không suy GitHub CI hoặc Production smoke thành acceptance.

Lịch sử: cấu hình được đưa vào [PR #10](https://github.com/suThyyy/customaov-platform/pull/10); release Room Modes xem [release closeout](product/ROOM_MODES_RELEASE_FINALIZATION.md).
