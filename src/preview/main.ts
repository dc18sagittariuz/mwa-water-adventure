import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Character, loadCharacterManifest, characterManifest } from '../characters/Character';
import { PREVIEW_CHARACTERS, CHARACTER_CONFIGS, type OneShot } from '../characters/CharacterConfig';
import type { LocoInput } from '../characters/AnimationStateMachine';
import './preview.css';

/**
 * หน้า Character Preview
 * - หมุนดูตัวละคร 360° (ลาก/ซูมด้วยเมาส์ หรือหมุนอัตโนมัติ)
 * - ปุ่มท่าทาง Idle / Walk / Run / Jump / Wave / Celebrate และท่าอื่น ๆ
 * - ปรับกล้อง แสง และเลือกตัวละครผู้เล่น/NPC
 */

const canvas = document.getElementById('view') as HTMLCanvasElement;
const panel = document.getElementById('panel')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

const scene = new THREE.Scene();
scene.background = new THREE.Color('#dcecf8');
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
camera.position.set(2.4, 1.7, 4.6);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 1.0, 0);
controls.enableDamping = true;
controls.minDistance = 1.5;
controls.maxDistance = 12;
controls.autoRotateSpeed = 2.2;

const hemi = new THREE.HemisphereLight('#e6f4ff', '#a7c08f', 1.35);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1d6', 2.3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 3;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
const sc = sun.shadow.camera; sc.left = -4; sc.right = 4; sc.top = 4; sc.bottom = -4; sc.near = 1; sc.far = 30;
scene.add(sun, sun.target);
const ground = new THREE.Mesh(new THREE.CircleGeometry(6, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#cfe3c0', roughness: 0.95 }));
ground.receiveShadow = true;
scene.add(ground);
const ring = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.48, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#9fc3e6' }));
ring.position.y = 0.005;
scene.add(ring);

const light = { azimuth: 0.7, elevation: 0.9, sun: 2.3, hemi: 1.35, exposure: 1.0 };
function applyLight() {
  sun.position.set(Math.cos(light.azimuth) * Math.cos(light.elevation) * 10, Math.sin(light.elevation) * 10, Math.sin(light.azimuth) * Math.cos(light.elevation) * 10);
  sun.intensity = light.sun; hemi.intensity = light.hemi; renderer.toneMappingExposure = light.exposure;
}
applyLight();

let character: Character | null = null;
let lineup: Character[] = [];
let charIndex = 0;
let mode: 'idle' | 'walk' | 'run' | 'jump' = 'idle';
let modeSpeed = 0;
let jumpT = -1;
const info = document.createElement('div');

function clearLineup() { lineup.forEach((c) => c.dispose()); lineup = []; }
/** แสดงตัวละครทุกแบบเรียงกัน */
function showLineup() {
  character?.dispose(); character = null; clearLineup();
  PREVIEW_CHARACTERS.forEach((p, i) => {
    const c = new Character(p.ref);
    c.root.position.x = (i - (PREVIEW_CHARACTERS.length - 1) / 2) * 1.25;
    scene.add(c.root);
    lineup.push(c);
  });
  rotate.checked = false;
  camera.position.set(0, 2.2, 11.5); controls.target.set(0, 1.1, 0);
  info.className = 'pv-info';
  info.innerHTML = `<b>ตัวละครทั้งหมด ${PREVIEW_CHARACTERS.length} แบบ</b><br><small>ตัวละครสำรองแบบ procedural ทุกตัว</small>`;
}

function select(i: number) {
  charIndex = i;
  clearLineup();
  character?.dispose();
  const ref = PREVIEW_CHARACTERS[i].ref;
  character = new Character(ref);
  const kindText = () => character!.kind === 'glb'
    ? `โมเดล GLB: ${character!.config.modelPath}`
    : `${character!.config.fallbackLabel} — ยังไม่มีไฟล์ ${character!.config.modelPath}`;
  character.onVisualChange = () => updateInfo(kindText());
  scene.add(character.root);
  updateInfo(kindText());
}

function updateInfo(text: string) {
  info.className = 'pv-info';
  info.innerHTML = `<b>${PREVIEW_CHARACTERS[charIndex].label}</b><br><small>${text}</small>`;
}

// ---------- UI ----------
panel.innerHTML = `
  <h1>Character Preview</h1>
  <p class="pv-sub">MWA Water Adventure • ตัวละครสำรองแบบ procedural จนกว่าจะมีไฟล์ GLB</p>
  <label>ตัวละคร <select id="pv-char">${PREVIEW_CHARACTERS.map((c, i) => `<option value="${i}">${c.label}</option>`).join('')}<option value="-1">— แสดงทั้งหมดเรียงกัน —</option></select></label>
  <div class="pv-group"><h2>ท่าทาง</h2>
    <div class="pv-btns">
      <button data-mode="idle" class="on">Idle</button><button data-mode="walk">Walk</button><button data-mode="run">Run</button><button data-mode="jump">Jump</button>
      <button data-act="wave">Wave</button><button data-act="celebrate">Celebrate</button><button data-act="pickup">Pick Up</button>
      <button data-act="inspect">Inspect</button><button data-act="interact">Interact</button><button data-talk>Talking</button><button data-turn>Turn</button>
    </div>
    <label>ความเร็วเดิน/วิ่ง <input id="pv-speed" type="range" min="1" max="9" step="0.5" value="5"><span id="pv-speed-v">5</span> m/s</label>
    <div class="pv-state" id="pv-state"></div>
  </div>
  <div class="pv-group"><h2>กล้อง</h2>
    <label><input type="checkbox" id="pv-rotate" checked> หมุน 360° อัตโนมัติ</label>
    <div class="pv-btns"><button data-cam="front">หน้า</button><button data-cam="side">ข้าง</button><button data-cam="back">หลัง</button><button data-cam="face">ใบหน้า</button></div>
  </div>
  <div class="pv-group"><h2>แสง</h2>
    <label>ทิศแสงอาทิตย์ <input type="range" data-light="azimuth" min="-3.14" max="3.14" step="0.01" value="${light.azimuth}"></label>
    <label>มุมเงย <input type="range" data-light="elevation" min="0.15" max="1.5" step="0.01" value="${light.elevation}"></label>
    <label>แสงอาทิตย์ <input type="range" data-light="sun" min="0" max="5" step="0.05" value="${light.sun}"></label>
    <label>แสงฟ้า <input type="range" data-light="hemi" min="0" max="3" step="0.05" value="${light.hemi}"></label>
    <label>Exposure <input type="range" data-light="exposure" min="0.4" max="2" step="0.02" value="${light.exposure}"></label>
  </div>
  <p class="pv-note">GLB ที่พบใน manifest: <span id="pv-manifest">-</span></p>
  <a class="pv-back" href="./index.html">← กลับไปที่เกม</a>
`;
panel.prepend(info);

const rotate = panel.querySelector<HTMLInputElement>('#pv-rotate')!;
let talking = false;
let turning = false;
const speedInput = panel.querySelector<HTMLInputElement>('#pv-speed')!;
const syncSpeed = () => { panel.querySelector('#pv-speed-v')!.textContent = speedInput.value; };
speedInput.oninput = syncSpeed;
panel.querySelector<HTMLSelectElement>('#pv-char')!.onchange = (e) => { const v = +(e.target as HTMLSelectElement).value; if (v < 0) showLineup(); else select(v); };
panel.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.onclick = () => {
  const m = b.dataset.mode as typeof mode;
  if (m === 'jump') { jumpT = 0; return; }
  mode = m;
  if (m === 'walk' && +speedInput.value > 6) { speedInput.value = '5'; syncSpeed(); }
  if (m === 'run' && +speedInput.value < 7) { speedInput.value = '9'; syncSpeed(); }
  panel.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('on', x === b));
});
panel.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((b) => b.onclick = () => { character?.play(b.dataset.act as OneShot); lineup.forEach((c) => c.play(b.dataset.act as OneShot)); });
panel.querySelector<HTMLButtonElement>('[data-talk]')!.onclick = (e) => { talking = !talking; (e.target as HTMLElement).classList.toggle('on', talking); };
panel.querySelector<HTMLButtonElement>('[data-turn]')!.onclick = (e) => { turning = !turning; (e.target as HTMLElement).classList.toggle('on', turning); };

