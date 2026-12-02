# CI/CD và triển khai CustomAOV trên Vercel

> Phase B local amendment: root build/lint/test now cover React + team-core + contracts only. Fastify workspace and API integration tests are retired. GitHub Actions and Vercel configuration files are unchanged; the existing `verify` job consumes the updated root scripts. No deployment or live mapping verification was performed in Phase B.

> Cập nhật sau Git release01/12/2026: Vercel do người phụ trách khác quản lý và ngoài phạm vi cleanup. Phần dưới mô tả cấu hình dự kiến trong repo và procedure tham khảo, không xác nhận mapping thực tế hay deployment đang hoạt động. `vercel.json` cho phép dev/main, tắt các branch khác; actual Production Branch/project/env/deployed SHA cần evidence riêng. Không thay deployment config trong cleanup.

Kiến trúc dự kiến: một Vercel Project kết nối GitHub, `dev` dùng Preview/QA và `main` dùng Production.

| Thao tác | GitHub Actions | Vercel |
| --- | --- | --- |
| Mở hoặc cập nhật PR từ `feat/*` vào `dev` | Chạy job `verify` | |
| Merge hoặc push vào `dev` | Chạy job `verify` | Build và deploy Preview |
| Mở hoặc cập nhật PR từ `dev` vào `main` | Chạy job `verify` | |
| Merge PR vào `main` | Chạy lại job `verify` | Build và deploy Production |

Job `verify` chạy build, lint, typecheck, unit test và integration test. Sau khi Preview trên `dev` đã được kiểm thử, mở PR `dev` → `main` và đợi `verify` PASS trên PR trước khi merge. GitHub Actions và Vercel cùng nhận sự kiện push, vì vậy việc kiểm tra trước khi merge là bước chặn phát hành.

## Thiết lập ban đầu

1. Trong Vercel, kết nối repo GitHub, chọn **Root Directory** là gốc repo và **Production Branch** là `main`. [Vercel Git deployments](https://vercel.com/docs/git)
2. Dùng [`vercel.json` ở gốc repo](../vercel.json). File này chạy `npm ci`, build bằng `npm run build --workspace base-frontend-web`, xuất `base-frontend-web/dist` và cấu hình SPA rewrite để URL con tải lại được.
3. Trong **Settings → Environment Variables**, cấu hình riêng cho **Preview** và **Production**. Với bản demo, đặt `VITE_DATA_SOURCE=mock` cho cả hai. Với Supabase, đặt `VITE_DATA_SOURCE=supabase`, `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` của môi trường tương ứng. Chạy lại deployment sau khi đổi biến.
4. Trên GitHub, quản trị viên bảo vệ `main` bằng **Require a pull request before merging** và **Require status checks to pass before merging**. Chọn job `verify` làm check bắt buộc. [GitHub branch protection](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
5. Sau khi merge cấu hình vào `dev`, kiểm tra Vercel hiển thị deployment **Preview** từ commit mới, rồi mở và tải lại trực tiếp `/tournaments`. Sau khi PR `dev` → `main` đạt yêu cầu, merge và kiểm tra commit của **Production** trên domain chính.

## Kiểm tra deployment bằng Vercel MCP

MCP cho phép Codex tra deployment và đọc log trong phạm vi quyền đã cấp. Git integration của Vercel tự chạy pipeline khi có thay đổi trên các nhánh đã cấu hình. Để kết nối MCP trên Windows, chạy lệnh dưới đây và hoàn tất OAuth nếu được yêu cầu. [Vercel MCP](https://vercel.com/docs/agent-resources/vercel-mcp)

```powershell
codex.cmd mcp add vercel --url https://mcp.vercel.com
codex.cmd mcp list
```

## Trạng thái triển khai

Cấu hình được đưa vào [PR #10](https://github.com/suThyyy/customaov-platform/pull/10). Room Modes Git release đã merge dev/main và GitHub CI PASS; xem [release closeout](product/ROOM_MODES_RELEASE_FINALIZATION.md) cho SHA và run links. Vercel MCP trong scope game-hub19 chưa hiển thị project tại checkpoint release nên không xác minh được Preview/Production URL hay deployed SHA; không suy GitHub CI thành deployment PASS. HUY-38 giữ In Review chờ Preview acceptance.

GitHub API kiểm tra01/12/2026 trả `protected=false` cho dev/main. Hướng dẫn protection ở trên là chính sách đề xuất, không phải setting đã enforce; cleanup không chỉnh protection, GitHub Actions hoặc Vercel configuration.
