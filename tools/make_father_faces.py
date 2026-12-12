"""Round III Exhibit B: push the father-to-be's expressions further by warping his face in the three
father-to-be-expressions photos (shock: brows up, eyes wider, jaw dropped; delight: bigger grin, cheeks up;
bewilderment: one brow shot up, the other knitted). Control points were placed by hand on each photo.
Writes images/father-to-be-expressions<n>-edited.jpeg. Usage: python tools/make_father_faces.py images"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from facewarp import mls_warp, build
from PIL import Image, ImageOps
IMG = os.path.abspath(sys.argv[1]) + os.sep; k = 1.7  # strength of every move
def load(n): return ImageOps.exif_transpose(Image.open(IMG + 'father-to-be-expressions%d.jpeg' % n)).convert('RGB')

# --- Shock (photo 2): brows up, eyes wider, jaw dropped into a bigger "O"
fixed2 = [(559, 572), (540, 582), (585, 586), (722, 520), (735, 600), (560, 345), (660, 352), (470, 470), (745, 470),
          (482, 560), (712, 585), (600, 790), (470, 690), (720, 700), (555, 405), (650, 415)]
spec2 = [([(505, 456), (530, 449), (560, 450), (585, 456)], 0, -13 * k),
         ([(606, 463), (632, 463), (660, 469), (690, 479)], 0, -13 * k),
         ([(517, 491), (531, 487), (546, 491)], 0, -4 * k), ([(620, 509), (634, 505), (649, 509)], 0, -4 * k),
         ([(517, 507), (531, 510), (546, 507)], 0, 1.5 * k), ([(620, 524), (634, 527), (649, 524)], 0, 1.5 * k),
         ([(536, 671), (561, 679), (589, 671)], 0, 11 * k), ([(538, 619), (561, 613), (588, 618)], 0, -3 * k),
         ([(524, 642), (599, 640)], 0, 2 * k),
         ([(606, 731), (560, 722), (650, 722)], 0, 9 * k), ([(500, 705), (705, 705)], 0, 4 * k)]
s, d = build([(fixed2, 0, 0)] + spec2)
mls_warp(load(2), s, d, (440, 320, 790, 800)).save(IMG + 'father-to-be-expressions2-edited.jpeg', quality=93)

# --- Delight (photo 3): bigger smile (corners up and out), cheeks up, happy eyes, brows lifted
fixed3 = [(550, 606), (532, 612), (572, 614), (690, 590), (705, 650), (545, 400), (640, 405), (470, 470), (700, 470),
          (575, 760), (470, 690), (685, 700), (450, 600)]
spec3 = [([(516, 644)], -8 * k, -11 * k), ([(600, 649)], 9 * k, -11 * k),
         ([(537, 641), (580, 643)], 0, -4 * k), ([(559, 659), (540, 656), (580, 657)], 0, 4 * k),
         ([(500, 590), (520, 582)], 0, -6 * k), ([(605, 588), (630, 592)], 0, -6 * k),
         ([(500, 546), (512, 548), (524, 546)], 0, -2.5 * k), ([(600, 549), (612, 551), (624, 549)], 0, -2.5 * k),
         ([(485, 497), (520, 492), (555, 495)], 0, -5 * k), ([(590, 498), (625, 496), (655, 501)], 0, -5 * k)]
s, d = build([(fixed3, 0, 0)] + spec3)
mls_warp(load(3), s, d, (430, 380, 740, 790)).save(IMG + 'father-to-be-expressions3-edited.jpeg', quality=93)

# --- Bewilderment (photo 1, head tilted ~30 deg): the open eye's brow shoots up, the other knits down
ux, uy = -0.5, -0.866  # "up" along the face
def up(p, a): return ([p], a * ux, a * uy)
fixed1 = [(426, 668), (445, 690), (395, 690), (530, 560), (560, 600), (320, 470), (430, 420), (300, 640), (500, 700),
          (470, 640), (350, 700)]
spec1 = [([(456, 549), (472, 542), (490, 538), (510, 540)], 16 * k * ux, 16 * k * uy),
         ([(466, 560), (481, 555), (496, 556)], 4 * k * ux, 4 * k * uy),
         ([(346, 618), (366, 612), (388, 612), (405, 616)], -4 * k * ux, -4 * k * uy),
         ([(420, 596), (430, 585)], 0, 0)]
s, d = build([(fixed1, 0, 0)] + spec1)
mls_warp(load(1), s, d, (280, 430, 590, 760)).save(IMG + 'father-to-be-expressions1-edited.jpeg', quality=93)

print('ok')
