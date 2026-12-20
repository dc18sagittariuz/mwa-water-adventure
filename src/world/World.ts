import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GRAPHICS_PRESETS, type GraphicsQuality } from '../config/settings';
import { setDetailQuality, applyAnisotropy } from './detail';
import { installToonShading, ToonOutlinePass, TOON_ENABLED } from './ToonShading';
import { foliageUniforms } from './Foliage';

/** Renderer, Scene, แสง, ท้องฟ้า และหมอก */
export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  quality: GraphicsQuality = 'medium';
  baseFov = 55;
  private clouds: THREE.InstancedMesh;
  /** เฟส 2: เมฆวาดมือ (sprite) แทนเมฆทรงกลม เมื่อโหลดภาพเสร็จ */
  private cloudSprites: THREE.Sprite[] = [];
  private cloudData: { x: number; y: number; z: number; s: number; v: number }[] = [];
  /** เส้นขอบ toon (null = render ลงจอตรง ๆ เช่น กราฟิกต่ำ หรือ ?toon=0) */
  private outline: ToonOutlinePass | null = null;

  constructor(canvas: HTMLCanvasElement, quality: GraphicsQuality) {
    this.quality = quality;
    installToonShading();
    const p = GRAPHICS_PRESETS[quality];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: p.antialias, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Neutral tone mapping รักษาสีสดแบบการ์ตูน ไม่ซีดหรือเพี้ยนสีเหมือน ACES
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    // ใช้ระนาบตัด (clipping plane) เฉพาะวัสดุที่กำหนด เช่น ภาพตัดขวางถังตกตะกอน Zone C
    this.renderer.localClippingEnabled = true;
    // เงานุ่ม (PCF Soft) บน high, PCF ปกติบน medium/low
    this.renderer.shadowMap.type = quality === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600);
    this.scene.background = new THREE.Color('#a8ddf5');
    // หมอกบาง ๆ สีเดียวกับขอบฟ้า เริ่มใกล้ขึ้น ช่วยเชื่อมฉากไกล (ภูเขาวาดมือ) กับฉากใกล้ (โมเดล 3D) ให้กลมกลืน
    this.scene.fog = new THREE.Fog('#cfe8f4', 75, p.drawDistance);

    // บรรยากาศช่วง 09.00–10.00 น. (v10): แสงฟ้าสะท้อนสีฟ้าอ่อนเติมด้านเงา + แสงสะท้อนจากพื้นหญ้าโทนอุ่น
    this.hemi = new THREE.HemisphereLight('#cfeaff', '#a9bc86', 1.25);
    this.scene.add(this.hemi);
    // แดดเช้าสีเหลืองอ่อน มุมสูงราว 45° (ไม่ส้มเหมือนเย็น ไม่ขาวจ้าเหมือนเที่ยง)
    this.sun = new THREE.DirectionalLight('#fff1cc', 2.5);
    this.sun.position.set(45, 62, 38);
    this.sun.shadow.camera.left = -45; this.sun.shadow.camera.right = 45;
    this.sun.shadow.camera.top = 45; this.sun.shadow.camera.bottom = -45;
    this.sun.shadow.camera.near = 10; this.sun.shadow.camera.far = 250;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = 4; // ขอบเงานุ่ม (PCF)
    this.scene.add(this.sun, this.sun.target);

    // ท้องฟ้าไล่สี
    const skyGeo = new THREE.SphereGeometry(500, 24, 12);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color('#5fb0e6') }, mid: { value: new THREE.Color('#a8ddf5') }, bottom: { value: new THREE.Color('#e9f5f6') }, sunDir: { value: new THREE.Vector3(0.45, 0.62, 0.38).normalize() } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      // ท้องฟ้าไล่ 3 สี + แสงเรืองรอบดวงอาทิตย์ + ขอบฟ้าอุ่น ๆ
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir; varying vec3 vP;
        void main(){
          float h = clamp(vP.y, -0.2, 1.0);
          vec3 c = mix(bottom, mid, smoothstep(-0.02, 0.22, h));
          c = mix(c, top, smoothstep(0.2, 0.75, h));
          float s = max(dot(normalize(vP), sunDir), 0.0);
          c += vec3(1.0, 0.92, 0.75) * (pow(s, 600.0) * 1.6 + pow(s, 18.0) * 0.22);
          c = mix(c, vec3(1.0, 0.96, 0.88), (1.0 - smoothstep(0.0, 0.12, abs(h))) * 0.18);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.name = 'sky';
    sky.frustumCulled = false;
    sky.onBeforeRender = () => sky.position.copy(this.camera.position);
    this.scene.add(sky);

    // V3 Phase 3: เกาะและภูเขาไกล ๆ บนเส้นขอบฟ้า (เงาสีฟ้าจางแบบบรรยากาศ ติดตามกล้องเหมือนท้องฟ้า จึงไม่มีวันเดินไปถึง)
    {
      const parts: THREE.BufferGeometry[] = [];
      const rnd = (i: number) => { const s = Math.sin(i * 91.7) * 43758.5453; return s - Math.floor(s); };
      for (let i = 0; i < 34; i++) {
        const a = (i / 34) * Math.PI * 2 + rnd(i) * 0.12;
        if (rnd(i + 50) < 0.3) continue; // เว้นช่องให้เห็นทะเลเปิด
        const r = 315 + rnd(i + 7) * 20, h = 10 + rnd(i + 3) * 26, w = 30 + rnd(i + 11) * 45;
        const g = new THREE.ConeGeometry(w, h, 7, 1, true);
        g.translate(Math.cos(a) * r, h / 2 - 6, Math.sin(a) * r);
        g.deleteAttribute('uv');
        parts.push(g);
      }
      const far = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshBasicMaterial({ color: '#a9c8d8', fog: false, transparent: true, opacity: 0.85, depthWrite: false }));
      far.name = 'horizon_islands';
      far.frustumCulled = false;
      far.renderOrder = -1;
      far.onBeforeRender = () => far.position.set(this.camera.position.x, 0, this.camera.position.z);
      this.scene.add(far);

      // เฟส 2: ภูเขาขอบฟ้าวาดมือ (Nano Banana 3) รอบทิศ ปูซ้ำ 4 รอบแบบกลับด้านสลับจึงไม่มีรอยต่อ
      // โหลดเสร็จแล้วจึงซ่อนกรวยด้านบน (ถ้าโหลดไม่ได้ ยังเห็นกรวยเดิม)
      new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/environment/painted/horizon_hills.webp`, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = THREE.MirroredRepeatWrapping;
        t.repeat.set(4, 1);
        const R = 330, H = (2 * Math.PI * R / 4) * (t.image.height / t.image.width);
        const g = new THREE.CylinderGeometry(R, R, H, 96, 1, true);
        g.translate(0, H / 2 - 9, 0);
        const ring = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, color: '#eef4f6', side: THREE.BackSide, transparent: true, alphaTest: 0.02, depthWrite: false, fog: false }));
        ring.name = 'horizon_painted';
        ring.frustumCulled = false;
        ring.renderOrder = -1;
        ring.onBeforeRender = () => ring.position.set(this.camera.position.x, 0, this.camera.position.z);
        this.scene.add(ring);
        far.visible = false;
      });
    }

    // เมฆ low-poly
    // เมฆปุยนุ่ม: ก้อนกลมหลายก้อนรวมกัน ด้านล่างแบน
    const puffs: THREE.BufferGeometry[] = [];
    for (const [px, py, pz, r] of [[0, 0.3, 0, 1.25], [1.3, 0.05, 0.2, 0.95], [-1.3, 0.0, -0.1, 0.9], [0.5, 0.75, -0.2, 0.85], [-0.6, 0.55, 0.3, 0.8], [2.2, -0.15, 0, 0.6]] as const) {
      const g = new THREE.SphereGeometry(r, 14, 10);
      g.translate(px, py, pz);
      g.deleteAttribute('uv');
      puffs.push(g);
    }
    const cloudGeo = mergeGeometries(puffs)!;
    const cp = cloudGeo.getAttribute('position');
    for (let i = 0; i < cp.count; i++) if (cp.getY(i) < -0.25) cp.setY(i, -0.25 + (cp.getY(i) + 0.25) * 0.25);
    cloudGeo.computeVertexNormals();
    this.clouds = new THREE.InstancedMesh(cloudGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#dfeaf5', emissiveIntensity: 0.55, fog: false }), 22);
    for (let c = 0; c < 22; c++) {
      this.cloudData[c] = { x: -240 + Math.random() * 480, y: 62 + Math.random() * 30, z: -230 + Math.random() * 420, s: 5 + Math.random() * 5, v: 1.2 + Math.random() * 0.8 };
    }
    this.clouds.frustumCulled = false;
    this.scene.add(this.clouds);
    // เฟส 2: เมฆสีน้ำ 4 แบบ (Nano Banana 3) ในภาพเดียว 2x2 แต่ละก้อนหันหาผู้เล่นเสมอ
    new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/environment/painted/clouds_atlas.webp`, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      const mats = [0, 1, 2, 3].map((k) => {
        const tex = t.clone();
        tex.repeat.set(0.5, 0.5);
        tex.offset.set((k % 2) * 0.5, k < 2 ? 0.5 : 0);
        return new THREE.SpriteMaterial({ map: tex, fog: false, depthWrite: false, color: '#f4f8fb' });
      });
      this.cloudSprites = this.cloudData.map((_, i) => {
        const sp = new THREE.Sprite(mats[i % 4]);
        sp.frustumCulled = false;
        sp.renderOrder = -1;
        this.scene.add(sp);
        return sp;
      });
      this.clouds.visible = false;
      this.updateClouds(0);
    });
    this.updateClouds(0);

    this.applyQuality(quality);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  applyQuality(q: GraphicsQuality) {
    this.quality = q;
    const p = GRAPHICS_PRESETS[q];
    const mobile = document.body.classList.contains('touch');
    // จำกัดความละเอียดบนมือถือ
    const maxPR = mobile ? Math.min(p.pixelRatio, 1.25) : p.pixelRatio;
    setDetailQuality(q, this.renderer, mobile);
    applyAnisotropy(this.scene);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPR));
    this.renderer.shadowMap.enabled = p.shadows;
    this.renderer.shadowMap.type = q === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.sun.castShadow = p.shadows;
    this.sun.shadow.mapSize.set(p.shadowMapSize, p.shadowMapSize);
    this.sun.shadow.map?.dispose();
    (this.sun.shadow as unknown as { map: null }).map = null;
    (this.scene.fog as THREE.Fog).far = p.drawDistance;
    this.camera.far = p.drawDistance + 200;
    this.camera.updateProjectionMatrix();
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
    // เส้นขอบ toon: กลาง/สูงเท่านั้น (MSAA ทำใน render target แทน antialias ของ canvas)
    this.outline?.dispose();
    this.outline = TOON_ENABLED && q !== 'low' ? new ToonOutlinePass(this.renderer, p.antialias ? 4 : 0) : null;
    this.outline?.setSize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.outline?.setSize();
    this.camera.aspect = w / h;
    // แนวตั้ง (มือถือ) ใช้ FOV กว้างกว่าเพื่อให้เห็นรอบตัว ตัวละครยังสูง ~22–25% ของจอ
    this.camera.fov = w / h < 1.2 ? 64 : 55;
    this.baseFov = this.camera.fov;
    this.camera.updateProjectionMatrix();
  }

  /** ให้เงาติดตามผู้เล่น */
  followSun(focus: THREE.Vector3) {
    this.sun.position.set(focus.x + 45, focus.y + 62, focus.z + 38);
    this.sun.target.position.copy(focus);
    foliageUniforms.uFocus.value.set(focus.x, focus.y + 1.2, focus.z);
  }

  private updateClouds(dt: number) {
    const d = new THREE.Object3D();
    this.cloudData.forEach((c, i) => {
      c.x += c.v * dt;
      if (c.x > 240) c.x -= 480;
      d.position.set(c.x, c.y, c.z);
      d.scale.set(c.s * 1.5, c.s * 0.85, c.s);
      d.updateMatrix();
      this.clouds.setMatrixAt(i, d.matrix);
      const sp = this.cloudSprites[i];
      if (sp) { sp.position.set(c.x, c.y, c.z); sp.scale.set(c.s * 5.2, c.s * 2.6, 1); }
    });
    this.clouds.instanceMatrix.needsUpdate = true;
  }

  update(dt: number) { this.updateClouds(dt); }
  render() {
    if (this.outline) this.outline.render(this.scene, this.camera);
    else this.renderer.render(this.scene, this.camera);
  }
}
