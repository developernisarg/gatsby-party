"""Round III Exhibit B, "The Father-to-Be's Many Faces": a 1920s photo-booth strip of the three
father-to-be-expressions photos (edited by tools/make_father_faces.py), captioned with the faces named in the exhibit's one-liner.
Usage: python tools/make_many_faces.py images"""
import sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

IMG = Path(sys.argv[1]).resolve()
# The edited photos from tools/make_father_faces.py.
# (photo, caption, crop box: head and hands, 4:3)
FACES = [('father-to-be-expressions2-edited.jpeg', 'Shock', (40, 250, 1164, 1093)),
         ('father-to-be-expressions3-edited.jpeg', 'Delight', (240, 360, 880, 840)),
         ('father-to-be-expressions1-edited.jpeg', 'Bewilderment', (120, 360, 800, 870))]

CSS = """
*{box-sizing:border-box;margin:0;padding:0}
body{width:420px;background:#0d0d10;font-family:'Josefin Sans',sans-serif}
.strip{margin:0;padding:20px 22px 24px;background:#0d0d10;position:relative}
.strip:before{content:"";position:absolute;inset:8px;border:1px solid #8a7224}
.strip:after{content:"";position:absolute;inset:12px;border:2px solid #d4af37}
.head{position:relative;text-align:center;color:#d4af37;font-family:Limelight,serif;padding:14px 0 16px}
.head .k{font-family:'Josefin Sans',sans-serif;color:#e9d18a;font-size:10.5px;letter-spacing:.42em;text-transform:uppercase}
.head .t{font-size:24px;letter-spacing:.04em;margin-top:6px;line-height:1.15}
.rule{display:flex;align-items:center;gap:10px;color:#d4af37;justify-content:center;margin-top:10px;font-size:11px}
.rule:before,.rule:after{content:"";height:1px;width:90px;background:linear-gradient(90deg,transparent,#d4af37)}
.rule:after{background:linear-gradient(90deg,#d4af37,transparent)}
.f{position:relative;margin:0 12px 16px}
.f img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;border:2px solid #d4af37;outline:1px solid #8a7224;outline-offset:4px}
.cap{margin:12px auto 0;width:max-content;padding:5px 18px 4px;border:1px solid #d4af37;color:#d4af37;font-family:Limelight,serif;font-size:17px;letter-spacing:.14em;text-transform:uppercase;background:#141418}
.no{position:absolute;top:10px;left:10px;background:rgba(13,13,16,.78);color:#e9d18a;font-size:11px;letter-spacing:.2em;padding:3px 7px;border:1px solid #8a7224}
"""

def page():
    frames = ''.join(
        f'<div class="f"><img src="{(IMG / f"_face{i}.jpg").as_uri()}"><span class="no">No. {i}</span><div class="cap">{c}</div></div>'
        for i, (f, c, _) in enumerate(FACES, 1))
    return f"""<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Limelight&family=Josefin+Sans:wght@400;600&display=swap" rel="stylesheet">
<style>{CSS}</style></head><body><div class="strip">
<div class="head"><div class="k">Photo Studio &middot; Three Sittings</div><div class="t">The Many Faces of<br>the Father-to-Be</div><div class="rule">&#9670;</div></div>
{frames}</div></body></html>"""

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome')
    pg = b.new_page(viewport={'width': 420, 'height': 900}, device_scale_factor=3)
    for i, (f, _, box) in enumerate(FACES, 1):
        Image.open(IMG / f).convert('RGB').crop(box).save(IMG / f'_face{i}.jpg', quality=95)
    tmp = IMG / '_many_faces.html'
    tmp.write_text(page(), encoding='utf-8')
    pg.goto(tmp.as_uri())
    pg.wait_for_load_state('networkidle')
    pg.evaluate('document.fonts.ready')
    pg.wait_for_timeout(500)
    pg.locator('.strip').screenshot(path=str(IMG / 'round3-exhibitb-faces.jpg'), type='jpeg', quality=88)
    tmp.unlink()
    for i in range(1, len(FACES) + 1):
        (IMG / f'_face{i}.jpg').unlink()
    b.close()
print('done')
