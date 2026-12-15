#!/usr/bin/env python3
"""Serve the installable PWA on 127.0.0.1 with compliant MIME types and caching headers."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "127.0.0.1"
DEFAULT_PORT = 8080


class PwaHandler(SimpleHTTPRequestHandler):
    def guess_type(self, path):
        lower = str(path).lower()
        if lower.endswith("manifest.json") or lower.endswith(".webmanifest"):
            return "application/manifest+json"
        if lower.endswith(".js") or lower.endswith(".mjs"):
            return "text/javascript; charset=utf-8"
        if lower.endswith(".xml"):
            return "application/xml"
        return super().guess_type(path)

    def end_headers(self):
        req_path = self.path.split("?", 1)[0]
        if req_path.endswith("manifest.json") or req_path.endswith("/sw.js") or req_path == "/sw.js":
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", default=".", help="Directory to serve")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    args = parser.parse_args()

    root = str(Path(args.repo).resolve())
    handler = partial(PwaHandler, directory=root)
    ThreadingHTTPServer.allow_reuse_address = True
    server = ThreadingHTTPServer((HOST, args.port), handler)
    print(f"Serving installable app from {root} at http://{HOST}:{args.port}/", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
