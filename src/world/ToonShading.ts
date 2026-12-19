import * as THREE from 'three';

/**
 * สไตล์ภาพ toon (Art Bible แบบ C): แสงเป็นขั้น 3 โทน เงาขอบคม และเส้นขอบหมึกสีกรมท่า
 *
 * - แสง: แก้ ShaderChunk ของ three.js ครั้งเดียวตอนเริ่มเกม จึงมีผลกับวัสดุมาตรฐานทุกชิ้น
 *   (MeshStandard / Physical / Lambert / Phong ทั้งโมเดล Meshy และของที่สร้างด้วยโค้ด) โดยไม่ต้องแก้วัสดุทีละชิ้น
 *   ShaderMaterial ที่เขียนเอง (น้ำ ท้องฟ้า) ไม่ได้รับผล
 * - เส้นขอบ: post-process 1 รอบ ตรวจขอบจาก depth (ปิดในกราฟิก "ต่ำ")
 * - ปิดทั้งหมดได้ด้วย `?toon=0` ใน URL (ใช้ถ่ายภาพเทียบก่อน/หลัง)
 */
export const TOON_ENABLED = typeof location === 'undefined' || new URLSearchParams(location.search).get('toon') !== '0';

let patched = false;

/** เรียกก่อนสร้างวัสดุ/compile shader ใด ๆ */
export function installToonShading() {
  if (patched || !TOON_ENABLED) return;
  patched = true;
  const C = THREE.ShaderChunk as unknown as Record<string, string>;

  // 3 โทน: ด้านมืด 0, โทนกลาง 0.58, ด้านสว่าง 1 (smoothstep แคบ ๆ กันขอบหยัก)
  C.common += `
float toonBand( const in float x ) {
  return smoothstep( 0.0, 0.05, x ) * 0.58 + smoothstep( 0.42, 0.48, x ) * 0.42;
}
float toonShadow( const in float s ) {
  return mix( 0.35, 1.0, smoothstep( 0.4, 0.6, s ) );
}
`;
  const dotLine = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );';
  const toonLine = 'float dotNL = toonBand( dot( geometryNormal, directLight.direction ) );';
  for (const k of ['lights_physical_pars_fragment', 'lights_lambert_pars_fragment', 'lights_phong_pars_fragment']) {
    if (!C[k].includes(dotLine)) { console.warn('[Toon] ไม่พบบรรทัดแสงใน', k); continue; }
    C[k] = C[k].replace(dotLine, toonLine);
  }
  // ไฮไลต์สะท้อนแสงแบบนุ่มของวัสดุสมจริงทำให้ดูเป็นพลาสติก: ลดลงให้เหลือแต้มเล็ก ๆ แบบการ์ตูน
  C.lights_physical_pars_fragment = C.lights_physical_pars_fragment.replace(
    'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;',
    'reflectedLight.directSpecular += irradiance * min( specularBRDF, vec3( 0.6 ) ) * 0.5 * material.multiScatteringCompensation;',
  );
  // เงาจากแสงอาทิตย์: ขอบคมขึ้น และไม่ดำสนิท (แสงฟ้าช่วยเติม)
  const shadowRe = /(getShadow\( directionalShadowMap\[ i \][^;]*?\)) : 1\.0;/;
  if (shadowRe.test(C.lights_fragment_begin)) C.lights_fragment_begin = C.lights_fragment_begin.replace(shadowRe, 'toonShadow( $1 ) : 1.0;');
  else console.warn('[Toon] ไม่พบบรรทัดเงาใน lights_fragment_begin');
}

/** เส้นขอบหมึกจาก depth + tone mapping/แปลงสีขั้นสุดท้าย (แทนการ render ลงจอตรง ๆ) */
export class ToonOutlinePass {
  private target: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private size = new THREE.Vector2();

  constructor(private renderer: THREE.WebGLRenderer, samples: number) {
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples,
      depthTexture: new THREE.DepthTexture(1, 1),
    });
    const mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: this.target.texture },
        tDepth: { value: this.target.depthTexture },
        texel: { value: new THREE.Vector2() },
        cameraNear: { value: 0.1 },
        cameraFar: { value: 600 },
        ink: { value: new THREE.Color('#1b2747') },
        thickness: { value: 1 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        #include <packing>
        uniform sampler2D tColor; uniform sampler2D tDepth;
        uniform vec2 texel; uniform float cameraNear; uniform float cameraFar; uniform vec3 ink; uniform float thickness;
        varying vec2 vUv;
        float lin(vec2 uv){ return perspectiveDepthToViewZ(texture2D(tDepth, uv).x, cameraNear, cameraFar) * -1.0; }
        void main(){
          vec4 col = texture2D(tColor, vUv);
          vec2 o = texel * thickness;
          float d = lin(vUv);
          float gap = 0.0; vec2 far = vUv;
          for (int i = 0; i < 8; i++) {
            float a = float(i) * 0.7853982;
            vec2 uv = vUv + vec2(cos(a), sin(a)) * o;
            float g = lin(uv) - d;
            if (g > gap) { gap = g; far = uv; }
          }
          // ขอบนอกเท่านั้น: เพื่อนบ้านที่ "ไกลกว่า" เรามาก (ไม่วาดเส้นบนพื้นเอียง)
          float edge = smoothstep(0.05, 0.12, gap / max(d, 0.5));
          // จางลงตามระยะ กันเส้นยุบยับที่ไกล ๆ
          edge *= 1.0 - smoothstep(40.0, 100.0, d);
          // ของล่องหน/โปร่งใสที่เขียน depth (จุดชน ทริกเกอร์) สีเหมือนพื้นหลัง: ไม่ต้องมีเส้น
          vec3 cf = texture2D(tColor, far).rgb;
          edge *= smoothstep(0.015, 0.06, length(col.rgb - cf) / (0.25 + max(max(col.r, col.g), col.b)));
          col.rgb = mix(col.rgb, ink, edge * 0.85);
          gl_FragColor = vec4(col.rgb, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.quad.frustumCulled = false;
  }

  setSize() {
    this.renderer.getDrawingBufferSize(this.size);
    this.target.setSize(this.size.x, this.size.y);
    this.quad.material.uniforms.texel.value.set(1 / this.size.x, 1 / this.size.y);
    // เส้นหนาขึ้นเล็กน้อยบนจอความละเอียดสูง
    this.quad.material.uniforms.thickness.value = Math.max(1.5, this.renderer.getPixelRatio() * 1.4);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const u = this.quad.material.uniforms;
    u.cameraNear.value = camera.near; u.cameraFar.value = camera.far;
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quad, this.orthoCam);
  }

  dispose() {
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}
