# ระบบตัวละคร และวิธีใส่โมเดล GLB

เอกสารนี้อธิบายระบบตัวละครของ MWA Water Adventure และวิธีเปลี่ยนตัวละครสำรอง (procedural) เป็นโมเดล 3D จริง (`.glb`) **โดยไม่ต้องแก้โค้ด gameplay**

> สถานะปัจจุบัน: **ยังไม่มีไฟล์ GLB ในโปรเจกต์** ตัวละครทุกตัวในเกมเป็นตัวละครสำรองแบบ procedural (สร้างจากโค้ด) ซึ่งเป็นของชั่วคราว
> หน้า Character Preview จะแสดงข้อความ "ตัวละครชั่วคราว (procedural) รอไฟล์ GLB" ทุกครั้งที่ยังไม่มีไฟล์

## 1. โครงสร้างระบบ

| ไฟล์ | หน้าที่ |
|---|---|
| `src/characters/CharacterConfig.ts` | ค่าตั้งของตัวละครแต่ละแบบ: `modelPath`, `scale`, `rotation`, `offset`, `clips` (map ชื่อท่า → ชื่อคลิป), `clipSpeeds`, `walkSpeed`, `runSpeed`, `height`, `collider` และรูปลักษณ์ของตัวละครสำรอง (`look`) |
| `src/characters/Character.ts` | ตัวละคร 1 ตัว: `root` (Controller เป็นผู้ขยับ/หมุน), โมเดลที่มองเห็น, state machine, เงาใต้เท้า, การหันศีรษะมองเป้าหมาย |
| `src/characters/AnimationStateMachine.ts` | เลือกท่าจากสถานะการเคลื่อนที่ และ crossfade 0.15–0.30 วินาที ใช้ร่วมกันทั้ง GLB และตัวละครสำรอง |
| `src/characters/GLBCharacter.ts` | โหลด GLB ด้วย `GLTFLoader`, clone ด้วย `SkeletonUtils.clone`, เล่นท่าด้วย `AnimationMixer` / `AnimationAction`, ลบ root motion แนวราบ (in-place) |
| `src/characters/ProceduralBody.ts` | ตัวละครสำรอง: `SkinnedMesh` + `Skeleton` จริง ทรงโค้งมนทั้งหมด วาดทั้งตัวใน draw call เดียว |
| `src/characters/ProceduralAnimator.ts` | ท่าทางของตัวละครสำรอง (ผสมท่าแบบมีน้ำหนัก) |
| `src/player/PlayerController.ts` | การควบคุม/ฟิสิกส์/การชนของผู้เล่น (ไม่ขึ้นกับโมเดล) |
| `src/npc/NPCManager.ts` | NPC: collider ทรงกระบอก, หันมองผู้เล่น, โบกมือ, ท่าพูด |
| `preview.html` + `src/preview/main.ts` | หน้า Character Preview |

**Collider แยกจากโมเดลเสมอ** ผู้เล่นใช้ทรงกระบอกรัศมี 0.42 m สูง 2.2 m (`collider` ใน config) การเปลี่ยนโมเดลจึงไม่กระทบการชน การกระโดด หรือการเดินผ่านประตู

## 2. ท่าทาง (Animation States)

| ชื่อในเกม | ชื่อคลิปมาตรฐานใน GLB | ใช้เมื่อ |
|---|---|---|
| `idle` | `Idle` | ยืนนิ่ง (หายใจ ถ่ายน้ำหนัก มองรอบ ๆ) |
| `walk` | `Walk` | เดิน (ปรับความเร็วคลิปตามความเร็วจริง) |
| `run` | `Run` | วิ่ง (กด Shift) |
| `jumpStart` | `JumpStart` | เริ่มกระโดด |
| `jumpLoop` | `JumpLoop` | ลอยกลางอากาศ |
| `land` | `Land` | ลงพื้น (ยกเลิกได้ทันทีเมื่อผู้เล่นเดินต่อ) |
| `turn` | `Turn` | หมุนตัวอยู่กับที่ |
| `wave` | `Wave` | NPC โบกมือทักทายเมื่อมีภารกิจ |
| `talk` | `Talking` | ระหว่างสนทนา (NPC) |
| `pickup` | `PickUp` | เก็บขยะ/หยดน้ำ |
| `inspect` | `InspectSample` | ได้ตัวอย่างน้ำดิบ (ยกขวดขึ้นดู) |
| `celebrate` | `Celebrate` | ภารกิจสำเร็จ |
| `interact` | `Interact` | กด E ที่แผงควบคุม/ป้าย/อุปกรณ์ |

ถ้าไฟล์ไม่มีบางคลิป ระบบจะใช้ท่าใกล้เคียงแทน (เช่น ไม่มี `Run` จะใช้ `Walk`)

## 3. ขั้นตอนใส่โมเดล GLB (ไม่ต้องแก้ logic เกม)

1. **เตรียมโมเดล** (เช่นใน Blender)
   - หน่วยเป็นเมตร ตัวละครสูงประมาณ 2 m เท้าอยู่ที่ y = 0 หันหน้าไปทาง **+Z**
   - มี Armature (rig) และ skin weights, แอนิเมชันเป็นแบบ **in-place** (ถ้ามี root motion ระบบจะลบการเลื่อนแนวราบของกระดูก `Hips` ให้)
   - ตั้งชื่อคลิปตามตารางข้างบน หรือแก้ `clips` ใน config ให้ตรงกับชื่อที่มี
   - (ไม่บังคับ) shape key ชื่อ `Blink` สำหรับกะพริบตา, กระดูกศีรษะชื่อ `Head` สำหรับหันมอง
   - Export เป็น glTF Binary (`.glb`) เลือก Include: Animations, Skinning
