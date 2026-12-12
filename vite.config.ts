import { defineConfig } from 'vite';

// base: './' ทำให้ไฟล์ที่ build ใช้ path แบบ relative จึงเปิดบน GitHub Pages
// (https://<user>.github.io/<repo>/) ได้โดยไม่ต้องแก้ค่าใด ๆ
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
  },
});
