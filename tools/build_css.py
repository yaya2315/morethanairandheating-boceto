"""Junta y comprime el CSS en un solo archivo: css/styles.min.css

Uso, desde la carpeta del proyecto:   python tools/build_css.py

Por qué: css/styles.css carga unos 30 archivos con @import, uno detrás de otro.
El sitio publicado carga solo styles.min.css (una petición, sin esperas en cadena).

- Lee css/styles.css y respeta su orden y sus capas (@layer).
- Corrige las rutas url() relativas (por ejemplo, las fuentes) para la nueva ubicación.
- Quita comentarios y espacios sobrantes; no toca el texto entre comillas.

Se trabaja en los archivos de css/ como siempre. serve.py vuelve a generar
styles.min.css solo cuando algo cambió; si no se usa serve.py, correr este script
antes de subir los cambios.
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS = os.path.join(ROOT, 'css')
ENTRY = os.path.join(CSS, 'styles.css')
OUT = os.path.join(CSS, 'styles.min.css')

IMPORT_RE = re.compile(r'@import\s+url\(\s*["\']?([^"\')?]+)(?:\?[^"\')]*)?["\']?\s*\)\s*(?:layer\(\s*([\w-]+)\s*\))?\s*;')
LAYER_RE = re.compile(r'@layer\s+[\w\s,-]+;')
URL_RE = re.compile(r'url\(\s*(["\']?)([^"\')]+)\1\s*\)')


def read(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def sources():
    """Archivos que forman el CSS final, en orden, con su capa."""
    text = read(ENTRY)
    return [(os.path.normpath(os.path.join(CSS, rel)), layer) for rel, layer in IMPORT_RE.findall(text)]


def rebase_urls(text, src_dir):
    def fix(match):
        quote, url = match.group(1), match.group(2).strip()
        # %23 = "#" codificado: referencias internas dentro de los SVG en línea
        if url.startswith(('data:', '#', '%23', 'http:', 'https:', '/')):
            return match.group(0)
        target = os.path.normpath(os.path.join(src_dir, url))
        rel = os.path.relpath(target, CSS).replace(os.sep, '/')
        return f'url({quote}{rel}{quote})'
    return URL_RE.sub(fix, text)


def minify(text):
    out = []
    i, n = 0, len(text)
    while i < n:
        c = text[i]
        if c in '"\'':  # texto entre comillas: se copia tal cual
            j = i + 1
            while j < n and text[j] != c:
                j += 2 if text[j] == '\\' else 1
            out.append(text[i:j + 1])
            i = j + 1
        elif text.startswith('/*', i):  # comentario
            end = text.find('*/', i + 2)
            i = n if end < 0 else end + 2
        elif c.isspace():
            while i < n and text[i].isspace():
                i += 1
            out.append(' ')
        else:
            out.append(c)
            i += 1
    s = ''.join(out)
    # Espacios junto a llaves, punto y coma y comas (seguros en selectores y valores)
    s = re.sub(r' ?([{};,]) ?', r'\1', s)
    s = s.replace(';}', '}')
    return s.strip()


def needs_build():
    if not os.path.exists(OUT):
        return True
    built = os.path.getmtime(OUT)
    files = [ENTRY, __file__] + [path for path, _ in sources()]
    return any(os.path.getmtime(p) > built for p in files)


def build():
    entry = read(ENTRY)
    layers = LAYER_RE.search(entry)
    parts = ['/* Generado por tools/build_css.py desde css/styles.css. No editar a mano. */']
    if layers:
        parts.append(minify(layers.group(0)))
    for path, layer in sources():
        body = minify(rebase_urls(read(path), os.path.dirname(path)))
        parts.append(f'@layer {layer}{{{body}}}' if layer else body)
    css = '\n'.join(parts) + '\n'
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(css)
    return len(css)


if __name__ == '__main__':
    size = build()
    total = sum(os.path.getsize(p) for p, _ in sources())
    print(f'css/styles.min.css: {size / 1024:.1f} KB (antes {total / 1024:.1f} KB en {len(sources())} archivos)')
    sys.exit(0)
