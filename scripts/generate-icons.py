#!/usr/bin/env python3
"""Generate deterministic PWA, Apple Touch, Windows tile, and favicon icons.

Uses pure Python 3 standard library (zlib + struct) with zero external packages.
"""

import struct
import zlib
from pathlib import Path

BG = (15, 23, 42, 255)        # #0f172a (topbar / theme_color)
PANEL = (30, 41, 59, 255)     # #1e293b inner subtle frame
BLUE = (29, 78, 216, 255)     # #1d4ed8 primary accent
TEAL = (16, 185, 129, 255)    # #10b981 growth green
WHITE = (248, 250, 252, 255)  # #f8fafc highlight


def encode_png(width, height, pixels):
    """Encode RGBA pixel buffer (list of bytes/rows) into valid PNG bytes."""
    raw = bytearray()
    row_bytes = width * 4
    for y in range(height):
        raw.append(0)  # filter type 0 (None)
        start = y * row_bytes
        raw.extend(pixels[start:start + row_bytes])

    def chunk(tag, data):
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=9)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def encode_ico_from_png(png_bytes, size):
    """Wrap a PNG image in a standard single-entry ICO container."""
    dim = 0 if size >= 256 else size
    header = struct.pack("<HHH", 0, 1, 1)
    entry = struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(png_bytes), 22)
    return header + entry + png_bytes


def dist_point_to_segment(px, py, ax, ay, bx, by):
    vx, vy = bx - ax, by - ay
    wx, wy = px - ax, py - ay
    denom = vx * vx + vy * vy
    if denom == 0:
        return ((px - ax) ** 2 + (py - ay) ** 2) ** 0.5
    t = max(0.0, min(1.0, (wx * vx + wy * vy) / denom))
    cx, cy = ax + t * vx, ay + t * vy
    return ((px - cx) ** 2 + (py - cy) ** 2) ** 0.5


def render_icon(size, maskable=False):
    """Render an ascending ROI bar chart + trend arrow onto a #0f172a canvas."""
    pixels = bytearray(size * size * 4)
    # Fill background with solid #0f172a (ensures maskable corner color matches)
    for idx in range(0, len(pixels), 4):
        pixels[idx:idx + 4] = bytes(BG)

    def set_px(x, y, color):
        if 0 <= x < size and 0 <= y < size:
            i = (y * size + x) * 4
            pixels[i:i + 4] = bytes(color)

    # Safe margin: 16% padding for maskable (keeps within 76% central safe zone), 8% for standard
    pad = 0.16 if maskable else 0.08
    span = 1.0 - 2 * pad

    def sx(nx):
        return pad + nx * span

    def sy(ny):
        return pad + ny * span

    # Subtle rounded inner card for non-maskable icons
    if not maskable:
        c_min = int(round(size * 0.06))
        c_max = int(round(size * 0.94))
        rad = max(2, int(round(size * 0.14)))
        for y in range(c_min, c_max):
            for x in range(c_min, c_max):
                dx = max(c_min + rad - x, 0, x - (c_max - 1 - rad))
                dy = max(c_min + rad - y, 0, y - (c_max - 1 - rad))
                if dx * dx + dy * dy <= rad * rad:
                    set_px(x, y, PANEL)

    # Three ascending bars (x0, x1, top_y, color)
    bars = [
        (0.16, 0.34, 0.58, BLUE),
        (0.41, 0.59, 0.42, BLUE),
        (0.66, 0.84, 0.24, TEAL),
    ]
    bottom_y = int(round(sy(0.84) * size))
    for bx0, bx1, by0, color in bars:
        x_start = int(round(sx(bx0) * size))
        x_end = max(x_start + 1, int(round(sx(bx1) * size)))
        y_start = int(round(sy(by0) * size))
        for y in range(y_start, bottom_y):
            for x in range(x_start, x_end):
                set_px(x, y, color)

    # Upward trend line + arrow head
    p1 = (sx(0.18) * size, sy(0.44) * size)
    p2 = (sx(0.48) * size, sy(0.28) * size)
    p3 = (sx(0.79) * size, sy(0.13) * size)
    head_a = (sx(0.64) * size, sy(0.13) * size)
    head_b = (sx(0.79) * size, sy(0.27) * size)
    stroke = max(1.3, size * (0.042 if not maskable else 0.036))

    segments = [(p1, p2), (p2, p3), (p3, head_a), (p3, head_b)]
    for y in range(size):
        for x in range(size):
            px = x + 0.5
            py = y + 0.5
            for a, b in segments:
                if dist_point_to_segment(px, py, a[0], a[1], b[0], b[1]) <= stroke * 0.5:
                    set_px(x, y, WHITE)
                    break

    return encode_png(size, size, pixels)


def main():
    root = Path(__file__).resolve().parent.parent
    icons_dir = root / "icons"
    icons_dir.mkdir(parents=True, exist_ok=True)

    standard_sizes = [48, 144, 150, 192, 256, 512]
    for sz in standard_sizes:
        (icons_dir / f"icon-{sz}.png").write_bytes(render_icon(sz, maskable=False))

    (icons_dir / "icon-maskable-512.png").write_bytes(render_icon(512, maskable=True))
    (icons_dir / "apple-touch-icon.png").write_bytes(render_icon(180, maskable=False))

    fav_png = render_icon(32, maskable=False)
    (root / "favicon.png").write_bytes(fav_png)
    (root / "favicon.ico").write_bytes(encode_ico_from_png(fav_png, 32))
    print("Generated icons, favicon.png, and favicon.ico")


if __name__ == "__main__":
    main()
