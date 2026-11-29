import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import site from './site.config.json';

// 한 사이트, 세 화면: 첫 화면(/), 강좌 고르기(/class/), 분실물 찾기(/lost/).
// 상대 경로(base './')라 어느 하위 경로에 올려도 동작한다(공사 홈페이지에 그대로 붙이기 쉽게).
export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'site-name',
      transformIndexHtml: (html) => html.replace(/%SITE_NAME%/g, site.name),
    },
  ],
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: {
        home: resolve(__dirname, 'index.html'),
        class: resolve(__dirname, 'class/index.html'),
        lost: resolve(__dirname, 'lost/index.html'),
      },
    },
  },
});
