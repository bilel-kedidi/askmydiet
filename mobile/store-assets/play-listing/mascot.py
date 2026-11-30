"""Pip, the AskMyDiet apple mascot, drawn as inline SVG. One body, a different prop per pose."""

INK = "#173b2a"

BODY = "M200 128 C240 96 338 100 346 208 C354 312 288 398 238 392 C218 390 212 380 200 380 C188 380 182 390 162 392 C112 398 46 312 54 208 C62 100 160 96 200 128 Z"


def _limb(path):
    """An arm or leg: white sticker edge under a dark stroke."""
    return (f'<path d="{path}" fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round"/>'
            f'<path d="{path}" fill="none" stroke="{INK}" stroke-width="16" stroke-linecap="round"/>')


def _hand(x, y):
    return f'<circle cx="{x}" cy="{y}" r="21" fill="#fff" stroke="{INK}" stroke-width="6"/>'


def _eyes(happy):
    if happy:  # closed, smiling eyes
        return "".join(f'<path d="M{x - 22} 232 Q{x} 204 {x + 22} 232" fill="none" stroke="{INK}" stroke-width="11" stroke-linecap="round"/>' for x in (155, 245))
    return "".join(f'<ellipse cx="{x}" cy="224" rx="19" ry="25" fill="{INK}"/><circle cx="{x + 7}" cy="214" r="8" fill="#fff"/><circle cx="{x - 6}" cy="235" r="3.5" fill="#fff"/>' for x in (155, 245))


PROPS = {
    "chat": '<g transform="translate(330 28)"><path d="M10 0h112q22 0 22 22v52q0 22-22 22H58l-34 30 6-30H10q-22 0-22-22V22Q-12 0 10 0z" fill="#fff" stroke="#173b2a" stroke-width="6"/><circle cx="32" cy="48" r="10" fill="#10b981"/><circle cx="66" cy="48" r="10" fill="#10b981"/><circle cx="100" cy="48" r="10" fill="#10b981"/></g>',
    "camera": '<g transform="translate(318 148) rotate(8)"><rect x="22" y="-18" width="46" height="26" rx="8" fill="#334155"/><rect width="132" height="92" rx="18" fill="#475569" stroke="#fff" stroke-width="7"/><circle cx="68" cy="47" r="31" fill="#e2e8f0"/><circle cx="68" cy="47" r="20" fill="#0f766e"/><circle cx="76" cy="39" r="7" fill="#fff"/><circle cx="112" cy="20" r="7" fill="#fde047"/></g>',
    "star": '<path transform="translate(388 166)" d="M0-70 19-24 68-20 31 13 42 62 0 35-42 62-31 13-68-20-19-24Z" fill="#fbbf24" stroke="#fff" stroke-width="9" stroke-linejoin="round"/>',
    "salad": '<g transform="translate(322 170)"><circle cx="36" cy="6" r="30" fill="#65a30d"/><circle cx="82" cy="-4" r="34" fill="#84cc16"/><circle cx="116" cy="14" r="24" fill="#4d7c0f"/><circle cx="66" cy="12" r="17" fill="#ef4444"/><circle cx="104" cy="8" r="13" fill="#f97316"/><path d="M0 20h142q-8 70-71 70T0 20z" fill="#fff" stroke="#173b2a" stroke-width="6"/></g>',
    "pan": '<g transform="translate(322 150)"><rect x="-6" y="38" width="62" height="18" rx="9" fill="#78350f"/><circle cx="104" cy="47" r="58" fill="#334155" stroke="#fff" stroke-width="7"/><circle cx="104" cy="47" r="40" fill="#1e293b"/><path d="M88 30q40-12 40 22t-34 24q-32-14-6-46z" fill="#f59e0b"/><circle cx="92" cy="60" r="11" fill="#84cc16"/><circle cx="116" cy="36" r="9" fill="#ef4444"/></g>',
    "clock": '<g transform="translate(390 170)"><rect x="-12" y="-82" width="24" height="22" rx="6" fill="#173b2a"/><circle r="66" fill="#fff" stroke="#ea580c" stroke-width="13"/><path d="M0-38V0l28 18" fill="none" stroke="#173b2a" stroke-width="11" stroke-linecap="round"/></g>',
    "chart": '<g transform="translate(322 92) rotate(5)"><rect width="140" height="112" rx="18" fill="#fff" stroke="#173b2a" stroke-width="6"/><path d="M22 32 52 56 76 48 116 84" fill="none" stroke="#10b981" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M90 88h28V60" fill="none" stroke="#10b981" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></g>',
}
PROPS["trophy"] = ('<g transform="translate(334 96)"><path d="M18 8h104v34q0 50-52 58-52-8-52-58z" fill="#fbbf24" stroke="#fff" stroke-width="7"/>'
                   '<path d="M18 22H-6q0 34 30 38M122 22h24q0 34-30 38" fill="none" stroke="#f59e0b" stroke-width="10" stroke-linecap="round"/>'
                   '<rect x="56" y="98" width="28" height="24" fill="#f59e0b"/><rect x="30" y="118" width="80" height="20" rx="6" fill="#b45309" stroke="#fff" stroke-width="5"/>'
                   '<path d="M70 26l8 16 18 3-13 12 3 18-16-9-16 9 3-18-13-12 18-3z" fill="#fff7d6"/></g>')
