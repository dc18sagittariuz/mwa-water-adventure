import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// base: './' ทำให้ไฟล์ที่ build ใช้ path แบบ relative จึงเปิดบน GitHub Pages
// (https://<user>.github.io/<repo>/) ได้โดยไม่ต้องแก้ค่าใด ๆ
// มี 2 หน้า: index.html (เกม) และ preview.html (Character Preview)
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        preview: resolve(__dirname, 'preview.html'),
      },
    },
  },
});
