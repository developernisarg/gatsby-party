"""Render fake WhatsApp screenshots (someone in the family pestering one of the parents-to-be) for Round I Exhibit D,
a friend pestering the mom-to-be (seen on her phone) for Exhibit F, and the host pestering Nisarg (seen on the
host's phone, so the chat is headed "Nisarg") for Round II Exhibit E.
Usage: python tools/make_whatsapp_exhibit.py images [d|f|r2e]   (default d)"""
import html, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(sys.argv[1]).resolve()

# (side, text, time)  side: o = outgoing, i = incoming, d = date chip, x = deleted (outgoing), y = deleted (incoming)
SHOTS = [
    {
        'clock': '11:41', 'status': 'online',
        'msgs': [
            ('d', 'Today', ''),
            ('o', 'Quick question. Totally casual.', '11:32 PM'),
            ('o', 'Do you know?', '11:32 PM'),
            ('i', 'Know what', '11:34 PM'),
            ('o', "Don't “know what” me. The envelope.", '11:34 PM'),
            ('i', 'Nobody knows. The doctor sealed it.', '11:35 PM'),
            ('o', "Sealed is a strong word. It's an envelope, not a bank vault.", '11:35 PM'),
            ('o', 'Your mother says “family doesn’t keep secrets from family.”', '11:38 PM'),
            ('i', 'My mother kept her age from family for 30 years', '11:39 PM'),
            ('o', '\U0001F610', '11:40 PM'),
        ],
    },
    {
        'clock': '11:52', 'status': 'online',
        'msgs': [
            ('o', 'So you DO know.', '11:44 PM'),
            ('i', "I didn't say that.", '11:45 PM'),
            ('o', 'You used a full stop. Nobody uses a full stop unless they’re hiding something.', '11:45 PM'),
            ('i', "I DON'T KNOW!!", '11:46 PM'),
            ('o', 'Two exclamation marks. Classic overcompensation.', '11:46 PM'),
            ('o', 'Your aunt has bought a pink sweater AND a blue sweater “to be safe.” This is what your silence is doing to this family.', '11:48 PM'),
            ('i', "Then she's covered either way", '11:49 PM'),
            ('o', "I'm not asking for me. I'm asking for the group chat.", '11:50 PM'),
            ('o', 'There are 47 people in that group chat and they are all disappointed in you.', '11:50 PM'),
        ],
    },
    {
        'clock': '12:04', 'status': 'typing…',
        'msgs': [
            ('i', "There are 50 people coming to the party. They can all find out together. That's the point of the party.", '11:56 PM'),
            ('o', 'Fine. Blink twice if it’s a boy.', '11:57 PM'),
            ('i', "We're texting", '11:57 PM'),
            ('o', 'Then type twice.', '11:57 PM'),
            ('o', 'Hello?', '12:01 AM'),
            ('o', 'I can SEE you typing.', '12:02 AM'),
            ('o', 'Typing. Stopping. Typing again. I’m forwarding this to the group chat.', '12:03 AM'),
        ],
    },
]

# Exhibit F: the friend's texts as they appear on the mom-to-be's phone (friend = incoming).
SHOTS_F = [
    {
        'clock': '2:19', 'status': 'online',
        'msgs': [
            ('d', 'Yesterday', ''),
            ('i', 'Oi, how are ya feeling? How’s the bump?', '2:02 PM'),
            ('o', 'Tired but good! Thanks for asking 🥰', '2:10 PM'),
            ('i', 'Amazing. Unrelated, but is it a boy or a girl', '2:10 PM'),
            ('o', 'Nobody knows yet!', '2:13 PM'),
            ('i', 'Right right right. Totally.', '2:13 PM'),
            ('i', 'But hypothetically. If you HAD to guess. Under oath.', '2:14 PM'),
            ('o', 'Why do you care so much? 😂', '2:16 PM'),
            ('i', 'I don’t.', '2:16 PM'),
            ('i', 'I care a normal amount.', '2:16 PM'),
            ('i', 'For no reason.', '2:17 PM'),
            ('i', 'Also, are your Saturday mornings free? Not now. In like a year or two.', '2:18 PM'),
        ],
    },
    {
        'clock': '7:05', 'status': 'typing…',
        'msgs': [
            ('d', 'Today', ''),
            ('i', 'Ok. I’ll be honest with you.', '1:12 AM'),
            ('i', 'Actually no I won’t.', '1:12 AM'),
            ('i', 'Let’s just say a certain small person is expecting certain results, and I have made certain promises.', '1:13 AM'),
            ('y', 'This message was deleted', '1:14 AM'),
            ('i', 'That was a spreadsheet. Ignore the spreadsheet.', '1:14 AM'),
            ('o', 'WHAT spreadsheet?? WHAT small person??', '7:01 AM'),
            ('i', 'Nothing illegal.', '7:02 AM'),
            ('i', 'Probably.', '7:02 AM'),
            ('i', 'Unrelated, the park on Elm has a new sandpit. Asking for a friend.', '7:02 AM'),
            ('i', 'A short friend.', '7:03 AM'),
            ('i', 'If anyone asks, we never had this conversation.', '7:03 AM'),
            ('i', 'Delete this chat 🙂', '7:04 AM'),
        ],
    },
]

