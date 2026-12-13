# MWA Water Adventure — Version 2.0 Visual Overhaul Plan

> Branch: `feature/visual-overhaul-v2` (ยังไม่ merge เข้า `main` / ยังไม่ deploy production จนกว่าผู้ใช้จะอนุมัติ)
> สถานะ: Phase 0 (Audit) เสร็จ, Phase 1 (Vertical Slice: ตัวละคร + Aqua + Zone A) กำลังดำเนินการ

## 1. สถาปัตยกรรมปัจจุบัน (ผล Audit)

| ระบบ | ไฟล์หลัก | หมายเหตุ |
|---|---|---|
| Renderer / แสง / ท้องฟ้า / หมอก | `src/world/World.ts` | WebGLRenderer, sRGB, Neutral tone mapping, Hemisphere + Directional (เงา PCF ตามผู้เล่น), ท้องฟ้า shader 3 สี, เมฆ InstancedMesh |
| Graphics presets | `src/config/settings.ts` | low / medium / high: pixelRatio, เงา, ความหนาแน่นต้นไม้/หญ้า, drawDistance |
| กล้อง | `src/camera/ThirdPersonCamera.ts` | หมุนรอบตัว, damp follow, ซูมนุ่ม, raycast กันทะลุ collider (ไม่ชนต้นไม้ที่ไม่มี collider) |
| ตัวละคร | `src/characters/*` | `Character` = root (controller) + visual (GLB หรือ procedural) + `AnimationStateMachine`; `GLBCharacter` รองรับ GLTFLoader + AnimationMixer + crossfade; โหลดเฉพาะไฟล์ที่อยู่ใน `public/assets/characters/manifest.json` (เดิมว่าง จึงใช้ procedural ทั้งหมด) |
| ผู้เล่น / ฟิสิกส์ | `src/player/PlayerController.ts`, `src/physics/Collision.ts` | collider capsule แยกจากโมเดล, CollisionWorld (box/cyl) |
| Aqua | `src/npc/Aqua.ts` | procedural ทั้งหมด ลอยตามด้านหลัง-ขวาผู้เล่น |
| NPC | `src/npc/NPCManager.ts`, `src/config/npcs.ts` | 23 ตัว preset 8 แบบ + ปรับ look; ซ่อนโมเดลเมื่อไกล > 85 m |
| โลก / Zone | `src/zones/ZoneManager.ts`, `ZoneA..F.ts`, `BaseWorld.ts` | lazy build ต่อ Zone, แต่ละ Zone อยู่ใน Group `zone_<id>` และถูกซ่อนตามระยะ |
| Geometry แบบ static | `src/world/StaticBuilder.ts` | รวม primitive หลายชิ้นเป็น mesh เดียว (vertex colour) |
| พืชพรรณ | `src/world/Foliage.ts`, `src/zones/common.ts` | ต้นไม้กลม/สน/พุ่มไม้ แบบ InstancedMesh + wind shader, seed คงที่ (mulberry32) |
| น้ำ | `src/world/Water.ts`, `WaterShader.ts` | ribbon แม่น้ำ/คลอง shader คลื่น ฟอง, ลูกศรบอกทิศน้ำสีขาว (InstancedMesh) |
| ภูมิประเทศ | `src/world/Terrain.ts` | heightfield ฟังก์ชัน `terrainHeight` + vertex colour |
| UI | `src/ui/*`, `src/ui/styles.css` | DOM overlay: HUD, minimap, quest tracker, water quality panel, hotbar, modals |
| Save | `src/save/SaveManager.ts`, `src/core/GameState.ts` | LocalStorage, checkpoint, versioned data |
| Asset pipeline | `public/assets/characters/manifest.json` | เดิมไม่มีไฟล์ GLB จริงในโปรเจกต์ |

### Baseline ที่วัดได้ (ก่อนแก้, Chrome headless + SwiftShader CPU renderer 1280×720)
วัดด้วย `renderer.info` ณ มุมกล้องเดียวกันทั้งก่อน/หลัง (สคริปต์ `v2shots.mjs`):

