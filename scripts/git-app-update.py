#!/usr/bin/env python3
"""Serve the app files from a local git repo folder on localhost.

The files on disk in that folder are the update source. With --from-remote,
fetch the remote commit first using the existing git profile, then serve
that commit. Does not read, print, or store credentials.
"""

import argparse
import base64
import hashlib
import json
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "127.0.0.1"
DEFAULT_PORT = 8765

SHELL_FILES = (
    "index.html",
    "manifest.json",
    "manifest.webmanifest",
    "browserconfig.xml",
    "sw.js",
    "favicon.png",
    "favicon.ico",
    "tools/styles.css",
    "tools/roi-advisor-agent.html",
    "tools/sow-roi-estimator.html",
    "tools/process-finops-advisor.html",
    "tools/value-funnel-estimator.html",
    "tools/playbook.html",
    "src/core/roi-engine.js",
    "src/agent/llm-client.js",
    "src/agent/doc-extractor.js",
    "src/agent/advisor-agent.js",
    "src/pwa/pwa-client.js",
    "src/ui/glossary.js",
    "src/ui/print-memo.js",
    "docs/SOLUTION_APPROACH.md",
)

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".xml": "application/xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".svg": "image/svg+xml",
    ".css": "text/css; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
    ".webmanifest": "application/manifest+json",
}


def git(repo, args):
    completed = subprocess.run(
        ["git", *args],
        cwd=repo,
        capture_output=True,
        text=True,
    )
    if completed.returncode != 0:
        detail = (completed.stderr or completed.stdout or "git failed").strip()
        last = detail.splitlines()[-1]
        for marker in ("ghp_", "github_pat_", "Bearer ", "token"):
            if marker.lower() in last.lower():
                last = "authentication failed"
                break
        raise SystemExit(
            "git could not reach the remote with the existing git profile. "
            "Sign in with `gh auth login` or the machine's own git credential setup.\n"
            + last
        )
    return completed.stdout


def content_type(path):
    if path.endswith("manifest.json"):
        return "application/manifest+json"
    return CONTENT_TYPES.get(Path(path).suffix, "application/octet-stream")


def folder_files(repo):
    root = Path(repo)
    names = [name for name in SHELL_FILES if (root / name).is_file()]
    icons = root / "icons"
    if icons.is_dir():
        names.extend(
            path.relative_to(root).as_posix()
            for path in sorted(icons.glob("*.png"))
            if path.is_file()
        )
    if "index.html" not in names:
        raise SystemExit(f"No index.html in {root}")
    digest = hashlib.sha256()
    files = []
    for name in names:
        data = (root / name).read_bytes()
        digest.update(name.encode())
        digest.update(b"\0")
        digest.update(data)
        files.append({
            "path": "/" + name,
            "type": content_type(name),
            "body": base64.b64encode(data).decode("ascii"),
        })
    return {"sha": digest.hexdigest(), "source": "local-folder", "files": files}


def fetch_latest(repo):
    git(repo, ["fetch", "--quiet", "origin", "HEAD"])
    sha = git(repo, ["rev-parse", "FETCH_HEAD"]).strip()
    names = git(repo, ["ls-tree", "-r", "--name-only", sha]).splitlines()
    wanted = set(SHELL_FILES)
    wanted.update(name for name in names if name.startswith("icons/") and name.endswith(".png"))
    files = []
    for name in names:
        if name not in wanted:
            continue
        blob = subprocess.run(
            ["git", "cat-file", "blob", f"{sha}:{name}"],
            cwd=repo,
            check=True,
            capture_output=True,
        )
        files.append({
            "path": "/" + name,
            "type": content_type(name),
            "body": base64.b64encode(blob.stdout).decode("ascii"),
        })
    return {"sha": sha, "source": "git-remote", "files": files}


def serve(repo, port, from_remote):
    read = fetch_latest if from_remote else folder_files
    snapshot = {"current": read(repo)}

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

        def end_headers(self):
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
            self.send_header("Cache-Control", "no-store")
            super().end_headers()

        def do_OPTIONS(self):
            self.send_response(204)
            self.end_headers()

        def do_GET(self):
            if self.path.split("?", 1)[0] != "/latest":
                self.send_response(404)
                self.end_headers()
                return
            try:
                snapshot["current"] = read(repo)
            except SystemExit as exc:
                message = str(exc).encode("utf-8")
                self.send_response(502)
                self.send_header("Content-Type", "text/plain; charset=utf-8")
                self.send_header("Content-Length", str(len(message)))
                self.end_headers()
                self.wfile.write(message)
                return
            payload = json.dumps(snapshot["current"]).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

    ThreadingHTTPServer.allow_reuse_address = True
    server = ThreadingHTTPServer((HOST, port), Handler)
    label = "remote commit" if from_remote else "local repo folder"
    print(f"Latest code from the {label} is on http://{HOST}:{port}/latest", flush=True)
    server.serve_forever()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", default=".", help="Git working tree that contains the HTML page")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument("--from-remote", action="store_true", help="Fetch origin HEAD with the existing git profile and serve that commit")
    parser.add_argument("--print-sha", action="store_true", help="Print the folder hash, or the remote SHA with --from-remote, then exit")
    args = parser.parse_args()
    repo = str(Path(args.repo).resolve())
    read = fetch_latest if args.from_remote else folder_files
    if args.print_sha:
        print(read(repo)["sha"])
        return
    serve(repo, args.port, args.from_remote)


if __name__ == "__main__":
    main()
