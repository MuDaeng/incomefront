# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Frontend for the **income** dividend-portfolio API (NestJS backend: https://github.com/MuDaeng/income). Vite 8 + TypeScript, MUI 9 (`@mui/material`, `@mui/x-charts`, `@mui/x-date-pickers`), TanStack Query 5, React Router 7, dayjs. UI text is Korean.

화면별 동작은 `docs/screens/`, 백엔드 API 동작은 `../income/docs/api/`에 있다. 작업에 필요한 파일만 읽는다.

- `docs/screens/common.md` — 기간 선택(`DateRangeBar`), 세전·세후 토글, 표 정렬, 탭 URL, 종목 표 세부 규칙, primary 색 사용처, 429 처리
- `docs/screens/dashboard.md` — 대시보드: 보유 종목 표 정렬, 자산 구성 카드(원금 탭)
- `docs/screens/returns.md` — 기간 수익률: 요약 카드, 기준금액, 월별 추이
- `docs/screens/dividends.md` — 배당금: 탭, 배당금 순위, 배당 지표, 배당으로 원금 회복
- `docs/screens/security-detail.md` — 종목 상세: 카드, 매수 내역 표, 캔들 차트, 배당 이력
- `docs/screens/purchase-dialogs.md` — 매수 등록·매도·일괄매도·환율 수정·삭제 대화상자
- `docs/screens/accounts.md` — 계좌 관리, 계좌 필터(`?accountId=`), 계좌 칩, 계좌 이동
- `docs/screens/broker-import.md` — 일괄등록(토스·한국투자·키움)
- `docs/screens/admin.md` — 관리자 메뉴와 탭 페이지(배치·시세 조회·토큰·감액배당)

## Working rules

- Reply in Korean: progress updates, questions and final reports. Code identifiers and technical terms stay as-is.
- Git branch strategy. The default branch is `master`.
  - "커밋해줘" → create a short-lived branch off `master` (`feature/<topic>`, `fix/<topic>`, or `docs/<topic>`) and commit there. Don't commit directly on `master`, even if the request says "커밋하고 master에 푸시해줘": commit on a branch first, then merge, so `master` only moves through the merge step.
  - "머지하고 push하고 브랜치 삭제해줘" (or a request to push to `master`) → `git merge --ff-only <branch>` into `master`, `git push origin master`, then delete the branch locally (`git branch -d`) and on the remote if it was pushed. If `master` has moved and fast-forward fails, stop and ask instead of creating a merge commit.
  - After committing, offer the merge/push/delete step and wait for the request.
  - 관리자 세션의 `frontend` 에이전트로 실행될 때는 커밋 시점·로그·머지 제안을 에이전트 정의가 정한다.
  - `.env.production` is committed (it holds only the public `VITE_API_URL`; keep secrets out of it, since `VITE_*` values are bundled into the client anyway). `.env.local` / `.env.*.local` and `claude-output.md` are gitignored and stay uncommitted. IDE files (`.idea/`) stay out of commits.
- Conversation log: `claude-output.md` at the repo root (gitignored, not committed). It exists so the user can recall the conversation later; they read it in WebStorm.
  - After every turn, append the user's message verbatim as a `>` quote under `## 사용자`, then the reply exactly as shown to the user under `## Claude`. Newest at the bottom.
  - Clarifying questions and answers go under `## Claude (질문)` / `## 사용자 (답변)`. Short replies are logged too.
  - Leave git turns out entirely: commit, push, merge, branch-delete and PR requests and their replies are not logged (neither the request nor the result).
  - Group each session's turns under `# 대화 기록: <topics> (<YYYY-MM-DD>)`, separated from the previous session by `---`.