| มุม | draw calls | triangles | ความสูงตัวละคร/จอ |
|---|---|---|---|
| spawn (กล้องเริ่มต้น) | 399 | 1.18 M | 20.6 % |
| river_view | 306 | 1.15 M | 20.6 % |
| sampling | 288 | 1.44 M | 20.6 % |
| forest | 381 | 1.50 M | 20.2 % |

FPS ใน SwiftShader (~2–4 fps) ไม่สะท้อน GPU จริง ใช้เปรียบเทียบสัมพัทธ์เท่านั้น

## 2. ปัญหาภาพที่พบ (จาก screenshot ผู้ใช้ + baseline)
1. ตัวละครเล็ก (~20 % ของความสูงจอ) กล้องไกล 8 m, FOV 60
2. ตัวละคร procedural ดูแข็ง ไม่มีโมเดลจริง
3. ต้นไม้เป็นกรวย/ทรงกลมซ้ำ ๆ, ภูเขาเหมือนกำแพง, พื้นราบ สีหญ้าเขียวสดเกิน
4. อาคารเป็นกล่อง, ถนนตรงและกว้าง
5. น้ำมีลูกศรสีขาวขนาดใหญ่ ดูเป็นไดอะแกรม
6. HUD เหมือน dashboard (แผงขาวหลายแผง, แผงคุณภาพน้ำแสดงตลอด)
7. แผนที่เหมือนไดอะแกรม

## 3. ไฟล์ที่ต้องแก้ (Phase 1)
- `public/assets/characters/*.glb`, `public/assets/environment/*.glb` (ใหม่ จาก MWA 3D Asset Pack v1), `manifest.json` (สำรองเดิมไว้ที่ `manifest.backup-v1.json`)
- `src/assets/GLBAssets.ts` (ใหม่): โหลด + cache + รวม primitive เป็น mesh เดียวต่อ node (vertex colour, material ร่วม) + สร้าง InstancedMesh
- `src/characters/CharacterConfig.ts`, `GLBCharacter.ts`, `Character.ts`: preset ใหม่ (player_female, source_officer, distribution_officer), ชื่อคลิปของ pack, ปรับขนาดอัตโนมัติตามความสูง, URL จาก `import.meta.env.BASE_URL`
- `src/npc/Aqua.ts`: aqua.glb + AnimationMixer + ตำแหน่งข้างตัว ไม่บังกล้อง, ท่าดีใจเมื่อจบภารกิจ
- `src/config/npcs.ts`: NPC ตามอาชีพ
- `src/camera/ThirdPersonCamera.ts`, `src/world/World.ts`: ระยะ/FOV/pitch ใหม่, กล้องมุมกว้าง (V), แสงอุ่น
- `src/world/Terrain.ts`: สีหญ้าธรรมชาติขึ้น
- `src/zones/ZoneA.ts` + `src/zones/zoneAEnv.ts` (ใหม่): จัดฉากด้วย GLB
- `src/world/Water.ts`: ลูกศรน้ำเล็กลง/จางลง
- `src/ui/styles.css`, `src/ui/HUD.ts`: HUD โทน navy โปร่งแสง, แผงคุณภาพน้ำพับได้, ป้ายชื่อ NPC แสดงเมื่อเข้าใกล้
- `src/ui/Menus.ts`, `src/config/settings.ts`: ตัวเลือกตัวละครผู้เล่น ชาย/หญิง

## 4. Asset ที่มีและที่ยังต้องการ
**มีแล้ว (Asset Pack v1, procedural ของผู้ใช้):** ตัวละคร 12 ตัว (node-based animation ไม่ใช่ SkinnedMesh), environment 21 ชิ้น
**ยังต้องการจากภายนอก:** ตัวละคร rig/skinned ที่ปั้นโดยศิลปิน + LOD, อาคารโรงผลิตน้ำ/ห้องแล็บ/หมู่บ้าน (Zone B–F), texture PBR (KTX2), icon set ต้นฉบับสำหรับ HUD, ภาพแผนที่แบบวาดมือ, เสียงประกอบคุณภาพสูง

