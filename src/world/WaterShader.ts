import * as THREE from 'three';

/**
 * Shader น้ำแบบ stylized ที่ยังเบาพอสำหรับมือถือ
 * - สีตามความลึก (ตื้น = ฟ้าอมเขียว, ลึก = น้ำเงินเข้ม) จาก attribute "depth"
 * - ระลอกน้ำไหลตามทิศทางการไหล (noise 2 ชั้น) + แสงสะท้อนดวงอาทิตย์ + fresnel สะท้อนท้องฟ้า
 * - ฟองน้ำริมตลิ่ง/ริมผนัง และริ้วน้ำไหล
 */
export const waterUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.45, 0.62, 0.38).normalize() },
  uSky: { value: new THREE.Color('#b9e3f7') },
  /** สีเงาสะท้อนของต้นไม้ริมตลิ่ง (แบบเรียบง่าย) */
  uBank: { value: new THREE.Color('#4f8f63') },
  uFoam: { value: new THREE.Color('#ffffff') },
};

const vert = /* glsl */ `
attribute float depth;
uniform float uTime;
uniform float uWave;
varying vec2 vUv;
varying float vDepth;
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vDepth = depth;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float w = clamp(depth, 0.0, 1.0) * uWave;
  wp.y += (sin(wp.x * 0.55 + uTime * 1.6) * 0.5 + cos(wp.z * 0.45 + uTime * 1.25) * 0.5) * 0.07 * w
    + sin(wp.x * 1.3 - wp.z * 0.9 + uTime * 2.4) * 0.02 * w;
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const frag = /* glsl */ `
uniform float uTime;
uniform vec2 uFlow;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uSky;
uniform vec3 uBank;
uniform vec3 uFoam;
uniform vec3 uSunDir;
uniform float uOpacity;
uniform float uFoamAmount;
uniform float uDepthScale;
uniform float uFish;
uniform float uLily;
varying vec2 vUv;
varying float vDepth;
varying vec3 vWorld;
#include <fog_pars_fragment>

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) { return noise(p) * 0.6 + noise(p * 2.03 + 7.1) * 0.3 + noise(p * 4.01 + 3.3) * 0.1; }

/** เงาปลาตัวเล็กว่ายวนในน้ำลึก: 1 ตัวต่อช่อง 5 m (บางช่อง) คืนค่า 0..1 */
float fish(vec2 w) {
  vec2 cell = floor(w / 5.0);
  float h = hash(cell + 17.0);
  if (h > 0.22) return 0.0;
  vec2 c = (cell + 0.5) * 5.0;
  float dirSign = h < 0.11 ? 1.0 : -1.0;
  float a = uTime * (0.35 + h * 1.5) * dirSign + h * 40.0;
  float r = 1.0 + h * 2.5;
  vec2 pos = c + vec2(cos(a), sin(a)) * r;
  vec2 fwd = vec2(-sin(a), cos(a)) * dirSign;
  vec2 d = w - pos;
  vec2 q = vec2(dot(d, fwd), dot(d, vec2(-fwd.y, fwd.x)));
  q.y += sin(q.x * 9.0 + uTime * 9.0) * 0.03; // หางส่าย
  float body = 1.0 - smoothstep(0.85, 1.0, length(q / vec2(0.32, 0.1)));
  vec2 t = q + vec2(0.36, 0.0);
  float tail = step(-0.14, t.x) * step(t.x, 0.0) * step(abs(t.y), -t.x * 0.9 + 0.01);
  return max(body, tail);
}

/** ใบบัว/พืชน้ำ ลอยนิ่งในน้ำตื้นริมตลิ่ง */
float lily(vec2 w, out float rim) {
  vec2 cell = floor(w / 1.6);
  float h = hash(cell + 3.7);
  rim = 0.0;
  if (h > 0.5) return 0.0;
  vec2 c = (cell + 0.25 + vec2(hash(cell + 1.3), hash(cell + 9.1)) * 0.5) * 1.6;
  vec2 d = w - c;
  float r = 0.28 + h * 0.4;
  float L = length(d);
  float ang = atan(d.y, d.x) + h * 30.0;
  float notch = step(0.18, abs(mod(ang, 6.2831853) - 3.14159));
  rim = smoothstep(r * 0.75, r, L);
  return (1.0 - smoothstep(r - 0.03, r, L)) * notch;
}

