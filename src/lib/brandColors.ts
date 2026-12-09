/**
 * 브랜드 primary 색의 단일 출처.
 * - MUI 테마(src/theme.ts)의 colorSchemes primary.main
 * - index.html <meta name="theme-color"> (vite.config.ts 플러그인이 %THEME_COLOR%를 채움)
 * - /manifest.json theme_color (vite.config.ts 플러그인이 dev 응답·build 산출물로 만듦)
 * 색을 바꿀 때는 이 파일만 고친다. vite.config.ts에서도 import하므로 다른 모듈에 의존하지 않는다.
 */

/** 라이트 모드 primary: rgb(27, 127, 92) */
export const PRIMARY_LIGHT = '#1B7F5C';

/** 다크 모드 primary: rgb(76, 199, 154) */
export const PRIMARY_DARK = '#4CC79A';

/** 브라우저 주소창·PWA 색 (라이트 primary) */
export const THEME_COLOR = PRIMARY_LIGHT;

/** /manifest.json 내용 (theme_color는 THEME_COLOR) */
export function buildWebManifest() {
  return {
    short_name: '배당인컴',
    name: '배당인컴',
    description: '배당 인컴 포트폴리오 관리',
    lang: 'ko',
    icons: [
      { src: 'favicon.ico', sizes: '48x48 32x32 16x16', type: 'image/x-icon' },
      { src: 'logo192.png', type: 'image/png', sizes: '192x192', purpose: 'any' },
      { src: 'logo512.png', type: 'image/png', sizes: '512x512', purpose: 'any' },
      { src: 'logo512.png', type: 'image/png', sizes: '512x512', purpose: 'maskable' },
    ],
    start_url: '.',
    display: 'standalone',
    theme_color: THEME_COLOR,
    background_color: '#ffffff',
  };
}