## 5. ความเสี่ยงด้านประสิทธิภาพ
- ตัวละคร pack ~23–30k triangles และ 38 primitives ต่อตัว → รวม primitive ต่อ node เหลือ ~15 draw calls/ตัว, ซ่อน NPC ไกล > 85 m, ไม่มี LOD
- bamboo_cluster ~18k triangles/ชิ้น → จำกัดจำนวน
- ต้นไม้/พุ่ม/หญ้า/หิน → 1 InstancedMesh ต่อชนิด (1 draw call)
- Safari/มือถือ: ยังไม่ได้ทดสอบบนอุปกรณ์จริง (ต้องทดสอบโดยผู้ใช้)

## 6. ลำดับการทำงาน
- **Phase 0** Audit + baseline + branch ✅
- **Phase 1** ตัวละคร GLB + Aqua + กล้อง + แสง + Zone A + น้ำ (ลูกศร) + HUD
- **Phase 2** Zone B, C ด้วยสไตล์เดียวกัน (ต้องการโมเดลอาคาร/เครื่องจักรเพิ่ม)
- **Phase 3** Zone D (ห้องแล็บเดินได้), E, F (บ้านเดินเข้าได้)
- **Phase 4** Water Scanner, Water Passport, Free Exploration Mode, NPC เดินตามเส้นทาง, quest feedback
- **Phase 5** ทดสอบ desktop/mobile/Safari, optimize, LOD, deploy

## 7. เกณฑ์ตรวจรับภาพ (Phase 1)
- ตัวละครสูง 25–30 % ของจอในมุมกล้องเริ่มต้น (วัดด้วย projection)
- ผู้เล่น/Aqua/NPC ใน Zone A ใช้ GLB จริง มีท่า Idle/Walk/Run/Jump/Land/Wave/Talk/Inspect/Collect/Celebrate และ crossfade; ถ้าโหลดไม่ได้ใช้ procedural แทน
- ไม่มีต้นไม้กรวยใน Zone A, ของตกแต่งไม่ขวางถนน/ทางเดิน/จุดภารกิจ/NPC
- สะพาน ท่าเก็บตัวอย่าง ศาลา สถานีตรวจวัด ใช้ GLB และเดินได้จริง (collider เดิม)
- พิกัดภารกิจ/checkpoint/spawn ไม่เปลี่ยน, save เดิมโหลดได้
- ไม่มี 404 ของ asset, ไม่มี console error ใหม่, build ผ่าน, path ใช้ได้บน GitHub Pages (base `./`)
- draw calls ไม่สูงกว่า baseline อย่างมีนัยสำคัญ

---

## 8. Asset Pack V2 Integration (สถานะบน `feature/visual-overhaul-v2`)

นำเข้า GLB 52 ไฟล์ไว้ใน `public/assets/{treatment,laboratory,distribution,community,items,effects}` (ไม่ทับไฟล์ V1)
แต่ละ Zone สร้าง group `zoneX_glb` และโหลดโมเดลแบบ async ผ่าน `placeInstances` (1 InstancedMesh ต่อชนิด) หรือ `placeAnimated` (AnimationMixer)
โมเดลเดิมแบบ procedural เก็บไว้ใน legacy builder และใช้เมื่อโหลด GLB ชิ้นนั้นไม่สำเร็จ ส่วน collider และ interaction ของเควสต์เดิมยังเหมือนเดิม