panel.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((b) => b.onclick = () => {
  rotate.checked = false;
  const v = b.dataset.cam;
  if (v === 'front') { camera.position.set(0, 1.4, 4.8); controls.target.set(0, 1.0, 0); }
  if (v === 'side') { camera.position.set(4.8, 1.4, 0); controls.target.set(0, 1.0, 0); }
  if (v === 'back') { camera.position.set(0, 1.6, -4.8); controls.target.set(0, 1.0, 0); }
  if (v === 'face') { camera.position.set(0.3, 1.7, 1.6); controls.target.set(0, 1.55, 0); }
});
panel.querySelectorAll<HTMLInputElement>('[data-light]').forEach((inp) => inp.oninput = () => { (light as Record<string, number>)[inp.dataset.light!] = +inp.value; applyLight(); });

// ---------- loop ----------
const timer = new THREE.Timer();
timer.connect(document);
let facing = 0;
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

function frame() {
  timer.update();
  const dt = Math.min(0.05, timer.getDelta());
  controls.autoRotate = rotate.checked;
  controls.update();
  const all = character ? [character] : lineup;
  if (all.length) {
    const target = mode === 'idle' ? 0 : +speedInput.value;
    modeSpeed += (target - modeSpeed) * (1 - Math.exp(-dt * 8));
    const inp: LocoInput = { speed: modeSpeed, vy: 0, grounded: true, turnRate: 0, talking, groundGap: 0 };
    if (turning) { facing += dt * 2.6; inp.turnRate = 2.6; }
    all.forEach((c) => (c.root.rotation.y = facing));
    let jy = 0;
    if (jumpT >= 0) {
      // จำลองการกระโดดอยู่กับที่: ขึ้น → ลอย → ลงพื้น
      jumpT += dt;
      const vy0 = 9, g = 26;
      const y = vy0 * jumpT - 0.5 * g * jumpT * jumpT;
      if (y <= 0 && jumpT > 0.05) jumpT = -1;
      else { inp.grounded = false; inp.vy = vy0 - g * jumpT; inp.groundGap = y; jy = y; }
    }
    all.forEach((c) => { c.root.position.y = jy; c.update(dt, inp); });
    const d = all[0].debug;
    panel.querySelector('#pv-state')!.textContent = `สถานะ: ${d.state}${d.layers.length ? ` • ผสมท่า: ${d.layers.join(' + ')}` : ''}`;
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

(async () => {
  await loadCharacterManifest();
  const m = characterManifest();
  panel.querySelector('#pv-manifest')!.textContent = Object.keys(m).length ? Object.entries(m).map(([k, v]) => `${k} → ${v}`).join(', ') : `ไม่มี (ตัวละคร ${Object.keys(CHARACTER_CONFIGS).length} แบบใช้ตัวละครสำรอง)`;
  const q = new URLSearchParams(location.search).get('c');
  if (q === 'all') showLineup();
  else select(q ? Math.max(0, Math.min(PREVIEW_CHARACTERS.length - 1, +q)) : 0);
  (panel.querySelector('#pv-char') as HTMLSelectElement).value = String(charIndex);
  resize();
  frame();
  (window as unknown as { preview: unknown }).preview = { get character() { return character; }, select, camera, controls, setMode: (m: typeof mode) => { mode = m; }, jump: () => { jumpT = 0; } };
})();
