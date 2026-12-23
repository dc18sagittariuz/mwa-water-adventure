import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { thaiSourceI18n } from './scripts/i18n/thai-strings.mjs';

// base: './' ทำให้ไฟล์ที่ build ใช้ path แบบ relative จึงเปิดบน GitHub Pages
// (https://<user>.github.io/<repo>/) ได้โดยไม่ต้องแก้ค่าใด ๆ
// มี 3 หน้า: index.html (เกม), preview.html (Character Preview) และ admin.html (ระบบหลังบ้าน สถิติการเล่น)
export default defineConfig({
  base: './',
  plugins: [thaiSourceI18n()], // แปลข้อความไทยในโค้ดตามภาษาที่ผู้เล่นเลือก (src/localization/runtime.ts)
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        preview: resolve(__dirname, 'preview.html'),
        admin: resolve(__dirname, 'admin.html'),
      },
    },
  },
});
