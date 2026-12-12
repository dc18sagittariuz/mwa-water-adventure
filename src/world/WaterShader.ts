import * as THREE from 'three';

/**
 * Shader น้ำแบบ stylized ที่ยังเบาพอสำหรับมือถือ
 * - สีตามความลึก (ตื้น = ฟ้าอมเขียว, ลึก = น้ำเงินเข้ม) จาก attribute "depth"
 * - ระลอกน้ำไหลตามทิศทางการไหล (noise 2 ชั้น) + แสงสะท้อนดวงอาทิตย์ + fresnel สะท้อนท้องฟ้า
 * - ฟองน้ำริมตลิ่ง/ริมผนัง และริ้วน้ำไหล
 */
export const waterUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.45, 0.8, 0.35).normalize() },
  uSky: { value: new THREE.Color('#9fcdf0') },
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
  wp.y += (sin(wp.x * 0.55 + uTime * 1.6) * 0.5 + cos(wp.z * 0.45 + uTime * 1.25) * 0.5) * 0.05 * w;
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
uniform vec3 uFoam;
uniform vec3 uSunDir;
uniform float uOpacity;
uniform float uFoamAmount;
uniform float uDepthScale;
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
  vec3 N = normalize(vec3(-dx * 2.2, 1.0, -dz * 2.2));
  vec3 V = normalize(cameraPosition - vWorld);

  float d = clamp(vDepth / uDepthScale, 0.0, 1.0);
  vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 1.0, d));
  // คลื่นเล็ก ๆ ทำให้สีมีมิติ
  col *= 0.92 + 0.16 * h2;
  // สะท้อนท้องฟ้า (fresnel)
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
  col = mix(col, uSky, clamp(fres * 0.5, 0.0, 0.45));
  // ประกายแดด
  vec3 H = normalize(uSunDir + V);
  float spec = pow(clamp(dot(N, H), 0.0, 1.0), 120.0);
  col += vec3(1.0, 0.97, 0.9) * spec * 0.9;
  // ริ้วน้ำไหล
  float streak = smoothstep(0.66, 0.74, fbm(p * vec2(1.4, 0.16) - flow * 1.9));
  col = mix(col, uFoam, streak * 0.12 * uFoamAmount);
  // ฟองริมตลิ่ง
  if (vDepth < 0.015) discard;
  float shore = 1.0 - smoothstep(0.03, 0.3, vDepth);
  float fn = fbm(p * 1.6 - flow * 1.2 + vec2(uTime * 0.15, 0.0));
  float foam = smoothstep(0.45, 0.85, shore * (0.35 + fn * 0.9)) * 0.85 * uFoamAmount;
  float foamLine = smoothstep(0.06, 0.0, abs(vDepth - 0.4 - 0.08 * sin(uTime * 1.3 + p.y * 0.8))) * step(0.5, fn) * 0.35 * uFoamAmount;
  col = mix(col, uFoam, clamp(foam + foamLine * (1.0 - foam), 0.0, 1.0));

  float alpha = mix(0.55, 0.93, smoothstep(0.0, 0.7, d));
  alpha = max(alpha, foam);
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
    }]),
  });
  // ใช้ uniform เวลา/แสงร่วมกันทุกวัสดุน้ำ (merge จะ clone จึงต้องผูกเองภายหลัง)
  Object.assign(m.uniforms, waterUniforms);
  return m;
}
