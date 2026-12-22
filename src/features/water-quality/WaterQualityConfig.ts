/**
 * การตั้งค่า Water Quality Explorer (ไม่มีความลับในไฟล์นี้ — ทุกค่าเป็นข้อมูลสาธารณะของหน้าเว็บ)
 *
 * เปิดข้อมูลจริง (ดู docs/water-quality/WATER_QUALITY_API_INTEGRATION.md):
 *   ตั้งค่าตอน build ผ่านตัวแปร VITE_* (ไฟล์ .env.production หรือ GitHub Actions) หรือแก้ DEFAULTS ด้านล่าง
 *   VITE_REAL_DATA_ENABLED=true
 *   VITE_WATER_QUALITY_DATA_URL=https://…/water-quality-public.json   (ต้องเป็น HTTPS และเผยแพร่ได้)
 *   VITE_WATER_QUALITY_PROVIDER=static-json | api
 * ห้ามใส่ API key / token ในตัวแปรเหล่านี้ ถ้า API ต้องใช้ความลับ ให้ผ่าน Backend Proxy ที่ได้รับอนุญาต
 */
const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
const str = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

export interface WaterQualityRuntimeConfig {
  REAL_DATA_ENABLED: boolean;
  /** 'static-json' = ไฟล์ JSON ที่ export ไว้แล้ว, 'api' = API ทางการ (ต้องได้รับ endpoint จากผู้ดูแลระบบ) */
  PROVIDER: 'static-json' | 'api';
  WATER_QUALITY_DATA_URL: string | null;
  /** ชั้นข้อมูลแผนที่ (GeoJSON) ที่อนุญาตให้เผยแพร่ */
  WATER_QUALITY_MAP_URL: string | null;
  SERVICE_AREA_URL: string | null;
  DISTRICTS_URL: string | null;
  /** นาที (ค่าเริ่มต้น 30) */
  WATER_QUALITY_REFRESH_INTERVAL: number;
  REQUEST_TIMEOUT_MS: number;
  MAX_RETRIES: number;
  /** ลิงก์ข้อมูลเพิ่มเติมของ กปน. (ผู้ดูแลระบบใส่ URL ที่ตรวจสอบแล้ว) */
  OFFICIAL_INFO_URL: string | null;
}

export const WQ_CONFIG: WaterQualityRuntimeConfig = {
  REAL_DATA_ENABLED: env.VITE_REAL_DATA_ENABLED === 'true',
  PROVIDER: env.VITE_WATER_QUALITY_PROVIDER === 'api' ? 'api' : 'static-json',
  WATER_QUALITY_DATA_URL: str(env.VITE_WATER_QUALITY_DATA_URL),
  WATER_QUALITY_MAP_URL: str(env.VITE_WATER_QUALITY_MAP_URL),
  SERVICE_AREA_URL: str(env.VITE_SERVICE_AREA_URL),
  DISTRICTS_URL: str(env.VITE_DISTRICTS_URL),
  WATER_QUALITY_REFRESH_INTERVAL: Math.max(1, Number(env.VITE_WATER_QUALITY_REFRESH_INTERVAL) || 30),
  REQUEST_TIMEOUT_MS: 10000,
  MAX_RETRIES: 3,
  OFFICIAL_INFO_URL: str(env.VITE_OFFICIAL_INFO_URL) ?? 'https://twqonline.mwa.co.th/',
};

/**
 * บอร์ดในฉาก (Zone F ลานชุมชน) — ตำแหน่ง ขนาด ทิศทาง และพื้นที่แสดงผล
 * พื้นที่แสดงผลวัดจากโมเดล (หน่วยของไฟล์ GLB: กว้าง ~1.9) ด้วยการยิงรังสีจากด้านหน้า
 */
export const BOARD_CONFIG = {
  /** พิกัดแผนที่เดิมของ Zone F (legacy) และมุมหัน (0 = หันหน้าไป +z ทางถนน) */
  position: { x: 414.6, z: 21.4 },
  rotationY: 0,
  /** ความกว้างของบอร์ดในเกม (เมตร) */
  width: 4.0,
  interactionRadius: 2.4,
  /** ระยะเปลี่ยนเป็นโมเดลความละเอียดต่ำ (เมตร) */
  lodDistance: 30,
  model: {
    lod0: 'assets/premium/community/water_quality_map_board.glb',
    lod1: 'assets/premium/community/water_quality_map_board_lod1.glb',
    /** กรอบของโมเดลในหน่วยไฟล์ */
    box: { minX: -0.952, maxX: 0.951, minY: -0.878, maxY: 0.876, minZ: -0.156, maxZ: 0.144 },
  },
  /** แผ่นแสดงผล: ผิวกระดาษเรียบของโมเดล (หน่วยไฟล์) + offset กัน z-fighting */
  display: {
    x0: -0.725, x1: 0.725, y0: -0.505, y1: 0.275, z: 0.061, offset: 0.004,
    /**
     * แหล่งภาพบนบอร์ด:
     *   'map'   = วาดแผนที่จากชุดข้อมูลจำลองด้วย CanvasTexture (อัปเดตเมื่อข้อมูลเปลี่ยน ไม่วาดทุกเฟรม)
     *   'image' = ภาพที่ระบุใน boardImage วางเต็มบอร์ด (cover) เปลี่ยนไฟล์ได้โดยไม่แก้ GLB
     */
    source: 'image' as 'map' | 'image',
    /** ภาพหน้าจอต้นฉบับ (ใช้ในหน้าต่างข้อมูลจริง) */
    image: 'assets/textures/water_quality_map.png' as string | null,
    /** ภาพเดียวกันที่ต่อแผนที่ฐานซ้าย/ขวาให้เต็มสัดส่วนบอร์ด (scripts/water-quality/build-board-map.py) */
    boardImage: 'assets/textures/water_quality_map_board.webp' as string | null,
    /** ป้ายกำกับภาพ: ภาพหน้าจอจากเว็บไซต์ กปน. (ไม่มีวันที่ในภาพ จึงระบุว่าไม่ใช่ข้อมูลปัจจุบัน) */
    imageTag: 'ภาพหน้าจอจาก twqonline.mwa.co.th',
    imageNote: 'ภาพตัวอย่าง ไม่ใช่ข้อมูลปัจจุบัน',
    /** แผนที่ฐานในภาพมาจาก OpenStreetMap ต้องให้เครดิต */
    imageCredit: 'แผนที่ฐาน © OpenStreetMap contributors • ข้อมูลคุณภาพน้ำ: การประปานครหลวง',
    /** ความกว้างของผังบนบอร์ด (หน่วยวาด) และตัวคูณความละเอียดของ texture (กราฟิก Low ใช้ 1) */
    canvasWidth: 1024,
    pixelRatio: 1.5,
  },
  /** ป้ายชื่อด้านบน (หน่วยไฟล์) */
  plaque: { x0: -0.475, x1: 0.475, y0: 0.333, y1: 0.457, z: 0.0905, title: 'แผนที่คุณภาพน้ำ' },
  /** คริสตัลสีฟ้า [x, y, z, ขนาดแสงเรือง] */
  crystals: [[0, 0.605, 0.15, 0.42], [-0.866, -0.03, 0.1, 0.3], [0.866, -0.03, 0.1, 0.3]] as [number, number, number, number][],
  /** collider: เสา (x ในหน่วยไฟล์) และขอบล่างของตัวบอร์ด */
  legX: [-0.93, -0.77] as [number, number],
  boardBottomY: -0.62,
} as const;

export const TIME_ZONE = 'Asia/Bangkok';
