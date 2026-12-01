"""Genera la política de seguridad de contenido (CSP) de cada página.

Uso, desde la carpeta del proyecto:   python tools/build_csp.py          (escribe)
                                       python tools/build_csp.py --check  (solo revisa; falla si algo está desactualizado)

Por qué: GitHub Pages no permite poner cabeceras HTTP, así que la CSP va en un
<meta http-equiv="Content-Security-Policy">. Dice al navegador de qué servidores
puede cargar scripts, estilos, imágenes y conexiones; lo demás se bloquea. Así,
aunque alguien lograra inyectar código en una página, el navegador no lo ejecuta
ni manda datos a un servidor ajeno.

- Cada página tiene un bloque entre <!-- csp:start --> y <!-- csp:end -->; este script
  lo escribe (si no existe, lo crea justo después de <meta charset>).
- Los scripts escritos dentro del HTML (sin src) se permiten por su hash SHA-256.
  Si se edita uno, hay que volver a correr este script. El hash se calcula sobre el
  texto con saltos de línea LF, como se publica en GitHub.
- Dos perfiles: "public" (sitio) y "admin" (panel: más cerrado).
- Qué no hace una CSP en <meta>: frame-ancestors, report-uri y sandbox no funcionan
  ahí. Para el marco, el panel tiene una comprobación en js/admin/admin.js; si el
  dominio pasa por Cloudflare con proxy, se puede añadir la cabecera real (ver
  firebase/SEGURIDAD.md).
"""
import base64
import hashlib
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

PAGES = {
    'index.html': 'public',
    'privacy.html': 'public',
    '404.html': 'public',
    'admin/index.html': 'admin',
    'admin/instalar.html': 'admin',
}

GOOGLE_ANALYTICS_CONNECT = [
    'https://*.google-analytics.com',
    'https://*.analytics.google.com',
    'https://*.googletagmanager.com',
    'https://stats.g.doubleclick.net',
    'https://www.google.com/g/collect',
    'https://www.google.com/ccm/collect',
]
RECAPTCHA_SCRIPT = ['https://www.google.com/recaptcha/', 'https://www.gstatic.com/recaptcha/']
RECAPTCHA_FRAME = ['https://www.google.com/recaptcha/', 'https://recaptcha.google.com/recaptcha/']

PROFILES = {
    # Sitio público: Firebase (reseñas, galería), Analytics tras el consentimiento,
    # mapa (Leaflet + OpenStreetMap), clima, videos de YouTube sin cookies y App Check
    'public': {
        'default-src': ["'self'"],
        'script-src': ["'self'", '{hashes}', 'https://www.gstatic.com', 'https://www.googletagmanager.com', 'https://unpkg.com'] + RECAPTCHA_SCRIPT,
        'style-src': ["'self'", "'unsafe-inline'", 'https://unpkg.com'],
        'img-src': ["'self'", 'data:', 'blob:', 'https://firebasestorage.googleapis.com', 'https://tile.openstreetmap.org',
                    'https://*.tile.openstreetmap.org', 'https://unpkg.com', 'https://i.ytimg.com',
                    'https://*.google-analytics.com', 'https://*.googletagmanager.com', 'https://www.google.com/ccm/collect'],
        'font-src': ["'self'"],
        'connect-src': ["'self'", 'https://firestore.googleapis.com', 'https://firebaseappcheck.googleapis.com',
                        'https://api.open-meteo.com', 'https://ipwho.is', 'https://api.bigdatacloud.net',
                        'https://*.cloudfunctions.net', 'https://*.a.run.app'] + GOOGLE_ANALYTICS_CONNECT,
        'frame-src': ['https://www.youtube-nocookie.com'] + RECAPTCHA_FRAME,
        'object-src': ["'none'"],
        'base-uri': ["'self'"],
        'form-action': ["'self'"],
        'manifest-src': ["'self'"],
        'worker-src': ["'self'"],
    },
    # Panel de administración: sin mapa, sin Analytics, sin YouTube; Auth y Storage de Firebase
    'admin': {
        'default-src': ["'self'"],
        'script-src': ["'self'", '{hashes}', 'https://www.gstatic.com'] + RECAPTCHA_SCRIPT,
        'style-src': ["'self'", "'unsafe-inline'"],
        'img-src': ["'self'", 'data:', 'blob:', 'https://firebasestorage.googleapis.com', 'https://i.ytimg.com'],
        'font-src': ["'self'"],
        'connect-src': ["'self'", 'https://firestore.googleapis.com', 'https://firebasestorage.googleapis.com',
                        'https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com',
                        'https://www.googleapis.com', 'https://firebaseappcheck.googleapis.com'],
        'frame-src': RECAPTCHA_FRAME,
        'object-src': ["'none'"],
        'base-uri': ["'self'"],
        'form-action': ["'self'"],
        'manifest-src': ["'self'"],
        'worker-src': ["'self'"],
    },
}

