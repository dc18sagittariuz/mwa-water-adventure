# MWA Water Adventure — 3D Asset Pack v1

ชุดโมเดลต้นฉบับสำหรับเกม Web 3D / Three.js ในแนว stylized cartoon / chibi เน้น Zone A และอุปกรณ์พื้นฐานที่นำกลับมาใช้กับ Zone อื่นได้ มีไฟล์ GLB จริง 33 ไฟล์ ไม่ใช่ภาพเรนเดอร์หรือ placeholder link

## สิ่งที่ได้รับ
- `public/assets/characters/` — 12 ตัวละคร: player, player_female, aqua, scientist, engineer, operator, technician, citizen, student, villager, source_officer, distribution_officer
- `public/assets/environment/` — 21 โมเดล: ต้นไม้ใบกว้าง 3 แบบ, ไผ่, พุ่มไม้ 2 แบบ, ก้อนหิน, หญ้า, ดอกไม้, สะพานไม้, ท่าเก็บตัวอย่าง, ศาลา, ม้านั่ง, ป้ายเปล่า, สถานีตรวจวัด, ปั๊มน้ำ, วาล์ว, ไฟเตี้ย, ขวดตัวอย่าง, เสาไฟ, ราวกันตก
- `public/assets/asset_catalog.json` — รายชื่อ ขนาด จำนวน triangles และชื่อ animation
- `preview.html` — หมุน/ซูม/เลือก animation โมเดล (ต้องใช้ HTTP server และอินเทอร์เน็ตเพื่อโหลด Three.js จาก CDN)
- `examples/asset-loader.js` — ตัวอย่าง GLTFLoader + AnimationMixer สำหรับ Vite
- `source/build_assets.py` — สคริปต์ต้นฉบับสร้าง GLB ด้วย Python (`numpy`, `scipy`, `trimesh`)
- `validation.json` — ผลตรวจโครงสร้างไฟล์และการอ่าน mesh ด้วย trimesh

## วิธี Preview
แตก zip แล้วเปิด Terminal ที่โฟลเดอร์หลักของชุดนี้ รัน `python3 -m http.server 8080` แล้วเปิด `http://localhost:8080/preview.html` (ไม่ต้องลง npm สำหรับหน้านี้) ไม่ควรดับเบิลคลิกเปิดแบบ file:// เพราะ browser อาจบล็อกการโหลด asset.

## วิธีนำเข้าเกมเดิม (Vite / GitHub Pages)
1. สร้าง branch ใหม่ เช่น `visual-assets-v1` และสำรองไฟล์เดิมก่อน
2. คัดลอก GLB จาก `public/assets/characters/` และ `public/assets/environment/` ไปยังตำแหน่งเดียวกันของเกม ตรวจชื่อที่ซ้ำก่อนเขียนทับ
3. ตรวจ character configuration และ manifest ของเกมเดิม จากนั้นเพิ่มชื่อ GLB ตาม schema เดิม **อย่าเขียนทับ manifest เดิมด้วย asset_catalog.json** (catalog เป็นข้อมูลอ้างอิง ไม่ใช่ runtime manifest)
4. ใช้ GLTFLoader ของ Three.js เดิมหรือปรับตัวอย่างใน `examples/asset-loader.js` ให้เข้ากับระบบจริง ตั้ง URL จาก `import.meta.env.BASE_URL` เพื่อรองรับ GitHub Pages
5. เพิ่มเฉพาะ visual model เข้า player visual root เดิม ไม่ย้าย physics root, collider, quest position หรือ checkpoint
6. ทดสอบ clip name และ state mapping จาก catalog; movement และ jump physics ยังอยู่ใน controller เดิม
7. ใช้ clone / InstancedMesh กับต้นไม้และอุปกรณ์ซ้ำ โดยแชร์ geometry/material; สำหรับ GLB ที่มีหลาย primitives ต้องจัด instance แยกตาม geometry/material และคง local transform
8. ทดสอบเดิน/วิ่ง/กระโดด/NPC/quest/save, Safari และ mobile แล้วจึง build/deploy

## Convention
- Y-up, +Z front, ขนาดเป็นเมตร (1 world unit = 1 m); ตัวละครมนุษย์สูงประมาณ 1.8–1.9 m, Aqua ประมาณ 1 m.
- Pivot โดยทั่วไปอยู่ระดับพื้น; ท่าเก็บตัวอย่างมีเสารองรับต่ำกว่า origin, ต้องปรับตามระดับริมตลิ่ง. สะพานยาวตามแกน Z.
- Human clips: Idle, Walk, Run, Jump, Land, Wave, Talk, Inspect, Collect, Celebrate. Aqua clips: Idle, Walk, Run, Jump, Wave, Celebrate, Talk.
- Animation เป็น in-place node-transform animation ของชิ้นส่วนที่มีข้อต่อ ไม่ใช่ skinned/skeletal deformation. ไม่มี lip sync, blendshapes, IK, root motion หรือ collision ใน GLB. Controller ต้องจัดการ physics; jump clip เป็น pose ไม่ได้ขยับตัวละครขึ้นจากพื้นจริง. หลีกเลี่ยงการผสมกับระบบ procedural animation เดิมในเวลาเดียวกัน.
- วัสดุ PBR สีพื้นและ geometry จริง ไม่ต้องใช้ texture ภายนอก; ป้ายเปล่าสำหรับติดข้อความภาษาไทยผ่านระบบเดิม. ตราหยดน้ำเป็นสัญลักษณ์สมมติ ไม่ใช่ตรา MWA ทางการ.
- สร้างขึ้นจากรูปทรง procedural เป็นชุดต้นแบบที่พัฒนาได้ต่อ ไม่ใช่การแปลง concept art เป็นโมเดลแบบ 1:1 และไม่ใช่ production-grade sculpted character. ความละเอียดตัวละครอยู่ประมาณ 23–30k triangles; จำกัดจำนวน NPC และพิจารณาทำ LOD สำหรับมือถือ. ไม่มี LOD หรือ compression ใน v1.
- ยังไม่รวมฉากทั้ง 6 Zone, อาคารโรงผลิตน้ำเต็มรูปแบบ, น้ำแบบ shader, ห้องแล็บ หรือระบบเกมสำเร็จรูป.
- ไฟล์ผ่านการตรวจข้อมูล GLB และนำเข้า trimesh แต่ยังไม่ทดสอบในเกมจริงหรือบน Safari/มือถือ. Preview และตัวอย่าง integration ต้องทดสอบใน runtime ของผู้ใช้.

## Prompt ให้ Claude Code
```
Integrate the attached MWA Asset Pack into the existing game on a new branch. Inspect existing character config, manifest, player visual root, physics and animation system first. Copy GLB files without overwriting existing assets blindly. Use the existing GLTFLoader and Vite BASE_URL. These assets have articulated node animations, not SkinnedMesh. Map existing locomotion states to Idle/Walk/Run/Jump/Land and NPC interactions to Wave/Talk/Inspect/Collect/Celebrate. Keep original physics and collision; avoid double animation. Add fallbacks. Start with player, Aqua and Zone A only: place tropical trees, shrubs, river rocks, sampling pier, bridge, pavilion, bench, monitoring station and signage without moving quest anchors or blocking navigation. Keep save data and all quests unchanged. Test actual gameplay, asset paths, FPS and production build. Report verified tests and limitations, then expand to other zones only after the first slice is approved.
```