| Zone | สิ่งที่เพิ่ม/เปลี่ยน | ทดสอบ (`/root/tests`) |
|---|---|---|
| C | ลานจำลองกระบวนการ 6 สถานี (`zoneCGallery.ts`) ได้แก่ treatment_hall + dosing skid + console, rapid_mix (Mix), flocculation (Flocculate), clarifier (Scrape), filter_basin + filter_cutaway, disinfection basin, floc_particles (Settle, เล่นซ้ำได้) และ flow_indicators (Flow) มีราวกันตก ไฟทางเดิน ม้านั่ง ป้ายความรู้ 6 ป้าย และจุดฝึกมินิเกมซ้ำที่เปิดตาม flag ของเควสต์ (โหมดฝึก ไม่มีรางวัล) | `v2zonec.mjs` 17/17 |
| D | วาง turbidity / pH / conductivity / chlorine colorimeter / microscope / sample rack / glassware บนโต๊ะเดิมที่ y 0.94 มีตู้และอ่างล้างตามผนังข้าง (collider แยก) และ jar test station บนเคาน์เตอร์ห้องเคมี | `v2zoned.mjs` 18/18 |
| E | ใช้ pump_motor_skid ×3, gate_valve ×4 (เล่น Turn เมื่อเริ่มจ่ายน้ำหรือซ่อมท่อเสร็จ), pressure_gauge ×3, clear_water_reservoir, pipeline_cutaway (มีป้ายความรู้) และ solar_array (แสดงเมื่อติดตั้งแล้ว) | `v2zonee.mjs` 16/16 |
| F | house_warm/blue ×5 และ school (ใช้ collider เดิม), drinking_water_station, community_garden ×2 และ kitchen_room ที่เดินเข้าได้ ก๊อกในครัวใช้ตรรกะ tap_test เดียวกับ Quest 12 | `v2zonef.mjs` |
| B | raw_water_intake (นิทรรศการ + ป้าย), spillway_water เมื่อเปิดประตูน้ำ และ bubble_column ในบ่อสูบเมื่อปั๊มทำงาน | `v2zoneb.mjs` 9/9 |
| Items | water_drop_coin (หยดน้ำลับ), quest_marker (เหนือขยะ), sample_cooler (ท่าเก็บตัวอย่าง) และ repair_wrench (จุดซ่อมท่อ) | `v2items*.mjs` |

**ยังไม่ได้ใช้**
- distribution_pump_hall: อาคารสถานีเดิมยังใช้อยู่ และขนาดโมเดลไม่พอดีกับลานเครื่องสูบ
- clinic: โรงพยาบาลเดิมยังใช้อยู่เพื่อคงสัญลักษณ์ H สีฟ้า
- corner_shop: ยังไม่มีพื้นที่ว่างที่ไม่ชนเควสต์
- pipe_straight / elbow / tee: ท่อ procedural เดิมยังใช้อยู่
- water_scanner / water_passport: ยังเป็น UI 2D

**ประสิทธิภาพ:** NPC ที่ไกลเกิน 28 m ไม่วาดลง shadow map ตัวเลข draw call และสามเหลี่ยมก่อน/หลังรายโซนอยู่ในรายงานของ thread

### 8.x โมเดล Meshy เพิ่มเติม (ธันวาคม 2026)

| ไฟล์ต้นฉบับ | ในเกม | การเตรียมไฟล์ |
|---|---|---|
| Meshy_AI_Aqua_Water_Mascot (713k สามเหลี่ยม, 39 MB, ไม่มี rig) | `characters/aqua_meshy.glb` 8.5k สามเหลี่ยม 545 KB | simplify + texture WebP 1024 ปรับขนาดจากกรอบจริงให้สูง ~1 m ท่าทางแบบ procedural (`Aqua.animateRigless`) |
| Meshy_AI_community_elder / Meshy_AI_maintenance_technician (874k / 1.1M สามเหลี่ยม, 44 / 49 MB, ไม่มี rig) | `characters/villager_meshy.glb` (ลุงบุญมี, ลุงศักดิ์) 13k สามเหลี่ยม 0.7 MB และ `characters/technician_meshy.glb` (ช่างสมชาย, ช่างแก้ว, ช่างนก) 17k สามเหลี่ยม 0.9 MB | weld + simplify + texture WebP 1024 ยกเท้าให้อยู่ที่พื้นอัตโนมัติ ท่าทางแบบ procedural (`GLBCharacter.updateRigless`: หายใจ เดินเด้ง พยักหน้าตอนพูด กระโดดตอนดีใจ) ไฟล์ V1 เดิมเก็บไว้ |
| Meshy_AI_Enchanted_Forest_Trees (1 mesh 7.7M สามเหลี่ยม, 238 MB) | `environment/meshy/meshy_*.glb` 15 ชิ้น 400–2,500 สามเหลี่ยม/ชิ้น | weld → simplify → แยกตาม connected component → bake texture เป็นสีต่อ vertex → simplify อีกรอบ → ปรับสูงเป็นเมตรจริง |

