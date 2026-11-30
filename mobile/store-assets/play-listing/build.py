#!/usr/bin/env python3
"""Builds the Google Play phone screenshots (1080x1920) and feature graphic (1024x500) with headless Chrome.

Usage: build.py [language]   English (default) reads captures/ and writes here; others read captures/<lang>/ and write <lang>/.
"""
import pathlib, subprocess, sys, tempfile

from mascot import mascot

HERE = pathlib.Path(__file__).resolve().parent
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
LANG = sys.argv[1] if len(sys.argv) > 1 else "en"

# One benefit per card, each with its own colour and a mascot pose:
# output, capture, headline (*em* = accent), subline, pose, background, text colour, accent colour
SHOTS = [
    ("02-coach", "coach", "Chat with your<br><em>AI diet coach</em>", "It logs your meals and writes recipes", "chat", "#d6f5e4", "#073b2c", "#0a8a5c"),
    ("03-today", "today", "Your day,<br><em>at a glance</em>", "Calories, macros and fasting in one place", "salad", "#ffedb3", "#3f3000", "#0a7a52"),
    ("04-log", "addmeal", "Log meals<br><em>your way</em>", "Photo, barcode, search or a chat", "camera", "#ffe1ea", "#5c1230", "#d6336c"),
    ("05-calendar", "calendar", "See how every<br><em>day went</em>", "Each day colored by your calories", "chart", "#dbe7ff", "#172554", "#2f5bd7"),
    ("06-fasting", "fasting", "Fasting,<br><em>your way</em>", "A live timer with your body's stages", "clock", "#ffdcc0", "#4a1f06", "#d9560b"),
    ("07-challenges", "challenges", "Build habits<br><em>that last</em>", "Challenges where a missed day never resets", "trophy", "#12463a", "#ffffff", "#fde68a"),
    ("08-progress", "weight", "Follow your<br><em>progress</em>", "Your pace, your goal and every weigh-in", "star", "#e9defd", "#2e1065", "#7041d6"),
]

# Translations. Card headlines and sublines are keyed by output name; English ones live in SHOTS.
TEXT = {
    "en": {
        "hero": ("Your AI diet coach", "every day"),
        "chips": ("Calories &amp; macros", "AI coach &amp; recipes", "Fasting &amp; challenges"),
        "feature": ("Your AI diet coach", "for every day", "Calories · Meal photos · Fasting · Weight"),
    },
    "fr": {
        "hero": ("Ton coach<br>nutrition IA", "chaque jour"),
        "chips": ("Calories &amp; macros", "Coach IA &amp; recettes", "Jeûne &amp; défis"),
        "feature": ("Ton coach nutrition IA", "au quotidien", "Calories · Photos de repas · Jeûne · Poids"),
        "02-coach": ("Discute avec ton<br><em>coach IA</em>", "Il note tes repas et crée des recettes"),
        "03-today": ("Ta journée<br><em>en un coup d’œil</em>", "Calories, macros et jeûne au même endroit"),
        "04-log": ("Note tes repas<br><em>à ta façon</em>", "Photo, code-barres, recherche ou chat"),
        "05-calendar": ("Revois chaque<br><em>journée</em>", "Chaque jour coloré selon tes calories"),
        "06-fasting": ("Le jeûne<br><em>à ton rythme</em>", "Un minuteur en direct et les étapes du jeûne"),
        "07-challenges": ("Des habitudes<br><em>qui durent</em>", "Un jour manqué ne remet rien à zéro"),
        "08-progress": ("Suis ta<br><em>progression</em>", "Ton rythme, ton objectif et chaque pesée"),
    },
    "es": {
        "hero": ("Tu coach de<br>dieta con IA", "cada día"),
        "chips": ("Calorías y macros", "Coach IA y recetas", "Ayuno y retos"),
        "feature": ("Tu coach de dieta IA", "para cada día", "Calorías · Fotos de comida · Ayuno · Peso"),
        "02-coach": ("Habla con tu<br><em>coach de IA</em>", "Registra tus comidas y crea recetas"),
        "03-today": ("Tu día,<br><em>de un vistazo</em>", "Calorías, macros y ayuno en un solo lugar"),
        "04-log": ("Registra comidas<br><em>a tu manera</em>", "Foto, código de barras, búsqueda o chat"),
        "05-calendar": ("Mira cómo fue<br><em>cada día</em>", "Cada día coloreado según tus calorías"),
        "06-fasting": ("Ayuna<br><em>a tu ritmo</em>", "Un cronómetro en vivo con las fases del ayuno"),
        "07-challenges": ("Hábitos<br><em>que perduran</em>", "Un día perdido no reinicia nada"),
        "08-progress": ("Sigue tu<br><em>progreso</em>", "Tu ritmo, tu objetivo y cada pesaje"),
    },
}

