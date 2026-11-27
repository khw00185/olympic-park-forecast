import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import site from './site.config.json';

// 두 개의 앱: 관람객(/) 과 운영자(/ops/). 상대 경로(base './')라 GitHub Pages 하위 경로에서도 동작한다.
// 서비스 이름은 site.config.json 한 곳에서만 바꾼다(HTML <title> 은 아래 플러그인이 채움).
export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'site-name',
      transformIndexHtml: (html) => html.replace(/%SITE_NAME%/g, site.name).replace(/%OPS_SUFFIX%/g, site.opsSuffix),
    },
  ],
  build: {
    outDir: 'dist',
    rollupOptions: { input: { visitor: resolve(__dirname, 'index.html'), ops: resolve(__dirname, 'ops/index.html') } },
  },
});
