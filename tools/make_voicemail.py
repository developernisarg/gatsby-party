"""Round II Exhibit D: a garbled voicemail (Indian male voice) that quietly ties back to Round I Exhibit D.

Same night as the Exhibit D texts (left at 12:09 AM, six minutes after "I'm forwarding this to the
group chat"), same blurred contact; "everyone keeps messaging me" and "don't text" are the only nods.
The voice is Microsoft's en-IN-PrabhatNeural through edge-tts (online); the phone-line damage,
dropouts and static are added with ffmpeg; the voicemail screen is drawn in Chrome.

Usage: python tools/make_voicemail.py <outdir>   -> round2-exhibitd.mp4 (+ the .m4a audio)
Needs: pip install edge-tts, ffmpeg on PATH, playwright with Chrome.
"""
import asyncio, subprocess, sys
from pathlib import Path

import edge_tts
from playwright.sync_api import sync_playwright

OUT = Path(sys.argv[1]).resolve()
WORK = OUT / '_voicemail_work'
WORK.mkdir(parents=True, exist_ok=True)
VOICE = 'en-IN-PrabhatNeural'

# (text, damage)  damage: 'line' = bad phone line, 'chop' = breaking up badly, 'static' = seconds of static
SCRIPT = [
    ("Hey, it's me. Signal's bad, so quickly.", 'line'),
    ("Everyone keeps messaging me. I'm saying nothing, okay? Nothing.", 'line'),
    ("But listen, about the envelope. I saw who took it, it was", 'line'),
    ("the one from the other side of the family, with the", 'chop'),
    (0.7, 'static'),
    ("Okay, call me back. Don't text. Bye.", 'line'),
]

# Trim the voice's leading silence and cap its pauses at about a third of a second.
TIGHT = 'silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=-1:stop_duration=0.35:stop_silence=0.3:stop_threshold=-45dB,apad=pad_dur=0.15'
LINE = 'highpass=f=320,lowpass=f=3200,acompressor=threshold=0.2:ratio=4,acrusher=bits=10:mix=0.35'
# Breaking up: the line drops in and out every ~0.3 s and crushes hard.
CHOP = (LINE + ",acrusher=bits=6:mix=0.6,"
        "volume='if(lt(mod(t,0.31),0.13),0.03,1)':eval=frame")


def ff(*args):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *args], check=True)


async def speak(text, path):
    await edge_tts.Communicate(text, VOICE, rate='+14%').save(str(path))


def build_audio():
    parts = []
    # The voicemail beep, then a little line hiss.
    beep = WORK / 'beep.wav'
    ff('-f', 'lavfi', '-i', 'sine=frequency=1000:duration=0.45', '-af', 'volume=0.35', '-ar', '24000', '-ac', '1', str(beep))
    parts.append(beep)
    for i, (item, kind) in enumerate(SCRIPT):
        seg = WORK / f'seg{i}.wav'
        if kind == 'static':
            ff('-f', 'lavfi', '-i', f'anoisesrc=color=white:amplitude=0.25:duration={item}',
               '-af', 'highpass=f=500,lowpass=f=3000,tremolo=f=11:d=0.8', '-ar', '24000', '-ac', '1', str(seg))
        else:
            raw = WORK / f'seg{i}.mp3'
            asyncio.run(speak(item, raw))
            ff('-i', str(raw), '-af', TIGHT + ',' + (CHOP if kind == 'chop' else LINE), '-ar', '24000', '-ac', '1', str(seg))
        parts.append(seg)
    lst = WORK / 'list.txt'
    lst.write_text(''.join(f"file '{p.as_posix()}'\n" for p in parts), encoding='utf-8')
    voice = WORK / 'voice.wav'
    ff('-f', 'concat', '-safe', '0', '-i', str(lst), '-c', 'copy', str(voice))
    # A constant low hiss under everything, like a cheap phone line.
    final = OUT / 'round2-exhibitd.m4a'
    ff('-i', str(voice), '-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.035',
       '-filter_complex', '[1]highpass=f=300,lowpass=f=3400[n];[0][n]amix=inputs=2:duration=first:normalize=0,volume=1.6,alimiter=limit=0.95',
       '-c:a', 'aac', '-b:a', '96k', '-ar', '44100', str(final))
    dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(final)],
                               capture_output=True, text=True, check=True).stdout)
    return final, dur


