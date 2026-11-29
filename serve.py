"""Servidor local para ver el sitio mientras se trabaja.

Uso, desde esta carpeta:   python serve.py     y abrir http://localhost:5500

Igual que "python -m http.server", pero:
- le dice al navegador que no guarde copias: así cada cambio en CSS o JS se ve al recargar;
- vuelve a generar css/styles.min.css (el CSS combinado que carga el sitio) cada vez
  que cambia alguno de los archivos de css/.
"""
import http.server
import os
import socketserver
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tools'))
import build_css  # noqa: E402

PORT = 5500


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.split('?')[0] == '/css/styles.min.css' and build_css.needs_build():
            build_css.build()
            print('CSS combinado actualizado')
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()


socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("", PORT), NoCacheHandler) as server:
    print(f"Sitio en http://localhost:{PORT}  (Ctrl+C para detener)")
    server.serve_forever()
