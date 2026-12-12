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
