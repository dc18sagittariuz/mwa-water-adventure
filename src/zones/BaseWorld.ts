import { meshyForest } from '../world/MeshyForest';
import * as THREE from 'three';
import { ROAD_PATH, TRAIL_PATHS, RIVER_PATH, RIVER_HALF_WIDTH, BRIDGES, CANAL, SUMP, WORLD_BOUNDS } from '../config/worldLayout';
import { GRAPHICS_PRESETS } from '../config/settings';
import { buildTerrainMesh, terrainHeight } from '../world/Terrain';
import { buildRibbon } from '../world/geometry';
import { createRocks, createReeds, type TreeSpot } from '../world/Props';
import { distToPolyline, mulberry32 } from '../core/math';
import type { ZoneContext } from './ZoneContext';

function roadTexture(dirt: boolean) {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 128;
  const c = cv.getContext('2d')!;
  c.fillStyle = dirt ? '#d2b48c' : '#66707a';
  c.fillRect(0, 0, 64, 128);
  // ลายจุดเล็ก ๆ
  for (let i = 0; i < 120; i++) {
    c.fillStyle = dirt ? (i % 2 ? '#c4a57a' : '#dcc39b') : (i % 2 ? '#5f6871' : '#717b85');
    c.fillRect((i * 37) % 64, (i * 61) % 128, 2, 2);
  }
  if (!dirt) {
    c.fillStyle = '#ffffff';
    c.fillRect(30, 10, 4, 50);
    c.fillStyle = '#e0e0e0';
    c.fillRect(2, 0, 3, 128); c.fillRect(59, 0, 3, 128);
  } else {
    c.fillStyle = '#b89a70';
    c.fillRect(0, 0, 5, 128); c.fillRect(59, 0, 5, 128);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** พื้น ถนน แม่น้ำ และภูเขาโดยรอบ (ใช้ร่วมทุก Zone) */
export function buildBaseWorld(ctx: ZoneContext) {
  const { scene, col, water } = ctx;
  const preset = GRAPHICS_PRESETS[ctx.quality];
  scene.add(buildTerrainMesh(preset.terrainSeg));

  // ถนนและทางเดิน
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTexture(false), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 });
  const road = new THREE.Mesh(buildRibbon(ROAD_PATH, 7, terrainHeight, 0.06, 8, 1.5), roadMat);
  road.receiveShadow = true;
  scene.add(road);
  const dirtMat = new THREE.MeshStandardMaterial({ map: roadTexture(true), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 });
  for (const t of TRAIL_PATHS) {
    const m = new THREE.Mesh(buildRibbon(t, 2.6, terrainHeight, 0.05, 4, 1.5), dirtMat);
    m.receiveShadow = true;
    scene.add(m);
  }

  // แม่น้ำ (น้ำไหลจากเขื่อนสู่คลองส่งน้ำ)
  const riverY = -0.55;
  water.addRiver(RIVER_PATH, (RIVER_HALF_WIDTH + 3.5) * 2, riverY, terrainHeight, { flow: [0, 0.75], deep: '#1d5f8a', shallow: '#5aa89a', depthScale: 1.6 });
  water.addFlowArrows(RIVER_PATH.slice(0, -1), riverY + 0.05, 10, 2.2, 1.3);

  // กั้นไม่ให้เดินลงแม่น้ำ คลอง และบ่อสูบ (ยกเว้นบนสะพาน)
  col.addBlocker((x, z) => {
    for (const b of BRIDGES) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return false;
    if (x > CANAL.x0 - 1 && x < SUMP.x1 + 0.5 && Math.abs(z) < (x > SUMP.x0 ? SUMP.z1 + 0.5 : CANAL.halfWidth + 0.5)) return true;
    return distToPolyline(x, z, RIVER_PATH) < RIVER_HALF_WIDTH + 1.0;
  });

  // ก้อนหินริมตลิ่ง
  const rng = mulberry32(77);
  const rocks: { x: number; y: number; z: number; s: number; rot: number }[] = [];
  for (let i = 0; i < 90; i++) {
    const seg = Math.floor(rng() * (RIVER_PATH.length - 1));
    const [ax, az] = RIVER_PATH[seg], [bx, bz] = RIVER_PATH[seg + 1];
    const t = rng();
    const len = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / len, nz = (bx - ax) / len;
    const side = rng() < 0.5 ? -1 : 1;
    const off = RIVER_HALF_WIDTH + 0.6 + rng() * 1.6;
    const x = ax + (bx - ax) * t + nx * side * off, z = az + (bz - az) * t + nz * side * off;
    if (BRIDGES.some((b) => x > b.x0 - 1 && x < b.x1 + 1 && z > b.z0 - 1 && z < b.z1 + 1)) continue;
    rocks.push({ x, y: terrainHeight(x, z) - 0.1, z, s: 0.3 + rng() * 0.5, rot: rng() * 3 });
  }
  // หินโผล่กลางน้ำตื้นบางก้อน ทำให้เห็นน้ำแตกเป็นฟอง
  for (let i = 0; i < 14; i++) {
    const seg = 2 + Math.floor(rng() * (RIVER_PATH.length - 6));
    const [ax, az] = RIVER_PATH[seg], [bx, bz] = RIVER_PATH[seg + 1];
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const nx = -(bz - az) / len, nz = (bx - ax) / len;
    const off = (rng() < 0.5 ? -1 : 1) * (2.2 + rng() * 1.8);
    const x = ax + nx * off, z = az + nz * off;
    if (BRIDGES.some((b) => x > b.x0 - 2 && x < b.x1 + 2 && z > b.z0 - 2 && z < b.z1 + 2)) continue;
    rocks.push({ x, y: terrainHeight(x, z) + 0.9, z, s: 0.5 + rng() * 0.4, rot: rng() * 3 });
  }
  scene.add(createRocks(rocks));

  // กอกกริมตลิ่ง (เฉพาะช่วงน้ำตื้น)
  const reeds: { x: number; y: number; z: number; s: number }[] = [];
  for (let i = 0; i < Math.round(260 * Math.max(0.4, preset.treeDensity)); i++) {
    const seg = Math.floor(rng() * (RIVER_PATH.length - 1));
    const [ax, az] = RIVER_PATH[seg], [bx, bz] = RIVER_PATH[seg + 1];
    const t = rng();
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const nx = -(bz - az) / len, nz = (bx - ax) / len;
    const off = (rng() < 0.5 ? -1 : 1) * (RIVER_HALF_WIDTH + 0.4 + rng() * 2.2);
    const x = ax + (bx - ax) * t + nx * off, z = az + (bz - az) * t + nz * off;
    const y = terrainHeight(x, z);
    if (y > 0.4 || y < riverY - 0.9) continue;
    if (BRIDGES.some((b) => x > b.x0 - 1.5 && x < b.x1 + 1.5 && z > b.z0 - 1.5 && z < b.z1 + 1.5)) continue;
    reeds.push({ x, y: y - 0.05, z, s: 0.7 + rng() * 0.6 });
  }
  scene.add(createReeds(reeds));

  // ป่าบนภูเขารอบนอก (ไม่มี collider เพราะอยู่นอกพื้นที่เล่น)
  const far: TreeSpot[] = [];
  const n = Math.round(820 * preset.treeDensity);
  for (let i = 0; i < n; i++) {
    const x = -170 + rng() * 720, z = -130 + rng() * 250;
    const b = WORLD_BOUNDS;
    const outside = x < b.minX - 4 || x > b.maxX + 4 || z < b.minZ - 6 || z > b.maxZ + 4;
    if (!outside) continue;
    const y = terrainHeight(x, z);
    if (y < 8.2 && z < -60 && x > -125 && x < -25) continue; // ในอ่างเก็บน้ำ
    if (y > 24) continue;
    far.push({ x, y: y - 0.2, z, s: 1 + rng() * 0.8, type: rng() < 0.75 ? 0 : 1, rot: rng() * 6 });
  }
  scene.add(meshyForest(far, { far: true }));
}
