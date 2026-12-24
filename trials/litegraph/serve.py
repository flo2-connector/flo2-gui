"""Serve this folder with the same headers flo2.io sends (flo2 origin/main ops/Caddyfile, read 2026-12-24)."""
import functools, http.server, os, sys

ACCOUNT = ("default-src 'self'; script-src 'self' https://clerk.flo2.io https://challenges.cloudflare.com; "
           "connect-src 'self' https://clerk.flo2.io; img-src 'self' https://img.clerk.com data:; "
           "style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; frame-src https://challenges.cloudflare.com; "
           "frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
STRICT = "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
POLICY = STRICT if "--strict" in sys.argv else ACCOUNT
PORT = int(next((a for a in sys.argv[1:] if a.isdigit()), "8765"))


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Content-Security-Policy", POLICY)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass


here = os.path.dirname(os.path.abspath(__file__))
print(f"http://localhost:{PORT}/", flush=True)
http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Handler, directory=here)).serve_forever()
