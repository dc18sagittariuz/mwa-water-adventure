#!/usr/bin/env python3
"""สร้างภาพแผนที่เต็มบอร์ด (public/assets/textures/water_quality_map_board.webp)

ภาพหน้าจอ twqonline.mwa.co.th (water_quality_map.png) มีสัดส่วน 1.21:1 แต่ผิวบอร์ดเป็น 1.86:1
สคริปต์นี้คงภาพหน้าจอไว้ทั้งภาพ แล้วต่อแผนที่ฐานซ้าย/ขวาด้วยแผ่น OpenStreetMap ซูม 10 ที่ตรงพิกัดกัน
(จับคู่จุดเด่นด้วย SIFT + affine) ไม่ได้เพิ่ม แก้ หรือย้ายจุดตรวจและค่าใด ๆ

ใช้: pip install opencv-python-headless numpy && python3 scripts/water-quality/build-board-map.py
แผนที่ฐาน © OpenStreetMap contributors (ต้องแสดงเครดิตบนบอร์ด)
"""
import pathlib
import time
import urllib.request

import cv2
import numpy as np

TEX = pathlib.Path(__file__).resolve().parents[2] / 'public/assets/textures'
Z, X0, X1, Y0, Y1 = 10, 795, 800, 470, 474
ASPECT = 1.45 / 0.78  # BOARD_CONFIG.display (x1-x0)/(y1-y0)
OUT_W = 1536


def tile(x, y):
    req = urllib.request.Request(f'https://tile.openstreetmap.org/{Z}/{x}/{y}.png', headers={'User-Agent': 'static-map-build/1.0'})
    data = urllib.request.urlopen(req).read()
    time.sleep(0.1)
    return cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)


shot = cv2.imread(str(TEX / 'water_quality_map.png'))
base = np.vstack([np.hstack([tile(x, y) for x in range(X0, X1 + 1)]) for y in range(Y0, Y1 + 1)])

sift = cv2.SIFT_create(8000, contrastThreshold=0.01)
ka, da = sift.detectAndCompute(cv2.cvtColor(shot, cv2.COLOR_BGR2GRAY), None)
kb, db = sift.detectAndCompute(cv2.cvtColor(base, cv2.COLOR_BGR2GRAY), None)
good = [a for a, b in cv2.BFMatcher().knnMatch(da, db, k=2) if a.distance < 0.75 * b.distance]
src = np.float32([ka[m.queryIdx].pt for m in good])
dst = np.float32([kb[m.trainIdx].pt for m in good])
to_base, inliers = cv2.estimateAffine2D(src, dst, ransacReprojThreshold=1.5, maxIters=50000)
print(f'matched {int(inliers.sum())}/{len(good)}')
assert inliers.sum() > 150, 'จัดตำแหน่งภาพหน้าจอกับแผนที่ฐานไม่ได้'

# พิกัดภาพหน้าจอ → ภาพผลลัพธ์ (เต็มความสูง กึ่งกลางแนวนอน)
sh, sw = shot.shape[:2]
out_h = round(OUT_W / ASPECT)
k = out_h / sh
place = np.float64([[k, 0, (OUT_W - sw * k) / 2 + (k - 1) / 2], [0, k, (k - 1) / 2]])
full = lambda m: np.vstack([m, [0, 0, 1]])
base_to_out = (full(place) @ np.linalg.inv(full(to_base)))[:2]
out = cv2.warpAffine(base, base_to_out, (OUT_W, out_h), flags=cv2.INTER_CUBIC)
front = cv2.warpAffine(shot, place, (OUT_W, out_h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
# ไล่ขอบซ้าย/ขวาของภาพหน้าจอให้กลืนกับแผนที่ฐาน (ขอบ 14 px ไม่มีจุดตรวจ)
xs = (np.arange(OUT_W) - place[0, 2]) / k
alpha = np.clip(np.minimum(xs - 1, sw - 2 - xs) / 14, 0, 1)[None, :, None]
out = np.rint(front * alpha + out * (1 - alpha)).astype(np.uint8)
cv2.imwrite(str(TEX / 'water_quality_map_board.webp'), out, [cv2.IMWRITE_WEBP_QUALITY, 88])