BASE = """*{margin:0;padding:0;box-sizing:border-box}
body{width:1080px;height:1920px;overflow:hidden;position:relative;text-align:center;font-family:'SF Pro Rounded',ui-rounded,-apple-system,Helvetica,Arial,sans-serif}"""

PAGE = """<!doctype html><meta charset="utf-8"><style>{base}
body{{background:{bg};color:{ink}}}
.blob{{position:absolute;border-radius:50%;background:rgba(255,255,255,{glow})}}
h1{{position:relative;font-size:98px;line-height:1.05;letter-spacing:-2.5px;font-weight:800;padding-top:72px}}
h1 em{{font-style:normal;color:{accent}}}
p{{position:relative;font-size:42px;font-weight:600;margin-top:22px;opacity:.82}}
.mascot{{position:absolute;left:50%;top:350px;transform:translateX(-50%);z-index:2;filter:drop-shadow(0 14px 18px rgba(0,0,0,.18))}}
.phone{{position:absolute;left:50%;transform:translateX(-50%);top:706px;padding:17px;background:#0b1512;border-radius:76px;box-shadow:0 30px 80px rgba(0,0,0,.28)}}
.phone img{{display:block;width:790px;border-radius:60px}}
</style><div class="blob" style="width:760px;height:760px;left:160px;top:300px"></div><div class="blob" style="width:300px;height:300px;left:-130px;top:560px"></div><div class="blob" style="width:240px;height:240px;right:-90px;top:230px"></div>
<h1>{title}</h1><p>{sub}</p><div class="phone"><img src="{src}"></div><div class="mascot">{pip}</div>"""

HERO = """<!doctype html><meta charset="utf-8"><style>{base}
body{{background:linear-gradient(180deg,#a9dcff 0%,#d9f3ff 55%,#eafbef 100%);color:#08372a}}
.brand{{display:inline-flex;align-items:center;gap:20px;margin-top:80px;padding:18px 38px 18px 20px;background:#fff;border-radius:60px;box-shadow:0 12px 34px rgba(8,55,42,.14)}}
.brand img{{width:84px;height:84px;border-radius:22px}}
.brand b{{font-size:54px;letter-spacing:-1px}}
h1{{font-size:104px;line-height:1.04;letter-spacing:-3px;font-weight:800;margin-top:70px}}
h1 em{{font-style:normal;color:#0a8a5c;display:block}}
.hill{{position:absolute;border-radius:50%}}
.mascot{{position:absolute;left:50%;top:640px;transform:translateX(-50%);z-index:2;filter:drop-shadow(0 24px 26px rgba(0,0,0,.2))}}
.chips{{position:absolute;left:0;right:0;bottom:90px;z-index:3;display:flex;flex-direction:column;align-items:center;gap:28px}}
.chips span{{width:640px;padding:30px 0;border-radius:60px;background:#fff;font-size:48px;font-weight:700;box-shadow:0 14px 30px rgba(0,0,0,.16)}}
.cloud{{position:absolute;height:70px;border-radius:40px;background:rgba(255,255,255,.85)}}
</style><div class="cloud" style="width:230px;left:60px;top:640px"></div><div class="cloud" style="width:180px;right:50px;top:760px"></div>
<div class="hill" style="width:1500px;height:900px;left:-640px;top:1230px;background:#6fd08c"></div><div class="hill" style="width:1600px;height:900px;left:-120px;top:1300px;background:#22a86a"></div>
<div class="brand"><img src="{icon}"><b>AskMyDiet</b></div><h1>{headline}<em>{accent}</em></h1>
<div class="mascot">{pip}</div><div class="chips"><span>{chip1}</span><span>{chip2}</span><span>{chip3}</span></div>"""

