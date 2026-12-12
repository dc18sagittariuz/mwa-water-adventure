# MWA Water Adventure — 3D Asset Pack V2

ชุดเสริม V1 สำหรับ Zone B–F: โมเดล GLB ต้นฉบับ 52 ไฟล์ (87,656 triangles รวมทุกโมเดลใน rest pose), 9 โมเดลมี animation แบบ node transforms. ใช้ร่วมกับตัวละครและต้นไม้จาก V1 ได้ ไม่ได้รวม V1 ซ้ำและไม่ต้องเขียนทับไฟล์เดิม

## รายการ
| โฟลเดอร์ใต้ public/assets/ | จำนวน | เนื้อหา |
|---|---:|---|
| treatment | 10 | จุดรับน้ำดิบ, ระบบจ่ายสารเคมี, ถังกวนเร็ว, ถังกวนช้า, ถังตกตะกอน, บ่อกรอง, filter cutaway, ถังสัมผัสฆ่าเชื้อ, แผงควบคุม, อาคารผลิตน้ำ |
| laboratory | 13 | ห้องแล็บ, โต๊ะ, อ่างล้าง, Jar Test, เครื่องวัดความขุ่น, pH, EC, คลอรีน, กล้องจุลทรรศน์, ตู้บ่มเชื้อ, ชั้นวางตัวอย่าง, เครื่องแก้ว, ตู้เก็บของ |
| distribution | 11 | ถังน้ำใสปิดฝา, อาคารสูบจ่าย, ปั๊ม, ท่อตรง, ท่อโค้ง, ท่อสามทาง, วาล์ว, เกจ, มาตรวัดน้ำ, Solar array, ท่อใต้ดินแบบตัดขวาง |
| community | 8 | บ้านสองแบบ, โรงเรียน, คลินิก, ร้านค้า, ห้องครัว, จุดบริการน้ำดื่ม, แปลงผัก |
| items | 6 | Water Scanner, Water Passport, กล่องตัวอย่าง, ประแจ, เหรียญ, Quest Marker |
| effects | 4 | ตัวชี้ทิศทางน้ำ, อนุภาค floc, ฟองอากาศ, แผ่นน้ำไหลพร้อมฟอง |

## เปิดดูโมเดลบน Mac / Windows
แตก ZIP เปิด Terminal ที่โฟลเดอร์ `mwa_asset_pack_v2` แล้วรัน `python3 -m http.server 8080` (Windows อาจใช้ `py -m http.server 8080`) จากนั้นเปิด `http://localhost:8080/preview.html` ใน Browser. มี dropdown เลือกหมวดและโมเดล หมุน ซูม เล่นคลิปที่มีในไฟล์. หน้าทดลองต้องเชื่อมอินเทอร์เน็ตเพื่อโหลด Three.js 0.170.0 จาก CDN. ภาพ `asset_preview.png` และ `previews/*.png` เป็น CPU render จาก GLB จริง ไม่ใช่ภาพ concept หรือ browser screenshot.

## การนำเข้าเกมเดิม
1. สร้าง feature branch และสำรองเกมเดิม.
2. คัดลอก 6 โฟลเดอร์ใหม่จาก `public/assets/` เข้า `public/assets/` ของเกม; ไม่เขียนทับ manifest หรือ V1. `asset_catalog_v2.json` เป็น catalog อ้างอิง ไม่ใช่ schema runtime ของเกมเดิม.
3. ใช้ GLTFLoader ที่มีอยู่ในเกม หรือ `examples/asset-loader.js` (Vite BASE_URL). อย่าสร้าง renderer ใหม่ซ้อนเกมเดิม.
4. ตรวจขนาดและตำแหน่งตาม `asset_catalog_v2.json` ซึ่งมี bounds, triangles, clip names, และ collider hints. หน่วยเมตร, Y-up, +Z front, โดยทั่วไป pivot อยู่ที่พื้น; tabletop วางบนโต๊ะตามความสูงจริง.
5. ติดป้ายภาษาไทยผ่านระบบ text/sign เดิม. พื้นผิวหน้าจอและป้ายตั้งใจปล่อยให้ว่าง ไม่มีตรา MWA ทางการหรือข้อมูลโรงงานจริง.
6. โมเดลไม่มี collider ฝังใน GLB. สร้าง collider แยกตาม game engine. อาคารเปิดด้านหน้า/ห้องแล็บ/ครัวต้องใช้ wall/floor colliders แยก ห้ามใช้ bounding box ทึบทั้งอาคาร. ถังใช้ perimeter collider หรือกำแพงกันตก; เครื่องมือชิ้นเล็กและ effect ไม่ควรชนผู้เล่น. ห้ามย้าย quest/checkpoint โดยไม่อัปเดตระบบที่เกี่ยวข้อง.
7. ตัวอย่าง `examples/demo-layouts.js` จัดกลุ่มโมเดลเป็น 4 ฉากทดลองใน local coordinates; ไม่ใช่แผนที่จริงของเกม ไม่มีระบบชนหรือ quest ให้เอง. ตรวจการจัดวางกับฉากจริงก่อนใช้. ใช้ demo.update(dt) ใน loop และ demo.dispose() ตอนเลิกใช้.
8. ทดสอบ navigation, quest, save, collision, visual bounds, animation, asset paths, FPS และ production build ก่อน deploy.

