import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { THEME_COLOR, buildWebManifest } from './src/lib/brandColors';

/** primary 색을 src/lib/brandColors.ts 한 곳에서 index.html theme-color와 /manifest.json에 채운다 */
function themeColorPlugin(): Plugin {
  const manifest = () => JSON.stringify(buildWebManifest(), null, 2) + '\n';
  return {
    name: 'theme-color',
    transformIndexHtml: (html) => html.replaceAll('%THEME_COLOR%', THEME_COLOR),
    configureServer(server) {
      server.middlewares.use('/manifest.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/manifest+json');
        res.end(manifest());
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.json', source: manifest() });
    },
  };
}

export default defineConfig({
  plugins: [react(), themeColorPlugin()],
  server: {
    // Google 로그인은 백엔드 FRONTEND_URL(http://localhost:3000)로만 돌아온다
    port: 3000,
    strictPort: true,
  },
  build: {
    outDir: 'build',
    // 코드 분할 없이 한 번들로 내보낸다(CRA 때와 같음). 경고 기준만 올린다
    chunkSizeWarningLimit: 1600,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['test/**/*.{spec,test}.{ts,tsx}'],
    setupFiles: ['src/setupTests.ts'],
    // 페이지 테스트는 MUI 다이얼로그·Autocomplete를 실제로 그려서 느린 환경(CI, 전체 실행)에서 오래 걸릴 수 있다
    testTimeout: 20000,
    alias: [
      // 차트는 jsdom에서 크기를 잴 수 없어서 페이지 테스트는 차트 대신 stub을 그린다
      {
        find: /^@mui\/x-charts\/.*$/,
        replacement: fileURLToPath(new URL('./test/mocks/xCharts.tsx', import.meta.url)),
      },
    ],
  },
});
