# 빌드·배포 (Vercel)

## 빌드

- `npm run build` = `tsc --noEmit` 다음 `vite build`, 결과는 `build/`(`vite.config.ts` `outDir`). 빌드는 ESLint를 돌리지 않으니 커밋 전에 `npm run lint`를 따로 돌린다.
- `vercel.json`: `framework: vite`, `buildCommand: npm run build`, `outputDirectory: build`, 그리고 `/auth/callback` 같은 딥 링크에 필요한 SPA rewrite(`/index.html`). Vercel은 rewrite보다 실제 파일을 먼저 찾으므로 `/sw.js`(`public/sw.js`)는 그대로 내려간다. 정적 파일의 기본 `Cache-Control`이 `max-age=0, must-revalidate`라 service worker용 캐시 헤더는 따로 두지 않는다. Vercel 프로젝트 설정에는 아직 `react-scripts build` 명령이 남아 있지만 `vercel.json`이 덮어쓴다.

## 환경변수

- Vite 기본 접두어 `VITE_`를 쓰고 `import.meta.env.VITE_*`로 읽는다(타입은 `src/vite-env.d.ts`). Vercel 프로젝트 환경변수 이름도 `VITE_API_URL`이어야 한다.
- 로컬은 gitignore된 `.env.local`에 `VITE_API_URL`(기본 `http://localhost:8080`)을 둔다. `.env`는 없다.
- `.env.production`은 커밋한다. 공개값 `VITE_API_URL`만 있고, `VITE_*` 값은 어차피 클라이언트 번들에 들어가니 비밀값은 넣지 않는다.
- Vite는 `.env.production`을 `.env.local`보다 우선하므로 로컬 빌드는 `https://api.mudaeng.online`을 가리킨다. 바꾸려면 `.env.production.local`을 쓴다.

## 보안 헤더 (`vercel.json`, 운영에만 적용)

- CSP:
  - `script-src 'self'`: Vite 빌드는 외부 모듈 스크립트만 내보내니 루트 `index.html`에 inline `<script>`를 넣지 않는다.
  - `style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net`: emotion inline 스타일과 Pretendard CSS.
  - Web Worker(`worker-src`)는 따로 열지 않는다(`script-src 'self'`를 따라 blob: 워커가 막힌다). 지출 내역의 엑셀 읽기는 워커를 쓰지 않는 `read-excel-file/universal-single-thread`만 쓴다. 푸시 알림의 service worker(`/sw.js`)는 같은 origin이라 지금 설정으로 등록된다.
  - `font-src` jsdelivr, `img-src 'self' data:`, `connect-src 'self' https://api.mudaeng.online`, `frame-ancestors 'none'`.
- 새 외부 스크립트·폰트·이미지 호스트·API origin을 쓰면 CSP에도 추가해야 한다. 안 그러면 브라우저가 막는다.
- 그 밖에 `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`(카메라·마이크·위치 끔).