## Animation
| asset | clip | การใช้ |
|---|---|---|
| rapid_mix_tank | Mix | loop กวนเร็ว |
| flocculation_basin | Flocculate | loop ใบกวน |
| circular_clarifier | Scrape | loop สะพานหมุน |
| gate_valve | Turn | เล่นตาม interaction; ไม่แทน state จริง |
| quest_marker | Hover | loop |
| flow_indicators | Flow | loop reset |
| floc_particles | Settle | เล่นครั้งเดียว แล้ว reset เมื่อเริ่มกิจกรรมใหม่ |
| bubble_column | Rise | loop reset |
| spillway_water | Spill | loop reset |

คลิปทั้งหมดเป็นการขยับ node ไม่ใช่ physics หรือระบบคำนวณคุณภาพน้ำ. น้ำ/เครื่องแก้วเป็นวัสดุทึบสีการ์ตูน ไม่ใช่น้ำโปร่งใสหรือ shader simulation. อนุภาคจะรีเซ็ตที่จุดเริ่มคลิป ควรใช้ใน cutaway, overlay หรือซ่อนรอย reset. ใบกวนอาจถูกผิวน้ำทึบบังบางส่วนตามมุมกล้อง. ไม่มี audio, texture ภายนอก, LOD หรือ compression. โมเดลอาคารเป็น modular simplified geometry ไม่ใช่ฉากเต็มที่ประกอบเสร็จหรือการจำลองอาคารจริง. อาคารภายนอกบ้าน/โรงเรียน/คลินิก/ร้านค้าเป็น prop แบบปิด; ห้องครัวและห้องแล็บเป็นโมดูลเปิดสำหรับเดินเข้า.

## ความถูกต้องของเนื้อหา
ทุกโมเดลเป็นแบบจำลองเพื่อการศึกษา ไม่ใช่ผังจริง ไม่ใช่ specification สำหรับการควบคุมโรงงาน. รูปแบบชั้นกรองและอุปกรณ์เป็นตัวอย่างหนึ่ง ไม่ยืนยันว่าใช้จริงทุกโรงงาน. ให้เจ้าหน้าที่ตรวจสอบเนื้อหาและเกณฑ์ก่อนเผยแพร่. Water Scanner ไม่ได้ตรวจจุลชีววิทยา/โลหะหนักได้จริงโดยตรง; ให้เกมจำลองการเก็บตัวอย่างและวิเคราะห์ในห้องแล็บ.

## สร้างใหม่และตรวจไฟล์
`source/mesh_core.py` คือ geometry/GLB writer ที่ใช้ร่วมจาก V1. ติดตั้ง Python packages: numpy, scipy, trimesh; สำหรับ preview เพิ่ม pillow, opencv-python, numba. รัน `python source/build_v2.py` เพื่อสร้างโมเดล แล้ว `python source/validate_assets.py` เพื่อตรวจโครงสร้าง; `python source/render_preview.py` เพื่อเรนเดอร์ภาพ (ต้องมี DejaVu Sans หรือแก้ path ฟอนต์ตามระบบ). การ build ใหม่จะสร้าง catalog จากต้นทาง; bounds อ้างอิงจาก `validation.json` หากไม่ได้รวมใน catalog ใหม่.

ตรวจ GLB ครบ 52 ไฟล์ด้วย header/buffer/accessor/index/finite values, animation timestamp และการ import trimesh. ไม่ได้ทดสอบ WebGL, Safari, Three.js runtime หรือรวมกับเกมจริง. จึงยังไม่ยืนยัน FPS หรือ gameplay. โมเดลเป็น procedural stylized low-poly ไม่ใช่โมเดล sculpted ตามภาพ concept 1:1.

## Prompt สำหรับ Claude Code
ดู `CLAUDE_INTEGRATION.md`.
