"""Busca secretos que no deben estar en el repositorio.

Uso, desde la carpeta del proyecto:   python tools/scan_secrets.py
Sale con error (1) si encuentra algo, así también sirve en GitHub Actions.

Revisa los archivos que git subiría (los rastreados y los nuevos que no estén en
.gitignore), no los ignorados. Busca llaves privadas, tokens de GitHub, Slack y AWS,
llaves de cuenta de servicio de Google y contraseñas escritas en el código.

Lo que NO cuenta como secreto aquí (es público por diseño y se puede ver en el código
de cualquier página): la apiKey de la configuración web de Firebase y el ID de medición
de Google Analytics. Su seguridad la dan las reglas de Firebase y restringir la llave
por dominio; ver firebase/SEGURIDAD.md.
"""
import re
import subprocess
import sys

PATTERNS = {
    'llave privada': re.compile(r'-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----'),
    'llave de cuenta de servicio de Google': re.compile(r'"private_key"\s*:\s*"-----BEGIN'),
    'token de GitHub': re.compile(r'\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{40,}\b'),
    'token de Slack': re.compile(r'\bxox[baprs]-[A-Za-z0-9-]{10,}\b'),
    'llave de AWS': re.compile(r'\bAKIA[0-9A-Z]{16}\b'),
    'clave secreta de reCAPTCHA': re.compile(r'\b6L[A-Za-z0-9_-]{38}\b.{0,40}secret|secret.{0,40}\b6L[A-Za-z0-9_-]{38}\b', re.I),
    'token de acceso de OAuth de Google': re.compile(r'\bya29\.[A-Za-z0-9_-]{30,}\b'),
    'contraseña escrita en el código': re.compile(r'(?i)\b(?:password|passwd|contrase(?:ñ|n)a|secret|api[_-]?key|token)\b["\']?\s*[:=]\s*["\'][^"\'\s]{12,}["\']'),
}

# Texto que se parece a una contraseña pero no lo es (ejemplos, marcadores, la apiKey pública)
ALLOWED_VALUE = re.compile(r'(?i)(AIza[0-9A-Za-z_-]{35}|G-[A-Z0-9]{8,12}|tu-|your-|example|ejemplo|xxxx|changeme|sal-de-prueba|placeholder|MiClave)')
SKIP_SUFFIX = ('.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico', '.woff2', '.mp4', '.docx', '.pdf', '.min.css')
# Este archivo y las pruebas describen los patrones; no se revisan a sí mismos
SKIP_FILES = ('tools/scan_secrets.py',)


def tracked_files():
    out = subprocess.run(['git', 'ls-files', '-co', '--exclude-standard'], capture_output=True, text=True, check=True).stdout
    return [line for line in out.splitlines() if line and not line.endswith(SKIP_SUFFIX) and line not in SKIP_FILES]


def main():
    problems = []
    for path in tracked_files():
        try:
            with open(path, encoding='utf-8', errors='ignore') as f:
                text = f.read()
        except OSError:
            continue
        for number, line in enumerate(text.splitlines(), 1):
            for label, pattern in PATTERNS.items():
                match = pattern.search(line)
                if match and not ALLOWED_VALUE.search(line):
                    problems.append(f'{path}:{number}: posible {label}')
    if problems:
        print('Se encontró algo que parece un secreto:')
        print('\n'.join(problems))
        print('\nSi es un secreto de verdad: sacarlo del archivo, cambiarlo en el servicio de origen')
        print('(una llave que estuvo en git se considera expuesta) y guardarlo en un lugar seguro.')
        sys.exit(1)
    print(f'Sin secretos a la vista en {len(tracked_files())} archivos.')


if __name__ == '__main__':
    main()
