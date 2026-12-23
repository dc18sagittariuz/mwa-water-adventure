#!/usr/bin/env python3
"""สร้างแผนที่ฐานสำรองของแท็บข้อมูลจริง (public/assets/ui/map/wq_real_basemap.webp)

ต่อแผ่น OpenStreetMap ซูม 11 รอบพื้นที่ให้บริการเป็นภาพเดียว เก็บไว้ในเว็บเกมเอง แผนที่จึงไม่ว่าง
แม้เบราว์เซอร์โหลดแผ่นจาก tile.openstreetmap.org ไม่ได้ ค่าต้องตรงกับ REAL_BASEMAP ใน WaterQualityMap.ts

ใช้: pip install opencv-python-headless numpy && python3 scripts/water-quality/build-real-basemap.py
แผนที่ฐาน © OpenStreetMap contributors
"""
import pathlib
import time
import urllib.request

import cv2
import numpy as np

Z, X0, Y0, COLS, ROWS = 11, 1592, 941, 8, 7
OUT = pathlib.Path(__file__).resolve().parents[2] / 'public/assets/ui/map/wq_real_basemap.webp'


def tile(x, y):
    req = urllib.request.Request(f'https://tile.openstreetmap.org/{Z}/{x}/{y}.png', headers={'User-Agent': 'static-map-build/1.0'})
    data = urllib.request.urlopen(req).read()
    time.sleep(0.1)
    return cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)


img = np.vstack([np.hstack([tile(x, y) for x in range(X0, X0 + COLS)]) for y in range(Y0, Y0 + ROWS)])
cv2.imwrite(str(OUT), img, [cv2.IMWRITE_WEBP_QUALITY, 80])
print(img.shape, OUT.stat().st_size)