CHEF_HAT = '<g transform="translate(200 108) rotate(-8)"><path d="M-62 14q-48-8-40-48 10-34 50-22 6-40 52-40t52 40q40-12 50 22 8 40-40 48z" fill="#fff" stroke="#173b2a" stroke-width="6"/><rect x="-62" y="6" width="124" height="38" rx="9" fill="#fff" stroke="#173b2a" stroke-width="6"/></g>'


def mascot(pose, width, uid="p"):
    hat = pose == "pan"
    leaf = "" if hat else ('<path d="M200 122 Q196 88 210 66" fill="none" stroke="#7c4a1e" stroke-width="13" stroke-linecap="round"/>'
                           '<path d="M210 76 C228 28 282 22 306 38 C292 82 250 96 210 76Z" fill="#bef264" stroke="#fff" stroke-width="7"/>')
    if pose == "hello":  # both arms up
        arms = _limb("M74 250 Q22 232 26 160") + _hand(26, 154) + _limb("M326 250 Q378 232 374 160") + _hand(374, 154)
        prop = ""
    else:  # one hand waves, the other holds the prop
        arms = _limb("M74 262 Q24 268 30 200") + _hand(30, 194) + _limb("M326 270 Q368 286 376 232")
        prop = PROPS[pose] + _hand(372, 238)
    return f'''<svg width="{width}" viewBox="-30 -10 520 460" style="overflow:visible">
<defs><linearGradient id="g{uid}" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#a3e635"/><stop offset=".55" stop-color="#4cc24a"/><stop offset="1" stop-color="#179a55"/></linearGradient></defs>
{_limb("M160 378 L154 424 L128 426")}{_limb("M240 378 L246 424 L272 426")}
<path d="{BODY}" fill="url(#g{uid})" stroke="#fff" stroke-width="13"/>
<ellipse cx="112" cy="186" rx="24" ry="38" transform="rotate(32 112 186)" fill="#fff" opacity=".35"/>
{leaf}{_eyes(pose in ("hello", "star"))}
<circle cx="112" cy="268" r="19" fill="#fb7185" opacity=".55"/><circle cx="288" cy="268" r="19" fill="#fb7185" opacity=".55"/>
<path d="M162 262 Q200 270 238 262 Q232 318 200 318 Q168 318 162 262Z" fill="{INK}"/><path d="M178 303 Q200 285 222 303 Q212 316 200 316 Q188 316 178 303Z" fill="#fb7185"/>
{CHEF_HAT if hat else ""}{arms}{prop}</svg>'''
