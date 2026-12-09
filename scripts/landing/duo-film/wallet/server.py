import functools, http.server, json, os, socketserver, threading
HERE = os.path.dirname(os.path.abspath(__file__))
ROOTS = [os.path.join(HERE, 'public'), os.path.abspath(os.path.join(HERE, '../../../../public'))]
FILM = os.path.join(HERE, 'film')  # chat.png and status-right.png, exported from ../index.html
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        p = self.path.split('?')[0]
        if p.startswith('/api/'):
            body = {'verified': True, 'name': 'Amara', 'since': '2026-11-20', 'needsName': False} if p == '/api/personhood/status' else {}
            b = json.dumps(body).encode(); self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b); return
        if p.startswith('/film/'):
            f = os.path.join(FILM, p[6:])
        else:
            f = next((os.path.join(r, p.lstrip('/')) for r in ROOTS if os.path.isfile(os.path.join(r, p.lstrip('/')))), None)
            if p == '/': f = ROOTS[0] + '/index.html'
        if not f or not os.path.isfile(f):
            self.send_response(404); self.end_headers(); return
        ctype = self.guess_type(f)
        data = open(f, 'rb').read()
        self.send_response(200); self.send_header('Content-Type', ctype); self.send_header('Content-Length', str(len(data))); self.end_headers(); self.wfile.write(data)
def serve(port=8766):
    socketserver.TCPServer.allow_reuse_address = True
    s = socketserver.ThreadingTCPServer(('127.0.0.1', port), H)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s
