"""Render fake WhatsApp screenshots (a family member texting one of the expecting parents) for Exhibit D.
Usage: python tools/make_whatsapp_exhibit.py images"""
import html, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(sys.argv[1]).resolve()

# (side, text, time)  side: o = outgoing (host), i = incoming (husband), d = date chip, x = deleted
SHOTS = [
    {
        'clock': '11:41', 'status': 'online',
        'msgs': [
            ('d', 'Today', ''),
            ('o', 'Hiii! Just checking in. How are you feeling? \U0001F60A', '11:30 PM'),
            ('i', 'Good! Tired. Thanks for asking ❤️', '11:31 PM'),
            ('o', 'Lovely. Unrelated question.', '11:31 PM'),
            ('o', 'Boy or girl?', '11:31 PM'),
            ('i', "We don't know yet! The envelope is sealed.", '11:34 PM'),
            ('o', "Sealed is a strong word. It's an envelope, not a bank vault.", '11:35 PM'),
            ('o', 'Just hold it up to a lamp.', '11:35 PM'),
            ('i', 'We are not holding it up to a lamp', '11:39 PM'),
            ('o', '\U0001F610', '11:40 PM'),
        ],
    },
    {
        'clock': '11:52', 'status': 'online',
        'msgs': [
            ('o', "In this family we don't keep secrets from each other.", '11:43 PM'),
            ('i', "You kept Uncle's surprise 60th from him for six months", '11:44 PM'),
            ('o', 'That was a NICE secret.', '11:44 PM'),
            ('o', 'Grandma is asking. She says she’ll “be happy either way” in the voice that means she won’t be.', '11:46 PM'),
            ('i', "She'll find out at the party like everyone else", '11:47 PM'),
            ('o', 'Your aunt has already bought a pink sweater AND a blue sweater “to be safe.” This is what your silence is doing to this family.', '11:48 PM'),
            ('i', "Then she's covered either way", '11:49 PM'),
            ('o', "I'm not asking for me. I'm asking for the family group chat.", '11:50 PM'),
            ('o', 'There are 47 people in that group chat and they are all disappointed in you.', '11:50 PM'),
        ],
    },
    {
        'clock': '12:04', 'status': 'online',
        'msgs': [
            ('i', "There are 50 people coming to the party. They can all find out together. That's the point of the party.", '11:56 PM'),
            ('o', 'Fine. Just reply \U0001F499 or \U0001F497. Nobody has to know.', '11:57 PM'),
            ('i', 'Everybody has to know. At the party.', '11:58 PM'),
            ('o', 'Hello?', '12:01 AM'),
            ('o', "I can see you're online.", '12:02 AM'),
            ('o', 'Fine. I’m telling Grandma you said blue.', '12:03 AM'),
        ],
    },
]

TICKS = '<svg class="tk" viewBox="0 0 18 11"><path d="M1 6l3 3 6-7M7 8l1.5 1.5 7-8" fill="none" stroke="#53bdeb" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'

CSS = """
*{box-sizing:border-box;margin:0;padding:0}
body{width:390px;height:844px;font-family:-apple-system,"SF Pro Text","Segoe UI",Helvetica,Arial,sans-serif;background:#efeae2;overflow:hidden;position:relative;color:#111b21}
.status{height:47px;background:#f6f6f6;display:flex;align-items:flex-end;justify-content:space-between;padding:0 28px 8px 34px;font-weight:600;font-size:16px}
.status .r{display:flex;gap:6px;align-items:center}
.bat{width:25px;height:12px;border:1.5px solid #111;border-radius:3.5px;position:relative;padding:1.5px}
.bat i{display:block;height:100%;width:55%;background:#111;border-radius:1.5px}
.bat:after{content:"";position:absolute;right:-4px;top:3px;width:2px;height:4px;background:#111;border-radius:0 1px 1px 0}
.head{height:56px;background:#f6f6f6;border-bottom:.5px solid #d1d1d1;display:flex;align-items:center;padding:0 14px 0 6px;gap:8px}
.back{color:#007aff;font-size:30px;line-height:1;width:22px;text-align:center;font-weight:300}
.av{width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,#c79a7a,#6d8fb3);filter:blur(4px)}
.who{flex:1}
.nm{font-weight:600;font-size:16.5px;filter:blur(6px);user-select:none}
.st{font-size:12.5px;color:#667781;margin-top:1px}
.st.typ{color:#25a35a}
.ic{display:flex;gap:22px;color:#007aff}
.chat{position:absolute;top:103px;bottom:83px;left:0;right:0;padding:10px 12px;display:flex;flex-direction:column;gap:5px;justify-content:flex-end;
 background-color:#efeae2;background-image:radial-gradient(rgba(0,0,0,.035) 1.2px,transparent 1.3px);background-size:18px 18px}
.chip{align-self:center;background:#fff;color:#54656f;font-size:12.5px;padding:5px 12px;border-radius:8px;margin:4px 0 8px;box-shadow:0 1px .5px rgba(0,0,0,.13)}
.b{max-width:78%;padding:6px 8px 7px 9px;border-radius:8px;font-size:16px;line-height:1.3;box-shadow:0 1px .5px rgba(0,0,0,.13);position:relative}
.b .t{float:right;font-size:11px;color:#667781;margin:8px 0 -4px 10px;display:flex;align-items:center;gap:3px;white-space:nowrap}
.o{align-self:flex-end;background:#d9fdd3}
.i{align-self:flex-start;background:#fff}
.x{align-self:flex-end;background:#d9fdd3;color:#667781;font-style:italic}
.emoji{font-size:34px;line-height:1.1;background:none;box-shadow:none;padding:0}
.tk{width:17px;height:11px}
.bar{position:absolute;bottom:0;left:0;right:0;height:83px;background:#f6f6f6;border-top:.5px solid #d1d1d1;display:flex;align-items:flex-start;gap:12px;padding:8px 14px 0}
.plus{color:#007aff;font-size:30px;line-height:30px;font-weight:300}
.field{flex:1;height:34px;border:1px solid #d6d6d6;border-radius:18px;background:#fff}
.home{position:absolute;bottom:8px;left:50%;transform:translateX(-50%);width:134px;height:5px;border-radius:3px;background:#111}
"""

