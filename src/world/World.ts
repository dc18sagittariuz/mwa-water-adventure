import * as THREE from 'three';
import { GRAPHICS_PRESETS, type GraphicsQuality } from '../config/settings';

/** Renderer, Scene, แสง, ท้องฟ้า และหมอก */
export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  quality: GraphicsQuality = 'medium';
  private clouds: THREE.InstancedMesh;
  private cloudData: { x: number; y: number; z: number; s: number; v: number }[] = [];

  constructor(canvas: HTMLCanvasElement, quality: GraphicsQuality) {
    this.quality = quality;
    const p = GRAPHICS_PRESETS[quality];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: p.antialias, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 600);
    this.scene.background = new THREE.Color('#9fd8ff');
    this.scene.fog = new THREE.Fog('#bfe5ff', 90, p.drawDistance);

    this.hemi = new THREE.HemisphereLight('#dff3ff', '#6a9a55', 1.1);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff4dc', 2.0);
    this.sun.position.set(60, 90, 40);
    this.sun.shadow.camera.left = -45; this.sun.shadow.camera.right = 45;
    this.sun.shadow.camera.top = 45; this.sun.shadow.camera.bottom = -45;
    this.sun.shadow.camera.near = 10; this.sun.shadow.camera.far = 250;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);

    // ท้องฟ้าไล่สี
    const skyGeo = new THREE.SphereGeometry(500, 24, 12);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color('#3f9ee8') }, bottom: { value: new THREE.Color('#d6f0ff') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.1,0.0,1.0); gl_FragColor = vec4(mix(bottom, top, h),1.0); }',
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.name = 'sky';
    sky.frustumCulled = false;
    sky.onBeforeRender = () => sky.position.copy(this.camera.position);
    this.scene.add(sky);

    // เมฆ low-poly
    const cloudGeo = new THREE.IcosahedronGeometry(1, 0);
    this.clouds = new THREE.InstancedMesh(cloudGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, emissive: '#ffffff', emissiveIntensity: 0.35, fog: false }), 60);
    let k = 0;
    for (let c = 0; c < 15; c++) {
      const cx = -220 + Math.random() * 440, cz = -220 + Math.random() * 400, cy = 70 + Math.random() * 30;
      for (let j = 0; j < 4; j++) this.cloudData[k++] = { x: cx + j * 5 - 7, y: cy + (j % 2) * 2, z: cz + (j % 3) * 2, s: 4 + Math.random() * 4, v: 1.5 };
    }
    this.clouds.frustumCulled = false;
    this.scene.add(this.clouds);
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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPR));
    this.renderer.shadowMap.enabled = p.shadows;
    this.sun.castShadow = p.shadows;
    this.sun.shadow.mapSize.set(p.shadowMapSize, p.shadowMapSize);
    this.sun.shadow.map?.dispose();
    (this.sun.shadow as unknown as { map: null }).map = null;
    (this.scene.fog as THREE.Fog).far = p.drawDistance;
    this.camera.far = p.drawDistance + 200;
    this.camera.updateProjectionMatrix();
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1.2 ? 70 : 60;
    this.camera.updateProjectionMatrix();
  }

  /** ให้เงาติดตามผู้เล่น */
  followSun(focus: THREE.Vector3) {
    this.sun.position.set(focus.x + 40, focus.y + 80, focus.z + 30);
    this.sun.target.position.copy(focus);
  }

  private updateClouds(dt: number) {
    const d = new THREE.Object3D();
    this.cloudData.forEach((c, i) => {
      c.x += c.v * dt;
      if (c.x > 240) c.x -= 480;
      d.position.set(c.x, c.y, c.z);
      d.scale.set(c.s * 1.6, c.s * 0.8, c.s);
      d.updateMatrix();
      this.clouds.setMatrixAt(i, d.matrix);
    });
    this.clouds.instanceMatrix.needsUpdate = true;
  }

  update(dt: number) { this.updateClouds(dt); }
  render() { this.renderer.render(this.scene, this.camera); }
}
