"""Servidor local para ver el sitio mientras se trabaja.

Uso, desde esta carpeta:   python serve.py     y abrir http://localhost:5500

Igual que "python -m http.server", pero le dice al navegador que no guarde
copias: así cada cambio en CSS o JS se ve al recargar (con el servidor normal
el navegador puede seguir mostrando archivos viejos).
"""
import http.server
import socketserver

PORT = 5500


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()


socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("", PORT), NoCacheHandler) as server:
    print(f"Sitio en http://localhost:{PORT}  (Ctrl+C para detener)")
    server.serve_forever()