START = '<!-- csp:start (lo escribe tools/build_csp.py; no editar a mano) -->'
END = '<!-- csp:end -->'
INLINE = re.compile(r'<script(?P<attrs>[^>]*)>(?P<body>.*?)</script>', re.S | re.I)
BLOCK = re.compile(r'(?P<indent>[ 	]*)' + re.escape('<!-- csp:start') + r'.*?' + re.escape(END), re.S)


def inline_hashes(html):
    """Hash SHA-256 de cada <script> en línea que se ejecuta (se omiten src y JSON-LD)."""
    hashes = []
    for match in INLINE.finditer(html):
        attrs = match.group('attrs')
        if re.search(r'\bsrc\s*=', attrs, re.I) or re.search(r'type\s*=\s*["\']?(application/ld\+json|importmap)', attrs, re.I):
            continue
        body = match.group('body').replace('\r\n', '\n')
        if not body.strip():
            continue
        if '\n' in body:
            print('  aviso: un script en línea tiene varias líneas; su hash depende de los saltos de línea. Mejor dejarlo en una sola.')
        digest = base64.b64encode(hashlib.sha256(body.encode('utf-8')).digest()).decode()
        hashes.append(f"'sha256-{digest}'")
    return hashes


def policy(profile, hashes):
    parts = []
    for directive, sources in PROFILES[profile].items():
        values = []
        for source in sources:
            if source == '{hashes}':
                values.extend(hashes)
            else:
                values.append(source)
        parts.append(f"{directive} {' '.join(values)}")
    return '; '.join(parts)


def block_for(profile, hashes, eol, indent):
    lines = [START, f'<meta http-equiv="Content-Security-Policy" content="{policy(profile, hashes)}">']
    if profile == 'public':
        lines.append('<meta name="referrer" content="strict-origin-when-cross-origin">')
    lines.append(END)
    return indent + (eol + indent).join(lines)


def main():
    check = '--check' in sys.argv
    stale = []
    for page, profile in PAGES.items():
        path = os.path.join(ROOT, page)
        with open(path, encoding='utf-8', newline='') as f:
            html = f.read()
        eol = '\r\n' if '\r\n' in html else '\n'
        hashes = inline_hashes(BLOCK.sub('', html))
        found = BLOCK.search(html)
        if found:
            new = BLOCK.sub(lambda m: block_for(profile, hashes, eol, m.group('indent')), html, count=1)
        else:
            charset = re.search(r'<meta charset="utf-8">[ \t]*\r?\n', html, re.I)
            if not charset:
                raise SystemExit(f'{page}: no encuentro <meta charset>')
            new = html[:charset.end()] + block_for(profile, hashes, eol, '  ') + eol + html[charset.end():]
        if new != html:
            stale.append(page)
            if not check:
                with open(path, 'w', encoding='utf-8', newline='') as f:
                    f.write(new)
        print(f"{page:22s} {profile:7s} {len(hashes)} script(s) en línea")
    if check and stale:
        raise SystemExit('Desactualizado: ' + ', '.join(stale) + '. Correr: python tools/build_csp.py')
    print('Listo.' if not check else 'Todo al día.')


if __name__ == '__main__':
    main()