PHONE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#007aff" stroke-width="1.8"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2"/></svg>'
VIDEO = '<svg width="26" height="22" viewBox="0 0 26 20" fill="none" stroke="#007aff" stroke-width="1.8"><rect x="1.5" y="3.5" width="15" height="13" rx="3"/><path d="M17 9l7-4v10l-7-4"/></svg>'
CAM = '<svg width="24" height="22" viewBox="0 0 24 22" fill="none" stroke="#007aff" stroke-width="1.8"><path d="M3 6h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="12" r="4"/></svg>'
MIC = '<svg width="18" height="24" viewBox="0 0 18 24" fill="none" stroke="#007aff" stroke-width="1.8"><rect x="5" y="1.5" width="8" height="14" rx="4"/><path d="M1.5 11a7.5 7.5 0 0015 0M9 19v4"/></svg>'
SIG = '<svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>'


def bubble(side, text, time):
    t = html.escape(text)
    if side == 'd':
        return f'<div class="chip">{t}</div>'
    tick = TICKS if side == 'o' else ''
    if side == 'x':
        t = '\U0001F6AB ' + t
    emoji = ' emoji' if side == 'o' and len(text) <= 2 else ''
    meta = f'<span class="t">{time}{tick}</span>'
    return f'<div class="b {side if side != "x" else "x"}{emoji}">{t}{meta}</div>'


def page(shot):
    st_cls = 'st typ' if 'typing' in shot['status'] else 'st'
    return f"""<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>
<div class="status"><span>{shot['clock']}</span><span class="r">{SIG}<span class="bat"><i></i></span></span></div>
<div class="head"><span class="back">&#8249;</span><div class="av"></div>
<div class="who"><div class="nm">Parent-to-be &#128118;</div><div class="{st_cls}">{shot['status']}</div></div>
<div class="ic">{VIDEO}{PHONE}</div></div>
<div class="chat">{''.join(bubble(*m) for m in shot['msgs'])}</div>
<div class="bar"><span class="plus">+</span><div class="field"></div>{CAM}{MIC}</div>
<div class="home"></div>
</body></html>"""


with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome')
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=3)
    for n, shot in enumerate(SHOTS, 1):
        pg.set_content(page(shot))
        pg.wait_for_timeout(300)
        pg.screenshot(path=str(OUT / f'exhibit-d-whatsapp-{n}.png'))
    # The exhibit tile holds one image: stack the three screenshots in one tall image.
    imgs = ''.join(f'<img src="exhibit-d-whatsapp-{n}.png">' for n in range(1, len(SHOTS) + 1))
    stack = OUT / '_stack.html'
    stack.write_text(f'<!doctype html><style>body{{margin:0;background:#111;width:390px;padding:0}}img{{display:block;width:390px;margin:0 0 14px}}img:last-child{{margin:0}}</style>{imgs}', encoding='utf-8')
    pg.goto(stack.as_uri())
    pg.wait_for_timeout(300)
    pg.screenshot(path=str(OUT / 'exhibit-d-whatsapp.png'), full_page=True)
    stack.unlink()
    b.close()
print('done')