`src/world/MeshyForest.ts` แทน `createForest` ใน Zone B, D, E, F (ตำแหน่งต้นไม้และ collider จาก `scatterTrees` เหมือนเดิม) ถ้าชิ้นไหนโหลดไม่ได้จะใช้ต้นไม้ procedural เฉพาะจุดนั้น
ต้นไม้ไม่ใช้ texture แต่ใช้สีต่อ vertex แบบเดียวกับ Asset Pack (1 draw call ต่อชนิด) ภาพก่อน/หลังที่จุดป่าหนาแน่นของแต่ละโซน: draw call +3–7, สามเหลี่ยม +5–13%


อัปเดต: ป่า Meshy ใช้ครบทุกโซนแล้ว รวม Zone A/C (`tropicalForest` เรียก `meshyForest`) พุ่มไม้ริมถนน (`Decor.ts`) และป่าบนเขารอบนอก (`BaseWorld.ts` ใช้ `meshyForest(far, { far: true })` = ไฟล์ `meshy_far_*` 200–550 สามเหลี่ยม ไม่มีเงา) ไม่มีจุดที่ใช้ `createForest` โดยตรงแล้ว (เหลือไว้เป็นตัวสำรองเมื่อโหลดไม่ได้)

### 8.y ถังตกตะกอนกลม Zone C (Meshy ClarifierTank)

- ไฟล์ต้นฉบับ 3.1 ล้านสามเหลี่ยม 126 MB เป็น mesh เดียว ไม่มีชิ้นส่วนแยกหรือ animation
- ตัวถังใช้ `THREE.LOD` 3 ระดับ:
  - `clarifier_meshy_lod0.glb`: PBR (baseColor, normal, metallicRoughness เป็น WebP 2048) 42k สามเหลี่ยม 2.6 MB
  - `lod1`: สีต่อ vertex 11k สามเหลี่ยม 0.2 MB
  - `lod2`: 3.4k สามเหลี่ยม 60 KB
  - สลับที่ 45 m และ 110 m
  - กราฟิกระดับต่ำ (ค่าเริ่มต้นบนมือถือ) ไม่โหลด LOD0
- ผนังถัง รางรวบรวมน้ำ สะพานทางเดิน และราวกันตกเป็นส่วนของโมเดลและอยู่กับที่
- ชุดที่หมุน (`clarifier_rotor`) สร้างแยกไว้: แกนกลาง วงแหวนขับ แขนกวาดผิวน้ำ และแขนกวาดก้นถัง 2 แขน หมุนรอบจุดศูนย์กลางของถัง
- ผิวน้ำเป็น shader:
  - มีระลอกวงจากบ่อกลางและแสงสะท้อน
  - สีน้ำค่อย ๆ ใสขึ้นไปทางขอบ เป็นภาพจำลอง ป้ายอธิบายว่าความใสที่เห็นด้วยตาบอกความปลอดภัยไม่ได้
- ฟล็อก: InstancedMesh 50/110/160 ชิ้นตามคุณภาพกราฟิก ไหลออกจากบ่อกลางและจมลง
- จุดตรวจสอบมี 4 จุดหน้าถัง พร้อมป้ายหมายเลข ส่วนแผงควบคุมข้างถังเปิด/ปิดภาพตัดขวางและปรับความเร็ว ×0.5/×1/×2/×4
  - ภาพตัดขวางใช้ clipping plane ตัดครึ่งถังด้านทางเดิน
- ค่าที่ปรับได้อยู่ที่ `src/config/clarifier.ts` (รอบหมุน ความเร็วน้ำ ความเร็วการจม ระยะ LOD จำนวนฟล็อก)
- โหลด GLB ผ่าน cache เดียวกับ asset อื่น ถ้าโหลดไม่ได้ทั้งหมดจะใช้ `circular_clarifier.glb` เดิม