SCREEN = """<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}
body{width:390px;height:844px;background:#f2f2f7;font-family:-apple-system,"SF Pro Text","Segoe UI",Helvetica,Arial,sans-serif;color:#111;position:relative;overflow:hidden}
.status{height:47px;display:flex;align-items:flex-end;justify-content:space-between;padding:0 28px 8px 34px;font-weight:600;font-size:16px}
.nav{padding:6px 16px 0;color:#007aff;font-size:17px}
h1{font-size:34px;font-weight:700;padding:6px 16px 14px}
.card{background:#fff;margin:0 16px;border-radius:12px;padding:18px 16px}
.row{display:flex;align-items:center;gap:12px}
.dot{width:10px;height:10px;border-radius:50%;background:#007aff;flex:none}
.av{width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,#c79a7a,#6d8fb3);filter:blur(4px);flex:none}
.nm{font-weight:600;font-size:17px;filter:blur(6px)}
.sub{color:#8e8e93;font-size:14px;margin-top:2px}
.when{margin-left:auto;color:#8e8e93;font-size:14px;text-align:right;white-space:nowrap}
.bar{height:4px;background:#d1d1d6;border-radius:2px;margin:22px 0 6px;position:relative}
.bar i{position:absolute;left:0;top:0;bottom:0;width:0;background:#8e8e93;border-radius:2px}
.times{display:flex;justify-content:space-between;color:#8e8e93;font-size:12px}
.wave{display:flex;align-items:center;gap:3px;height:60px;margin-top:18px}
.wave b{flex:1;background:#007aff;border-radius:2px;opacity:.85}
.ctrl{display:flex;justify-content:space-between;align-items:center;margin-top:18px;color:#007aff;font-size:15px}
.play{width:44px;height:44px;border-radius:50%;background:#007aff;display:flex;align-items:center;justify-content:center}
.tx{margin:18px 16px 0;color:#8e8e93;font-size:13px;line-height:1.4}
.tx b{color:#3a3a3c;font-weight:600}
.older{background:#fff;margin:22px 16px 0;border-radius:12px}
.older .row{padding:14px 16px;border-bottom:.5px solid #e5e5ea}
.older .row:last-child{border:0}
.home{position:absolute;bottom:8px;left:50%;transform:translateX(-50%);width:134px;height:5px;border-radius:3px;background:#111}
</style></head><body>
<div class="status"><span>12:11</span><span>&#9679;&#9679;&#9679;&#9679; &#9646;</span></div>
<div class="nav">&#8249; Back</div>
<h1>Voicemail</h1>
<div class="card">
  <div class="row"><span class="dot"></span><div class="av"></div>
    <div><div class="nm">Name Withheld For Privacy</div><div class="sub">mobile</div></div>
    <div class="when">Today<br>12:09 AM</div></div>
  <div class="wave">WAVE</div>
  <div class="bar"><i></i></div>
  <div class="times"><span>0:00</span><span>-DUR</span></div>
  <div class="ctrl"><span>Speaker</span><span class="play"><svg width="16" height="18" viewBox="0 0 16 18"><path d="M2 1l13 8-13 8z" fill="#fff"/></svg></span><span>Call Back</span></div>
</div>
<p class="tx"><b>Transcription (low confidence):</b> "Hey, it's me. Signal's bad, so quickly. Everyone keeps messaging me... about the envelope. I saw who took it, it was [inaudible] ...call me back. Don't text. Bye."</p>
<div class="older">
  <div class="row"><div class="av" style="width:32px;height:32px"></div><div><div class="nm" style="font-size:15px">Name Withheld</div><div class="sub">Yesterday</div></div><div class="when">0:41</div></div>
  <div class="row"><div class="av" style="width:32px;height:32px"></div><div><div class="nm" style="font-size:15px">Name Withheld</div><div class="sub">Yesterday</div></div><div class="when">1:12</div></div>
</div>
<div class="home"></div>
</body></html>"""


def build_screen(dur):
    import random
    random.seed(7)
    wave = ''.join(f'<b style="height:{random.randint(12, 100)}%"></b>' for _ in range(48))
    m, s = divmod(round(dur), 60)
    html = SCREEN.replace('WAVE', wave).replace('DUR', f'{m}:{s:02d}')
    png = WORK / 'screen.png'
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome')
        pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg.set_content(html)
        pg.wait_for_timeout(300)
        pg.screenshot(path=str(png))
        b.close()
    return png


def main():
    audio, dur = build_audio()
    png = build_screen(dur)
    # A still voicemail screen with the audio: H.264 Baseline + AAC plays on every phone, inline.
    ff('-loop', '1', '-framerate', '2', '-i', str(png), '-i', str(audio),
       '-vf', 'scale=720:-2,format=yuv420p', '-c:v', 'libx264', '-profile:v', 'baseline', '-tune', 'stillimage',
       '-r', '2', '-c:a', 'copy', '-shortest', '-movflags', '+faststart', str(OUT / 'round2-exhibitd.mp4'))
    print(f'done: {dur:.1f} s')


main()
