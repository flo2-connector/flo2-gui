"""Serve the page on this computer only: serve.py [port] [address of a test gateway, for /api/]. With the headers flo2.io's account pages are sent with (flo2 origin/main ops/Caddyfile, read 2026-12-24)."""
import functools, http.server, os, sys, urllib.error, urllib.request

POLICY = ("default-src 'self'; script-src 'self' https://clerk.flo2.io https://challenges.cloudflare.com; "
          "connect-src 'self' https://clerk.flo2.io; img-src 'self' https://img.clerk.com data:; "
          "style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; frame-src https://challenges.cloudflare.com; "
          "frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8770
GATEWAY = sys.argv[2] if len(sys.argv) > 2 else None


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Content-Security-Policy", POLICY)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_POST(self):
        """On flo2.io one address serves the page and the gateway. So does this, when it is given one."""
        if not GATEWAY or not self.path.startswith("/api/"):
            return self.send_error(404)
        ask = urllib.request.Request(GATEWAY + self.path, self.rfile.read(int(self.headers["Content-Length"])),
                                     {k: self.headers[k] for k in ("Authorization", "Content-Type") if self.headers[k]})
        try:
            answer = urllib.request.urlopen(ask, timeout=90)
        except urllib.error.HTTPError as e:
            answer = e
        body = answer.read()
        self.send_response(answer.status)
        self.send_header("Content-Type", answer.headers["Content-Type"])
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


page = os.path.join(os.path.dirname(os.path.abspath(__file__)), "page")
print(f"http://localhost:{PORT}/", flush=True)
http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Handler, directory=page)).serve_forever()