- CI (`.github/workflows/ci.yml`) runs on every push to `master` and every PR: `npm ci`, `npx tsc --noEmit -p .`, `npm run lint`, `npx vitest run`, `npm run build` (Node 22). Lint runs with `--max-warnings 0`, so ESLint warnings fail CI; keep lint warning-free.
- GitHub Actions (`@claude` on issues/PRs, `.github/workflows/claude.yml`). Only the repo owner/members/collaborators can trigger it. When running there, skip the `claude-output.md` log, commit on the `claude/issue-…` branch the action created (don't push to `master`), and run the type-check, tests and build before committing. The workflow needs the `CLAUDE_CODE_OAUTH_TOKEN` repo secret and the Claude GitHub App installed on this repo.

## Commands

- `npm start` — dev server on http://localhost:3000 (`strictPort`, so it fails instead of picking another port). Backend is expected at `VITE_API_URL` (default `http://localhost:8080`, set locally in the gitignored `.env.local`; there is no `.env`). The backend's CORS and post-login redirect target must be `http://localhost:3000` for local login and cookies to work. 3000이 쓰이고 있으면 그 서버를 그대로 쓰고 끄지 않는다. 다른 포트(3001)로 띄우면 Google 로그인이 3000으로만 돌아와 로그인을 확인할 수 없다.
- `npm run build` — `tsc --noEmit` then `vite build` into `build/` (`vite.config.ts` `outDir`). `vercel.json` sets `framework: vite`, `buildCommand: npm run build` (the Vercel project settings still hold a `react-scripts build` command, which this overrides), `outputDirectory: build` and the SPA rewrite to `/index.html` that deep links like `/auth/callback` need. Env: Vite's default `VITE_` prefix, read as `import.meta.env.VITE_*` (typed in `src/vite-env.d.ts`; the Vercel project env must be named `VITE_API_URL` too). Vite gives `.env.production` precedence over `.env.local`, so a local build points at `https://api.mudaeng.online` (use `.env.production.local` to override). The build does not run ESLint, so run `npm run lint` before committing.
- `npm run lint` — ESLint 9 flat config (`eslint.config.js`: `@eslint/js` + `typescript-eslint` recommended, `react-hooks`, `import/first`, plus `no-eval`/`no-implied-eval`/`no-new-func` and `no-restricted-syntax` for HTML injection and the primary hex), `--max-warnings 0`.
- `npx tsc --noEmit -p .` — type-check only (faster than a build). Covers `src/`, `test/` and `vite.config.ts`.
- `npx vitest run` — run tests once (`npm test` is watch mode). Single file: append its path (e.g. `test/lib/format.test.ts`); single test: append `-t "<name>"`.
  - Test files live in `test/` beside `src/`, mirroring the `src/` path: `src/lib/format.ts` → `test/lib/format.test.ts`. Import the code under test relatively through `src` (e.g. `../../src/lib/format`). `vite.config.ts` `test.include` only matches `test/**`, so a `*.test.ts` placed under `src/` doesn't run. The setup file is `src/setupTests.ts` (jest-dom matchers).
  - Vitest runs with `globals: true` (`describe`/`it`/`expect`/`vi` need no import; tsconfig `types` has `vitest/globals`). Mock types come from `vitest` (`import type { Mock, MockInstance } from 'vitest'`). Use `vi.*`, not `jest.*`.
  - Page tests live in `test/pages/<Page>.test.tsx` and render the real page with the real query hooks. Each file replaces only `request` at the top: `vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));`, then `mockApi({ 'GET /balance': …, 'PATCH /accounts/1/type': … })` (`test/testUtils.tsx`; a value, a function of the request options, or an `apiError(status, msg)`; unknown requests fail) and `requestCalls(method, path)` to assert `query`/`body`. `renderPage(ui, { route, path, outletContext })` wraps the app providers, a `MemoryRouter` and the `useLayout()` outlet context. Response builders live in `test/fixtures.ts`. MUI selects: `fireEvent.mouseDown(combobox)` then click the `option` (use `findByRole` when options load async; `selectOption` helper otherwise).
  - `vite.config.ts` `test.alias` maps `@mui/x-charts/*` to the stub `test/mocks/xCharts.tsx` (charts need layout that jsdom lacks, so page tests check numbers/text, not charts). `testTimeout` is 20 s because page tests render real MUI dialogs.

## Toolchain constraints

- Build toolchain: Vite 8 (`@vitejs/plugin-react`), Vitest 5 + jsdom, ESLint 9, TypeScript 5.9 (MUI 9 type definitions need TS 5). `package.json` has `"type": "module"`. There is no `.npmrc`; peer dependencies resolve without `legacy-peer-deps`.
- MUI 9 removed deprecated props: use `slotProps` (`slotProps.input`, `slotProps.htmlInput`, `slotProps.textField`, `slotProps.transition`, `slotProps.primary: { sx }`) instead of `InputProps` / `TransitionProps` / `primaryTypographyProps`. `Grid` uses `size={{ xs, md }}`.

## Architecture

Folder roles: `src/api/` (backend calls), `src/auth/`, `src/components/` (shared UI and dialogs), `src/pages/` (one file per route), `src/lib/` (pure helpers).

- Every backend call goes through a hook in `src/api/queries.ts`; pages and components don't call `fetch` or `request` directly. A new endpoint means a hook + a `queryKeys` entry there + a response type in `types.ts`.
- Mutations invalidate through the shared key prefix instead of refetching individual queries from components. All balance-related keys share the `['balance']` prefix (including `GET /accounts`, since registering can create an account); the register and sell mutations invalidate it so dashboard, purchases, dividends and returns refresh together.
- Pure logic (formatting, validation, date math) goes in `src/lib/` so it can be unit-tested from `test/lib/`.

**API layer (`src/api/`)**
- `client.ts` is the only `fetch` wrapper. The access token lives in memory only; the refresh token is an httpOnly cookie (`path=/auth`) set by the backend, so every request uses `credentials: 'include'`. On a 401 it calls `/auth/reissue` once and retries.
  - `/auth/access` and `/auth/reissue` share a single in-flight promise. The backend keeps one refresh-token session per login/device and rotates it on reissue, so two concurrent reissues would make the second one 401 and log the user out. (Logging in on another device doesn't log this browser out.)
  - A 429 from `/auth/reissue` must not log the user out (`request()` rethrows it); a 429 on silent login sets `autoLoginError`, shown on the login page.
  - Nest error bodies (`message: string | string[] | issue[]`) are normalized into `ApiError.message`.
- `types.ts` mirrors the backend DTOs. All amounts, quantities and rates are decimal strings (KRW integers, USD 6 decimals, rates in % with 2 decimals). Convert with `toNumber` / the `format*` helpers in `src/lib/format.ts` only at display time.
- `queries.ts` holds every React Query hook and the `queryKeys` factory.

**Auth flow (`src/auth/AuthProvider.tsx`)**
Google login is a full-page redirect to `${API_URL}/auth/google`. The backend redirects back to `/auth/callback` (`AuthCallbackPage`), which calls `completeLogin` → `/auth/access` → `/auth/me`. On normal app load the provider tries the same silent login, except on the callback path. The backend has no logout endpoint and the cookie survives, so logout sets the `income.loggedOut` localStorage flag to suppress auto-login until the next explicit login. `isAdmin` comes from decoding the access token (display only; see `docs/screens/admin.md`).

**Routing / layout**
`App.tsx` wires the providers (Theme → date-picker Localization → QueryClient → Notifier → Router → Auth). Protected routes sit under `RequireAuth` → `Layout`. `Layout` owns the global "매수 등록" dialog and exposes it to pages through outlet context (`useLayout().openRegister(security?)`). `useNotify()` shows snackbars. Render errors are caught by `ErrorBoundary` (`src/components/ErrorBoundary.tsx`): one around the whole app (`variant="app"`, reload only) and one around the `Layout` outlet keyed by pathname, so a crashing page keeps the menu and clears when you navigate. It doesn't catch event-handler/async errors; query errors still go through `ErrorAlert`.

**Shared conventions**
- XSS rules. HTML injection APIs (`dangerouslySetInnerHTML`, `srcDoc`, `innerHTML`/`outerHTML` assignment, `insertAdjacentHTML`, `document.write`, `eval`, `new Function`) are blocked by ESLint (`src/` only; tests may build DOM with `innerHTML`). ESLint can't see data flow, so also keep server, external-API and user data out of `href`, `src`, `action` and `window.location` (a `javascript:` URL runs code); use only fixed URLs or route paths built by helpers like `securityDetailPath`. Render such data as React text (it is escaped), e.g. batch `result` inside a `<pre>`. Keep tokens out of `localStorage`/`sessionStorage` (the access token stays in memory).
- CSP / security headers live in `vercel.json` (production only): `script-src 'self'` (the Vite build emits only an external module script, so don't add an inline `<script>` to the root `index.html`), `style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net` (emotion inline styles + Pretendard CSS), `font-src` jsdelivr, `connect-src 'self' https://api.mudaeng.online`, `frame-ancestors 'none'`. A new external script, font, image host or API origin has to be added to the CSP too, or the browser blocks it.
- Primary color has a single source: `src/lib/brandColors.ts` (`PRIMARY_LIGHT`, `PRIMARY_DARK`, `THEME_COLOR`, which also feeds `index.html` and `/manifest.json`). Change it only there. Components use `primary.main`/`primary.contrastText` in `sx` or `color="primary"` instead of a hex (ESLint 강제됨: primary hex literals outside `brandColors.ts` fail lint). Where primary shows up: `docs/screens/common.md`.
- 종목이 나오는 표는 공통 규칙을 따른다 (세부는 `docs/screens/common.md`): 종목 열이 맨 앞이고 가로 스크롤해도 왼쪽에 고정(`position: sticky`)되며, 칸 내용은 `SecurityLabel`(종목명 → 통화 칩 → 심볼 칩)로 그린다. 종목 열 폭과 고정 칸 스타일은 `src/lib/stickyColumn.ts`(`stickyCellSx`, `securityNameSx`, `securityColumnSx`, `securityTableContainerSx`)의 것을 쓰고 새로 만들지 않는다.
- Korean market colors: gains are red (`RISE_COLOR`), losses are blue (`FALL_COLOR`). Use `ProfitText` / `profitColor`, not MUI `success` / `error`.
- Client-side validation mirrors the backend Zod schemas: positive decimal strings (`isPositiveDecimal`), and sale date ≥ purchase date. The backend rejects a purchase date with no daily price, so the register dialog checks `/daily-securities` for that date first.
- Chart colors come from `src/lib/chart.ts` (`KRW_COLOR` for domestic, `USD_COLOR` for US).
- Show `symbol` on screen, not `securityId`. `securityId` (ISIN) is for keys, routes and requests only; lists and headers show the name and `symbol`.
- These enums must match the backend enums, or screens break when a value is missing or unknown:
  - account types in `src/lib/account.ts` ↔ `libs/common/src/user/account-type.enum.ts`
  - brokers (`SecurityCompany`) in `src/lib/securityCompany.ts` ↔ `libs/common/src/user/security-company.enum.ts`
  - `clientType` in `src/lib/clientTokens.ts` ↔ `libs/common/src/client/client-type.enum.ts`
  - batch job names (`JOBS` in `src/pages/AdminBatchPage.tsx`) ↔ `apps/batch/src/scheduler/batch.jobs.ts`
- Data collection is batch-only: the backend has no `/daily-securities/import*`, `/exchange-rates/import` or `/admin/domestic-daily-prices/import` endpoints, so there is no import UI. Don't add one.

## Code checks

Once, after finishing the work and before reporting it (or on the whole repo when the user asks), run the duplicate code check and the placement check in the `code-check` skill (`.claude/skills/code-check/SKILL.md`). Ask before refactoring or moving existing code.
