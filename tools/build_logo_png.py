"""PNG de los logos finales: cada SVG de assets/img/logo a tamaño grande, con fondo
transparente y un margen parejo, más fotos de perfil cuadradas (Gmail, WhatsApp,
redes). Salen en assets/img/logo/png/.

Uso (después de cambiar algún SVG):  python tools/build_logo_png.py
Necesita Pillow (pip install pillow) y Microsoft Edge instalado: dibuja los SVG
con él, sin abrir ventana. Otra ruta de Edge: variable de entorno EDGE_PATH.
"""
import os
import re
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "img" / "logo"
OUT = SRC / "png"
OUT.mkdir(exist_ok=True)
TMP = Path(tempfile.mkdtemp(prefix="logo_png_"))
EDGE = os.environ.get("EDGE_PATH", r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")

NAVY = "#0F2A4A"


def viewbox(svg):
    m = re.search(r'viewBox="([-\d. ]+)"', svg)
    _, _, w, h = [float(v) for v in m.group(1).split()]
    return w, h


def inline(svg, width, height):
    """SVG listo para incrustar: sin título ni aria, con el tamaño pedido."""
    svg = re.sub(r"<title[^>]*>.*?</title>", "", svg, flags=re.S)
    svg = svg.replace('role="img" aria-labelledby="t"', 'aria-hidden="true"')
    svg = re.sub(r'(<svg[^>]*?)\swidth="[^"]*"', r"\1", svg, count=1)
    svg = re.sub(r'(<svg[^>]*?)\sheight="[^"]*"', r"\1", svg, count=1)
    return svg.replace("<svg ", f'<svg width="{width}" height="{height}" ', 1)


def shot(html, name, w, h, transparent=True):
    page = TMP / f"{name}.html"
    page.write_text(html, encoding="utf-8")
    png = TMP / f"{name}.png"
    args = [EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars",
            f"--window-size={w},{h}", "--force-device-scale-factor=1", f"--screenshot={png}"]
    if transparent:
        args.append("--default-background-color=00000000")
    args.append(page.as_uri())
    subprocess.run(args, check=True, capture_output=True, timeout=90)
    return Image.open(png).convert("RGBA").crop((0, 0, w, h))


def render_svg(svg, w, h, bg=None, name="x", pad=0):
    """Dibuja el SVG centrado en un lienzo w×h (con margen pad); bg=None: transparente."""
    vw, vh = viewbox(svg)
    padx, pady = pad if isinstance(pad, tuple) else (pad, pad)
    scale = min((w - 2 * padx) / vw, (h - 2 * pady) / vh)
    body = inline(svg, round(vw * scale), round(vh * scale))
    css = (f"html,body{{margin:0;width:{w}px;height:{h}px;overflow:hidden;background:{bg or 'transparent'}}}"
           "body{display:grid;place-items:center}svg{display:block}")
    html = f"<!doctype html><html><head><meta charset='utf-8'><style>{css}</style></head><body>{body}</body></html>"
    return shot(html, name, w, h, transparent=bg is None)


def frame(img, margin_pct, square=False):
    """Recorta el borde vacío y deja un margen parejo (los SVG vienen sin margen:
    así el logo no queda pegado al borde al ponerlo en una firma o una foto)."""
    img = img.crop(img.getchannel("A").getbbox())
    margin = round(max(img.size) * margin_pct)
    w, h = img.width + 2 * margin, img.height + 2 * margin
    if square:
        w = h = max(w, h)
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    out.paste(img, ((w - img.width) // 2, (h - img.height) // 2))
    return out


# ---------------------------------------------------------------- logos finales
WIDE = {  # archivo → ancho de salida (px)
    "logo-compact": 2000, "logo": 2000, "logo-full": 2400, "logo-white": 2400, "logo-mono": 2400,
    "logo-vertical": 2000, "logo-vertical-white": 2000,
    "logo-nombre": 2400, "logo-nombre-full": 2400, "logo-nombre-white": 2400, "logo-nombre-mono": 2400,
}
SQUARE = {"logo-mark": 1200, "logo-o": 1200}

made = []
for name, width in WIDE.items():
    svg = (SRC / f"{name}.svg").read_text(encoding="utf-8")
    vw, vh = viewbox(svg)
    img = frame(render_svg(svg, width, round(width * vh / vw), name=name), 0.03)
    img.save(OUT / f"{name}.png", optimize=True)
    made.append((f"{name}.png", img.size))

for name, side in SQUARE.items():
    svg = (SRC / f"{name}.svg").read_text(encoding="utf-8")
    vw, vh = viewbox(svg)
    img = frame(render_svg(svg, side, round(side * vh / vw), name=name), 0.04, square=True)
    img.save(OUT / f"{name}.png", optimize=True)
    made.append((f"{name}.png", img.size))

# ------------------------------------------------------------ fotos de perfil
# Cuadradas, opacas y con margen: Gmail, WhatsApp y Facebook las recortan en círculo
o_svg = (SRC / "logo-o.svg").read_text(encoding="utf-8")
o_dark = o_svg.replace("#3DB2EA", "#9BDCF8").replace("#2156AE", "#3DB2EA")  # copo claro para fondo azul
PROFILE = 1000
white = render_svg(o_svg, PROFILE, PROFILE, bg="#FFFFFF", name="perfil-blanco", pad=170)
white.convert("RGB").save(OUT / "perfil-gmail-blanco.png", optimize=True)
navy = render_svg(o_dark, PROFILE, PROFILE, bg=NAVY, name="perfil-azul", pad=170)
navy.convert("RGB").save(OUT / "perfil-gmail-azul.png", optimize=True)
made += [("perfil-gmail-blanco.png", white.size), ("perfil-gmail-azul.png", navy.size)]

# ------------------------------------------------------- logo con fondo de color
# Horizontal 3:1 con aire alrededor: portadas, banners, fondos de documento.
# Sobre azul va la versión para fondo oscuro; sobre celeste, la normal (las dos
# con "Más que aire y calefacción").
COLORED = [
    ("logo-fondo-azul", "logo-white", NAVY),
    ("logo-fondo-celeste", "logo-full", "#E3F4F9"),
]
for out_name, svg_name, bg in COLORED:
    svg = (SRC / f"{svg_name}.svg").read_text(encoding="utf-8")
    img = render_svg(svg, 2400, 800, bg=bg, name=out_name, pad=(340, 230))
    img.convert("RGB").save(OUT / f"{out_name}.png", optimize=True)
    made.append((f"{out_name}.png", img.size))

for f, size in made:
    print(f"{f:28s} {size[0]}x{size[1]}  {(OUT / f).stat().st_size // 1024} KB")
