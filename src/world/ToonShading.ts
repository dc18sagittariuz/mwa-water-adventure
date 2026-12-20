import * as THREE from 'three';

/**
 * สไตล์ภาพ toon (Art Bible แบบ C): แสงเป็นขั้น 3 โทน เงาขอบคม และเส้นขอบหมึกสีกรมท่า
 *
 * - แสง: แก้ ShaderChunk ของ three.js ครั้งเดียวตอนเริ่มเกม จึงมีผลกับวัสดุมาตรฐานทุกชิ้น
 *   (MeshStandard / Physical / Lambert / Phong ทั้งโมเดล Meshy และของที่สร้างด้วยโค้ด) โดยไม่ต้องแก้วัสดุทีละชิ้น
 *   ShaderMaterial ที่เขียนเอง (น้ำ ท้องฟ้า) ไม่ได้รับผล
 * - เส้นขอบ: post-process 1 รอบ ตรวจขอบจาก depth (ปิดในกราฟิก "ต่ำ")
 * - ปิดทั้งหมดได้ด้วย `?toon=0` ใน URL (ใช้ถ่ายภาพเทียบก่อน/หลัง)
 * - v10 (ยกระดับงานภาพ): ขอบโทนนุ่มขึ้น เงาไม่ดำ เส้นขอบเป็นสีเข้มของวัตถุ + AO เบา ๆ ที่ซอก/โคนวัตถุ
 *   bloom เล็กน้อยรอบจุดสว่างจัด และเกรดสีให้เงาอมฟ้า (ทั้งหมดอยู่ใน post-process รอบเดียวกับเส้นขอบ)
 */
export const TOON_ENABLED = typeof location === 'undefined' || new URLSearchParams(location.search).get('toon') !== '0';

let patched = false;

/** เรียกก่อนสร้างวัสดุ/compile shader ใด ๆ */
export function installToonShading() {
  if (patched || !TOON_ENABLED) return;
  patched = true;
  const C = THREE.ShaderChunk as unknown as Record<string, string>;

  // Soft cel (ปรับปรุงงานภาพ v10): ยังเป็น 3 โทน แต่ขอบระหว่างโทนนุ่มขึ้น และด้านมืดไม่ดำ (0.22)
  // เดิมเป็นขั้นคม 0 / 0.58 / 1 ทำให้ภาพดูแข็งและมืด
  C.common += `
float toonBand( const in float x ) {
  return 0.22 + smoothstep( -0.12, 0.22, x ) * 0.43 + smoothstep( 0.3, 0.62, x ) * 0.35;
}
float toonShadow( const in float s ) {
  return mix( 0.5, 1.0, smoothstep( 0.2, 0.8, s ) );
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
        ink: { value: new THREE.Color('#2c3b52') },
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
          // ระยะตัวอย่าง AO / แสงเรือง: กว้างขึ้นเมื่อของอยู่ใกล้ (ประมาณ 0.35 m บนวัตถุ)
          float aoR = clamp(22.0 / max(d, 1.0), 2.5, 16.0) * thickness;
          float occ = 0.0; vec3 glow = vec3(0.0);
          for (int i = 0; i < 8; i++) {
            float a = float(i) * 0.7853982;
            vec2 dir = vec2(cos(a), sin(a));
            vec2 uv = vUv + dir * o;
            float g = lin(uv) - d;
            if (g > gap) { gap = g; far = uv; }
            // Ambient occlusion แบบเบา: เพื่อนบ้านที่ "ใกล้กล้องกว่า" ในระยะสั้น = มุมอับ (โคนต้นไม้ ฐานอาคาร ซอกผนัง)
            vec2 uv2 = vUv + vec2(cos(a + 0.39), sin(a + 0.39)) * aoR * texel * (i < 4 ? 0.55 : 1.0);
            float dz = d - lin(uv2);
            occ += smoothstep(0.04, 0.35, dz) * (1.0 - smoothstep(0.9, 2.2, dz));
            // Bloom เล็กน้อย: เฉพาะจุดที่สว่างจัด (ประกายแดดบนน้ำ ไฟ) เรืองออกมารอบ ๆ
            vec3 cs = texture2D(tColor, vUv + dir * o * 3.5).rgb;
            glow += max(cs - 0.92, 0.0);
          }
          float ao = 1.0 - clamp(occ / 8.0, 0.0, 1.0) * 0.42 * (1.0 - smoothstep(30.0, 70.0, d));
          col.rgb *= ao;
          // ขอบนอกเท่านั้น: เพื่อนบ้านที่ "ไกลกว่า" เรามาก (ไม่วาดเส้นบนพื้นเอียง)
          float edge = smoothstep(0.06, 0.16, gap / max(d, 0.5));
          // จางลงตามระยะ กันเส้นยุบยับที่ไกล ๆ
          edge *= 1.0 - smoothstep(25.0, 70.0, d);
          // ของล่องหน/โปร่งใสที่เขียน depth (จุดชน ทริกเกอร์) สีเหมือนพื้นหลัง: ไม่ต้องมีเส้น
          vec3 cf = texture2D(tColor, far).rgb;
          edge *= smoothstep(0.015, 0.06, length(col.rgb - cf) / (0.25 + max(max(col.r, col.g), col.b)));
          // v10: เส้นขอบนุ่มลง เป็นสีเข้มของวัตถุเอง (ไม่ใช่หมึกดำ) จึงกลืนกับงานศิลป์แบบ soft low poly
          vec3 inkCol = mix(ink, col.rgb * 0.45, 0.55);
          col.rgb = mix(col.rgb, inkCol, edge * 0.55);
          col.rgb += glow * 0.14;
          // เกรดสีขั้นสุดท้าย: ยกเงาให้อมฟ้าเล็กน้อย (แสงสะท้อนจากท้องฟ้า) และลดความสดลงนิดหน่อย
          float lum = dot(col.rgb, vec3(0.299, 0.587, 0.114));
          col.rgb = mix(vec3(lum), col.rgb, 0.94);
          col.rgb += vec3(0.010, 0.022, 0.040) * (1.0 - smoothstep(0.0, 0.6, lum));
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
