@AGENTS.md

## Quy trình dự án

Dự án áp dụng "Quy trình dự án cá nhân" trong CLAUDE.md toàn cục của Owner. File trạng thái nằm ở `docs/project/` (`TASKS.md`, `HANDOFF.md`, `WORKLOG.md`, `BUGS.md`), không phải `docs/`, vì `docs/handoff.md` có sẵn trùng tên trên Windows.

- Đầu phiên: đọc `docs/project/HANDOFF.md`, `docs/project/TASKS.md`, `git log --oneline -10`.
- Spec giao diện: `docs/flow-mock/` (mở `index.html`), câu chữ theo `docs/flow-mock/COPY-STANDARD.md`.
- Mỗi task một nhánh từ `origin/dev` vừa fetch, một worktree; root checkout giữ ở `main`.

## Lệnh

- Frontend (`base-frontend-web/`): `npm.cmd run dev:mock`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test -- --run`, `npm.cmd run build`.
- Root: `npm.cmd run build`, `npm.cmd run lint`, `npm.cmd test`.
- Backend (worktree repo `customAOV`): `npm test`, `npm run test:room-modes`, `npm run test:foundation`.