# Round II Exhibit E: the host's phone (host = outgoing), chatting with Nisarg.
SHOTS_R2E = [
    {
        'clock': '10:21', 'status': 'online', 'name': 'Nisarg', 'blur': False,
        'msgs': [
            ('d', 'Today', ''),
            ('o', 'Bro, come on. You have to tell me the gender.', '10:02 PM'),
            ('i', "You'll find out at the party. Just wait.", '10:04 PM'),
            ('o', "I was so sure it was a boy, but now I'm not so confident.", '10:05 PM'),
            ('i', 'Haha, what happened to all that confidence?', '10:07 PM'),
            ('o', "That's exactly why I NEED to know before it's too late.", '10:08 PM'),
            ('i', 'Why does it matter so much?', '10:12 PM'),
            ('o', "It's important that I'm right. I can't get this wrong!", '10:13 PM'),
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
.av.clear{filter:none;background:#dfe5e7;display:flex;align-items:flex-end;justify-content:center;overflow:hidden}
.who{flex:1}
.nm{font-weight:600;font-size:16.5px;filter:blur(6px);user-select:none}
.nm.clear{filter:none;user-select:auto}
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
.y{align-self:flex-start;background:#fff;color:#667781;font-style:italic}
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
PERSON = '<svg width="36" height="36" viewBox="0 0 36 36"><circle cx="18" cy="14" r="7" fill="#fff"/><path d="M4 36c1-8 7-12 14-12s13 4 14 12z" fill="#fff"/></svg>'
SIG = '<svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>'


def bubble(side, text, time):
    t = html.escape(text)
    if side == 'd':
        return f'<div class="chip">{t}</div>'
    tick = TICKS if side == 'o' else ''
    if side in 'xy':
        t = '\U0001F6AB ' + t
    emoji = ' emoji' if side == 'o' and len(text) <= 2 else ''
    meta = f'<span class="t">{time}{tick}</span>'
    return f'<div class="b {side}{emoji}">{t}{meta}</div>'


def page(shot):
    st_cls = 'st typ' if 'typing' in shot['status'] else 'st'
    blur = shot.get('blur', True)
    name = html.escape(shot.get('name', 'Name Withheld For Privacy'))
    av = '<div class="av"></div>' if blur else f'<div class="av clear">{PERSON}</div>'
    nm_cls = 'nm' if blur else 'nm clear'
    return f"""<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>
<div class="status"><span>{shot['clock']}</span><span class="r">{SIG}<span class="bat"><i></i></span></span></div>
<div class="head"><span class="back">&#8249;</span>{av}
<div class="who"><div class="{nm_cls}">{name}</div><div class="{st_cls}">{shot['status']}</div></div>
<div class="ic">{VIDEO}{PHONE}</div></div>
<div class="chat">{''.join(bubble(*m) for m in shot['msgs'])}</div>
<div class="bar"><span class="plus">+</span><div class="field"></div>{CAM}{MIC}</div>
<div class="home"></div>
</body></html>"""


WHICH = sys.argv[2].lower() if len(sys.argv) > 2 else 'd'
SHOTS = {'f': SHOTS_F, 'r2e': SHOTS_R2E}.get(WHICH, SHOTS)

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome')
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=3)
    for n, shot in enumerate(SHOTS, 1):
        pg.set_content(page(shot))
        pg.wait_for_timeout(300)
        pg.screenshot(path=str(OUT / f'exhibit-{WHICH}-whatsapp-{n}.png'))
    b.close()
print('done')