FEATURE = """<!doctype html><meta charset="utf-8"><style>
*{{margin:0;padding:0;box-sizing:border-box}}
body{{width:1024px;height:500px;overflow:hidden;position:relative;background:linear-gradient(135deg,#10b981 0%,#0b7a5b 52%,#064e3b 100%);
 font-family:-apple-system,'SF Pro Display',Helvetica,Arial,sans-serif;color:#fff}}
.brand{{position:absolute;left:64px;top:92px;display:flex;align-items:center;gap:20px}}
.brand img{{width:104px;height:104px;border-radius:24px;box-shadow:0 12px 30px rgba(0,0,0,.28),0 0 0 2px rgba(255,255,255,.16)}}
.brand b{{font-size:62px;letter-spacing:-1.8px;font-weight:800}}
h1{{position:absolute;left:64px;top:236px;font-size:47px;line-height:1.12;letter-spacing:-1px;font-weight:800}}
h1 em{{font-style:normal;color:#fde9a6;display:block}}
p{{position:absolute;left:64px;top:382px;font-size:23px;font-weight:500;color:rgba(255,255,255,.9)}}
.phone{{position:absolute;padding:8px;background:#0b1512;border-radius:36px;box-shadow:0 24px 50px rgba(0,0,0,.4),0 0 0 2px rgba(255,255,255,.18)}}
.phone img{{display:block;width:230px;border-radius:29px}}
.back{{left:600px;top:96px;transform:rotate(-7deg)}}
.front{{left:772px;top:44px;transform:rotate(4deg)}}
</style><div class="brand"><img src="{icon}"><b>AskMyDiet</b></div>
<h1>{headline}<em>{accent}</em></h1><p>{sub}</p>
<div class="phone back"><img src="{coach}"></div><div class="phone front"><img src="{today}"></div>"""


def render(html, out, width, height):
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False) as page:
        page.write(html)
    subprocess.run([CHROME, "--headless", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--allow-file-access-from-files",
                    f"--window-size={width},{height}", f"--screenshot={out}", pathlib.Path(page.name).as_uri()], check=True, capture_output=True, timeout=90)
    subprocess.run(["magick", str(out), "-alpha", "off", f"PNG24:{out}"], check=True)  # Play rejects transparency
    pathlib.Path(page.name).unlink()
    print(out.name)


def uri(path):
    return (HERE / path).resolve().as_uri()


text = TEXT[LANG]
out_dir = HERE if LANG == "en" else HERE / LANG
captures = "captures" if LANG == "en" else f"captures/{LANG}"
out_dir.mkdir(exist_ok=True)

headline, hero_accent = text["hero"]
chip1, chip2, chip3 = text["chips"]
render(HERO.format(base=BASE, icon=uri("../../assets/icon.png"), pip=mascot("hello", 760), headline=headline, accent=hero_accent,
                   chip1=chip1, chip2=chip2, chip3=chip3), out_dir / "01-hero.png", 1080, 1920)
for name, capture, title, sub, pose, bg, ink, accent in SHOTS:
    title, sub = text.get(name, (title, sub))
    html = PAGE.format(base=BASE, title=title, sub=sub, bg=bg, ink=ink, accent=accent, glow=".07" if ink == "#ffffff" else ".42",
                       src=uri(f"{captures}/{capture}.png"), pip=mascot(pose, 430))
    render(html, out_dir / f"{name}.png", 1080, 1920)

headline, feature_accent, feature_sub = text["feature"]
render(FEATURE.format(icon=uri("../../assets/icon.png"), coach=uri(f"{captures}/coach.png"), today=uri(f"{captures}/today.png"),
                      headline=headline, accent=feature_accent, sub=feature_sub),
       out_dir / "feature-graphic-1024x500.png", 1024, 500)