void main() {
  vec2 p = vUv;
  vec2 flow = uFlow * uTime;
  // ระลอกน้ำ 2 ชั้น เคลื่อนที่ตามทิศการไหลด้วยความเร็วต่างกัน
  vec2 q1 = p * vec2(0.45, 0.22) - flow * 0.9;
  vec2 q2 = p * vec2(0.9, 0.45) - flow * 1.5 + vec2(3.1, 1.7);
  float e = 0.15;
  float h1 = fbm(q1), h2 = fbm(q2);
  float dx = (fbm(q1 + vec2(e, 0.0)) - h1) + (fbm(q2 + vec2(e, 0.0)) - h2) * 0.6;
  float dz = (fbm(q1 + vec2(0.0, e)) - h1) + (fbm(q2 + vec2(0.0, e)) - h2) * 0.6;
  vec3 N = normalize(vec3(-dx * 2.6, 1.0, -dz * 2.6));
  vec3 V = normalize(cameraPosition - vWorld);

  if (vDepth < 0.015) discard;
  float d = clamp(vDepth / uDepthScale, 0.0, 1.0);
  // ไล่สี 3 ระดับตามความลึก: ริมตลิ่งสว่างใส → กลางน้ำ → ลึกเข้ม
  vec3 col = mix(uShallow * 1.12, uShallow, smoothstep(0.0, 0.25, d));
  col = mix(col, uDeep, smoothstep(0.2, 1.0, d));
  // คลื่นเล็ก ๆ ทำให้สีมีมิติ
  col *= 0.9 + 0.2 * h2;
  // เงาปลา (เฉพาะน้ำที่ลึกพอ)
  if (uFish > 0.0) {
    float f = fish(vWorld.xz) * smoothstep(0.35, 0.7, d) * uFish;
    col = mix(col, uDeep * 0.45, f * 0.75);
  }
  // สะท้อนท้องฟ้า (fresnel) + เงาต้นไม้ริมตลิ่งแบบเรียบง่าย (ใกล้ฝั่งสะท้อนสีเขียว เป็นริ้วตามคลื่น)
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  float bank = (1.0 - smoothstep(0.05, 0.45, d)) * smoothstep(0.35, 0.65, fbm(vWorld.xz * 0.25 + N.xz * 1.5));
  vec3 refl = mix(uSky, uBank, bank * 0.7);
  col = mix(col, refl, clamp(fres * 0.5 + bank * 0.12, 0.0, 0.45));
  // ประกายแดด: ไฮไลต์หลัก + ประกายระยิบระยับเล็ก ๆ ทั่วผิวน้ำ (bloom ในขั้นสุดท้ายทำให้เรือง)
  vec3 H = normalize(uSunDir + V);
  float nh = clamp(dot(N, H), 0.0, 1.0);
  float spec = pow(nh, 140.0) * 1.1 + pow(nh, 22.0) * 0.08;
  vec2 gw = vWorld.xz * 2.4;
  float glint = noise(gw + vec2(uTime * 0.9, -uTime * 0.6) + N.xz * 3.0) * noise(gw * 1.37 - vec2(uTime * 0.5, uTime * 0.8));
  glint = smoothstep(0.6, 0.72, glint) * (0.06 + pow(nh, 8.0) * 1.8);
  col += vec3(1.0, 0.97, 0.88) * (spec + glint * 0.9);
  // ริ้วน้ำไหล
  float streak = smoothstep(0.66, 0.74, fbm(p * vec2(1.4, 0.16) - flow * 1.9));
  col = mix(col, uFoam, streak * 0.1 * uFoamAmount);
  // ฟองริมตลิ่ง: ขอบฟองเป็นคลื่นเล็ก ๆ วิ่งเข้าหาฝั่ง
  float shore = 1.0 - smoothstep(0.03, 0.32, vDepth);
  float fn = fbm(p * 1.6 - flow * 1.2 + vec2(uTime * 0.15, 0.0));
  float foam = smoothstep(0.45, 0.85, shore * (0.35 + fn * 0.9)) * 0.9 * uFoamAmount;
  float wave = fract(vDepth * 2.2 - uTime * 0.35);
  float foamLine = smoothstep(0.08, 0.0, abs(wave - 0.5)) * (1.0 - smoothstep(0.2, 0.7, vDepth)) * step(0.45, fn) * 0.5 * uFoamAmount;
  col = mix(col, uFoam, clamp(foam + foamLine * (1.0 - foam), 0.0, 1.0));
  // ใบบัวลอยในน้ำตื้น (บางผืนน้ำ)
  float lilyA = 0.0;
  if (uLily > 0.0) {
    float rim;
    float zoneL = smoothstep(0.08, 0.3, d) * (1.0 - smoothstep(0.45, 0.7, d)) * step(0.5, noise(vWorld.xz * 0.15)) * uLily;
    lilyA = lily(vWorld.xz, rim) * zoneL;
    vec3 lc = mix(vec3(0.42, 0.74, 0.36), vec3(0.26, 0.54, 0.3), rim);
    col = mix(col, lc * (0.85 + 0.3 * h1), lilyA);
  }

  // ริมตลิ่งโปร่งใสมองเห็นพื้น กลางน้ำทึบขึ้น
  float alpha = mix(0.5, 0.95, smoothstep(0.0, 0.6, d));
  alpha = max(max(alpha, foam), lilyA);
  gl_FragColor = vec4(col, alpha * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export interface WaterLook {
  deep?: string;
  shallow?: string;
  /** ทิศทาง/ความเร็วการไหลในพิกัด uv (เมตร/วินาที) */
  flow?: [number, number];
  opacity?: number;
  foam?: number;
  depthScale?: number;
  wave?: number;
  /** เงาปลาว่ายในน้ำลึก 0..1 */
  fish?: number;
  /** ใบบัวในน้ำตื้นริมตลิ่ง 0..1 */
  lily?: number;
}

export function createWaterMaterial(o: WaterLook = {}) {
  const m = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    transparent: true,
    depthWrite: false,
    fog: true,
    side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uFlow: { value: new THREE.Vector2(...(o.flow ?? [0, 0.6])) },
      uDeep: { value: new THREE.Color(o.deep ?? '#1565a8') },
      uShallow: { value: new THREE.Color(o.shallow ?? '#4fc3c9') },
      uOpacity: { value: o.opacity ?? 1 },
      uFoamAmount: { value: o.foam ?? 1 },
      uDepthScale: { value: o.depthScale ?? 1.8 },
      uWave: { value: o.wave ?? 1 },
      uFish: { value: o.fish ?? 0 },
      uLily: { value: o.lily ?? 0 },
    }]),
  });
  // ใช้ uniform เวลา/แสงร่วมกันทุกวัสดุน้ำ (merge จะ clone จึงต้องผูกเองภายหลัง)
  Object.assign(m.uniforms, waterUniforms);
  return m;
}
