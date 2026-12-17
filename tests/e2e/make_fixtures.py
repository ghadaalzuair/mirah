"""Generates deterministic test fixtures: a fake camera video (Y4M) and test images with known colours."""
import numpy as np, os, sys
sys.stdout.reconfigure(encoding="utf-8")
from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures')
os.makedirs(D, exist_ok=True)
# Camera scene: left half terracotta, right half blue (what the fake camera "sees")
CAM_L, CAM_R = (200, 60, 40), (40, 90, 160)
def rgb_to_yuv(rgb):  # BT.601 limited range, as Chrome's fake capture expects
    r, g, b = [rgb[..., i].astype(np.float64) for i in range(3)]
    y = 16 + 0.257 * r + 0.504 * g + 0.098 * b
    u = 128 - 0.148 * r - 0.291 * g + 0.439 * b
    v = 128 + 0.439 * r - 0.368 * g - 0.071 * b
    return [np.clip(np.round(c), 0, 255).astype(np.uint8) for c in (y, u, v)]
W, H = 640, 480
frame = np.zeros((H, W, 3), np.uint8); frame[:, :W // 2] = CAM_L; frame[:, W // 2:] = CAM_R
y, u, v = rgb_to_yuv(frame)
u = u.reshape(H // 2, 2, W // 2, 2).mean(axis=(1, 3)).round().astype(np.uint8); v = v.reshape(H // 2, 2, W // 2, 2).mean(axis=(1, 3)).round().astype(np.uint8)
with open(os.path.join(D, 'camera.y4m'), 'wb') as f:
    f.write(f'YUV4MPEG2 W{W} H{H} F30:1 Ip A1:1 C420jpeg\n'.encode())
    for _ in range(3): f.write(b'FRAME\n' + y.tobytes() + u.tobytes() + v.tobytes())
# Photo: four vertical bands with distinct colours and different areas (for palette extraction and picking)
BANDS = [((46, 111, 94), 0.40), ((232, 216, 184), 0.30), ((200, 85, 61), 0.20), ((31, 42, 68), 0.10)]
img = np.zeros((800, 1200, 3), np.uint8); x0 = 0
for rgb, share in BANDS:
    x1 = x0 + int(round(1200 * share)); img[:, x0:x1] = rgb; x0 = x1
Image.fromarray(img).save(os.path.join(D, 'bands.png'))
Image.fromarray(img).save(os.path.join(D, 'bands.jpg'), quality=95)
open(os.path.join(D, 'not-an-image.jpg'), 'wb').write(b'%PDF-1.7\n% this is a PDF renamed to .jpg\n' + b'0' * 200)
print('fixtures written to', D)