2. **วางไฟล์** ที่ `public/assets/characters/` ชื่อไฟล์ตามตัวละคร: `player.glb`, `scientist.glb`, `engineer.glb`, `operator.glb`, `villager.glb` (และ `technician.glb`, `citizen.glb`, `student.glb` ถ้ามี)
3. **ลงทะเบียนใน manifest** แก้ `public/assets/characters/manifest.json`
   ```json
   { "models": { "player": "player.glb", "scientist": "scientist.glb" } }
   ```
   ไฟล์ที่ไม่อยู่ใน manifest จะไม่ถูกโหลด (จึงไม่มี error 404 ใน console)
4. **ปรับขนาด/ทิศ** (ถ้าจำเป็น) ใน `src/characters/CharacterConfig.ts` ที่ฟังก์ชัน `base()` หรือ preset นั้น ๆ:
   - `scale` ขนาดโมเดล, `rotation` หมุน (เรเดียน) ให้หันไป +Z, `offset` เลื่อนให้เท้าแตะพื้น
   - `clipSpeeds.walk` / `clipSpeeds.run` = ความเร็ว (m/s) ที่คลิปเดิน/วิ่งถูกทำมา เพื่อให้เท้าไม่ไถล
   - `headBone`, `rootBone`, `blinkMorph` ถ้าชื่อในไฟล์ต่างจากค่าเริ่มต้น
5. **ตรวจในหน้า Preview** เปิด `preview.html` (บนเว็บ: `<url เกม>/preview.html`) เลือกตัวละคร หัวกล่องข้อมูลจะเปลี่ยนเป็น "โมเดล GLB: ..." และแสดงชื่อคลิปที่พบ กดปุ่ม Idle / Walk / Run / Jump / Wave / Celebrate เพื่อตรวจ
6. `npm run build` แล้ว deploy ตามปกติ

ถ้าไฟล์เสียหรือโหลดไม่ได้ เกมจะเขียนคำเตือนใน console และใช้ตัวละครสำรองต่อไป เกมไม่หยุดทำงาน

## 4. NPC ใช้โมเดลไหน

NPC แต่ละตัวใน `src/config/npcs.ts` มี `character: { preset, look }`
- `preset` คือชื่อตัวละครหลัก (player, scientist, engineer, operator, technician, citizen, student, villager) → ไฟล์ GLB ที่ใช้คือ `<preset>.glb`
- `look` ปรับรายละเอียดของตัวละครสำรอง (ทรงผม สีผิว สีชุด อุปกรณ์) เพื่อให้ NPC ที่ใช้ preset เดียวกันดูต่างกัน (ใช้กับตัวละครสำรองเท่านั้น)

| NPC | preset |
|---|---|
| หัวหน้าวารี | engineer (ผมบ็อบ ถือคลิปบอร์ด) |
| พี่ธารา | operator (หมวกแก๊ปเขียว ผมหางม้า) |
| ลุงบุญมี | villager (ชุมชน/ผู้สูงอายุ) |
| ป้าฝน (ใหม่) | citizen |
| น้องภู (ใหม่) | student |
| ช่างสมชาย, ช่างแก้ว | technician |
| วิศวกรนที | engineer |
| ดร.ใสใจ | scientist |
| พี่กมล | operator |

## 5. ตัวละครสำรอง (procedural) ทำอะไรได้

- รูปทรงโค้งมนทั้งหมด (Sphere / Capsule / Lathe / Torus) shading แบบ smooth ไม่มีกล่องเหลี่ยม
- สัดส่วน chibi ประมาณ 3.5 หัว ใบหน้ามีตา (ม่านตา รูม่านตา ประกายตา) คิ้ว จมูก ปาก แก้มแดง หู
- แขนขาเป็นชิ้นเดียวที่ถ่วงน้ำหนักระหว่างกระดูก ข้อศอก/เข่าจึงโค้งนุ่ม
- ชุดตามภาพอ้างอิง: หมวกนิรภัยพร้อมโลโก้, เสื้อทูโทน, กระเป๋าหน้าอก, ตะเข็บ, กระดุม, บัตรประจำตัว, กางเกงคาร์โกแถบสะท้อนแสง, รองเท้าบูท, กระเป๋าสะพายข้าง, ขวดเก็บตัวอย่างน้ำ ฯลฯ
- กะพริบตา หายใจ ปากขยับตอนพูด คิ้วยกตอนดีใจ/สงสัย หางม้าแกว่งตามการเคลื่อนไหว
- ข้อจำกัด: ไม่มี texture ผ้า/รอยพับแบบโมเดลที่ปั้นด้วยมือ นิ้วมือเป็นแบบมิทเทน และไม่มีการจำลองผ้า ซึ่งต้องใช้โมเดล GLB จากศิลปิน 3D

## ใช้โมเดลต่างจาก preset ต่อ NPC
ใน `src/config/npcs.ts` ใส่ `model: '<ชื่อใน manifest>'` ใน `character` ได้ เช่น ช่างแก้วใช้ `{ preset: 'technician', model: 'technician_female' }` เพื่อใช้ท่าทาง/ขนาดของ preset ช่าง แต่โหลดโมเดล `technician_female_meshy.glb` ถ้าไม่มีชื่อนั้นใน manifest จะใช้โมเดลของ preset ตามเดิม
