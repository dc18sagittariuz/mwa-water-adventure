import './preview.css';
import { loadLanguage } from '../localization/runtime';

// โหลดคำแปลก่อนโหลดหน้าดูตัวละคร (เหมือน src/main.ts)
void loadLanguage().then(() => import('./app'));
