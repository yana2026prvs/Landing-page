"""Prepare the texture for js/dragon.js. Run from the repository root.

Top half: the dragon with empty eyes, continued a little behind the newspaper.
Bottom half: the newspaper with the fingers holding it, plus the eye shape (y < 290).

    pip install opencv-python-headless numpy pillow
"""
import cv2, numpy as np
from PIL import Image

N = 1024
src = np.array(Image.open('assets/img/dragon.webp').convert('RGBA')).astype(np.float32)

def shape(*polys):
    m = np.zeros((N * 4, N * 4), np.uint8)
    for p in polys:
        cv2.fillPoly(m, [np.round((np.array(p, np.float32) + .5) * 4).astype(np.int32)], 255)
    return cv2.resize(m, (N, N), interpolation=cv2.INTER_AREA).astype(np.float32) / 255

PAPER = [(170, 400), (430, 400), (430, 444), (447, 428), (470, 407), (500, 385), (523, 372), (550, 355), (600, 328), (640, 313),
         (670, 302), (680, 302), (678, 340), (675, 380), (671, 420), (666, 459), (673, 466), (681, 485), (680, 512),
         (670, 536), (654, 543), (653, 560), (657, 590), (663, 620), (669, 649), (630, 663), (592, 679),
         (540, 704), (510, 721), (483, 736), (463, 711), (446, 691), (437, 682), (427, 684), (411, 696), (409, 708),
         (300, 700), (170, 560)]
EYES = [[(518, 195), (530, 197.4), (541, 200), (537, 203), (531, 205), (525, 204.5), (521, 201.5)],
        [(544.5, 202), (560, 205), (584, 210.7), (577, 214), (567, 215.6), (558, 213.8), (551, 210), (546.5, 206)]]
paper, eyes = shape(PAPER), shape(*EYES)

# dragon without the newspaper: carry the nearest pixels a few pixels under its edge
hole = cv2.dilate((paper > .02).astype(np.uint8), np.ones((5, 5)))
dist, lab = cv2.distanceTransformWithLabels(hole, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
ys, xs = np.where(hole == 0)
idx = np.zeros(lab.max() + 1, int); idx[lab[ys, xs]] = np.arange(len(ys))
near = src[ys[idx[lab]], xs[idx[lab]]]
body = np.where(hole[..., None] > 0, near, src)
body[..., 3] *= np.clip((22 - dist) / 4, 0, 1)

# the right whisker ends behind the page: finish it with a tip like the left one
body[367:410, 500:548, 3] = np.where(hole[367:410, 500:548] > 0, 0, body[367:410, 500:548, 3])
for poly, col in (([(522.8, 364), (530.2, 364), (528.2, 374), (523.4, 388), (516.5, 400), (519.4, 386), (521.6, 374)], (240, 150, 40)),
                  ([(524.6, 364), (528.6, 364), (526.6, 374), (522.2, 386), (518.6, 394), (521, 385), (523.2, 374)], (250, 198, 84))):
    a = (shape(poly) * (hole > 0))[..., None]
    body = np.where(a > 0, np.concatenate([np.where(body[..., 3:] > 0, body[..., :3] * (1 - a) + np.array(col) * a, np.array(col, float)), np.maximum(body[..., 3:], a * 255)], -1), body)
body[..., :3] = body[..., :3] * (1 - eyes[..., None]) + np.array([253, 250, 247]) * eyes[..., None]
# the whites are see-through in the drawing
body[..., 3] = np.maximum(body[..., 3], cv2.dilate(eyes, np.ones((3, 3))) * 255)

top = src.copy(); top[..., 3] *= paper
spot = top[355:392, 508:545]                     # a trace of that whisker on the page edge
spot[(spot[..., 0] - spot[..., 2] > 45), 3] = 0
lid = eyes > 0
top[lid] = np.dstack([np.full((N, N, 3), 255.), eyes * 255])[lid]
out = np.clip(np.vstack([body, top]), 0, 255).astype(np.uint8)
Image.fromarray(out, 'RGBA').save('assets/img/dragon-layers.webp', quality=88, alpha_quality=95, method=6)
