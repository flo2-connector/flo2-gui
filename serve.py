"""Serve the page on this computer only, with the headers flo2.io's account pages are sent with (flo2 origin/main ops/Caddyfile, read 2026-12-24)."""
import functools, http.server, os, sys

POLICY = ("default-src 'self'; script-src 'self' https://clerk.flo2.io https://challenges.cloudflare.com; "
          "connect-src 'self' https://clerk.flo2.io; img-src 'self' https://img.clerk.com data:; "
          "style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; frame-src https://challenges.cloudflare.com; "
          "frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8770


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Content-Security-Policy", POLICY)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass


page = os.path.join(os.path.dirname(os.path.abspath(__file__)), "page")
print(f"http://localhost:{PORT}/", flush=True)
http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Handler, directory=page)).serve_forever()
