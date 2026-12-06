"""Render the two 'Team Baby' T-shirt photos for Round I, Exhibit E.

Usage: python tools/make_tshirts.py <outdir>   -> tshirt-boy.png, tshirt-girl.png
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(sys.argv[1]).resolve()

SHIRTS = [
    # name, shirt colour, shade, ink, team word
    ('boy', '#f8f8f6', '#d6d6d1', '#111111', 'BOY'),
    ('girl', '#f8f8f6', '#d6d6d1', '#111111', 'GIRL'),
]

SHIRT = ('M300,112 Q400,190 500,112 L612,150 Q680,190 742,268 L652,352 L598,308 '
         'L600,724 Q400,748 200,724 L202,308 L148,352 L58,268 Q120,190 188,150 Z')
COLLAR = 'M300,112 Q400,190 500,112 L486,104 Q400,166 314,104 Z'


def svg(colour, shade, ink, word):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
<defs>
  <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/>
    <feColorMatrix values="0 0 0 0 .45  0 0 0 0 .38  0 0 0 0 .28  0 0 0 .13 0"/></filter>
  <filter id="knit"><feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="1" seed="9"/>
    <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .10 0"/>
    <feComposite in2="SourceGraphic" operator="in"/></filter>
  <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
    <feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#3a2a14" flood-opacity=".35"/></filter>
  <radialGradient id="bg" cx="50%" cy="45%" r="75%">
    <stop offset="0" stop-color="#f3e7cf"/><stop offset="1" stop-color="#cdb68c"/></radialGradient>
  <linearGradient id="light" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity=".28"/>
    <stop offset=".55" stop-color="#fff" stop-opacity="0"/>
    <stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient>
  <clipPath id="shirt"><path d="{SHIRT}"/></clipPath>
</defs>
<rect width="800" height="800" fill="url(#bg)"/>
<rect width="800" height="800" filter="url(#grain)"/>
<g filter="url(#shadow)"><path d="{SHIRT}" fill="{colour}"/></g>
<g clip-path="url(#shirt)">
  <rect width="800" height="800" fill="{colour}" filter="url(#knit)"/>
  <!-- folds and seams -->
  <path d="M202,308 Q260,420 236,560 M598,308 Q560,470 590,640" stroke="{shade}" stroke-width="16" fill="none" opacity=".45" stroke-linecap="round"/>
  <path d="M330,668 Q400,690 470,662 M250,200 Q300,250 290,300" stroke="{shade}" stroke-width="10" fill="none" opacity=".4" stroke-linecap="round"/>
  <path d="M188,150 L202,308 M612,150 L598,308" stroke="{shade}" stroke-width="2.5" stroke-dasharray="5 5" fill="none" opacity=".9"/>
  <path d="M148,352 L58,268 M652,352 L742,268" stroke="{shade}" stroke-width="10" fill="none" opacity=".6"/>
  <path d="M200,712 Q400,736 600,712" stroke="{shade}" stroke-width="2.5" stroke-dasharray="5 5" fill="none"/>
  <rect width="800" height="800" fill="url(#light)"/>
</g>
<path d="{COLLAR}" fill="{shade}"/>
<!-- print -->
<g fill="{ink}" text-anchor="middle" font-family="'Arial Black','Segoe UI Black',Impact,sans-serif">
  <path d="M310,282 L345,282 M455,282 L490,282" stroke="#c9a227" stroke-width="4"/>
  <polygon points="400,268 406,280 419,282 409,290 412,303 400,296 388,303 391,290 381,282 394,280" fill="#c9a227"/>
  <text x="400" y="352" font-size="46" letter-spacing="14">TEAM</text>
  <text x="400" y="420" font-size="56" letter-spacing="2">BABY {word}</text>
  <rect x="268" y="458" width="264" height="5" fill="#c9a227"/>
  <text x="400" y="548" font-family="Georgia,'Times New Roman',serif" font-style="italic" font-weight="700" font-size="76">#1 Fan</text>
  <rect x="268" y="576" width="264" height="5" fill="#c9a227"/>
</g>
</svg>'''


with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome')
    pg = b.new_page(viewport={'width': 800, 'height': 800}, device_scale_factor=1.5)
    for name, colour, shade, ink, word in SHIRTS:
        pg.set_content(f'<html><body style="margin:0">{svg(colour, shade, ink, word)}</body></html>')
        pg.wait_for_timeout(200)
        pg.screenshot(path=str(OUT / f'tshirt-{name}.png'))
    b.close()
print('done')
