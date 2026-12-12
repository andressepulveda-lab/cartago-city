#!/usr/bin/env python3
"""Suelo del juego 3D a partir de las calles reales.

La ortofoto del IGAC (10 cm, CC BY 4.0) no entregó píxeles: el servicio
responde la ficha, pero exportImage se queda sin contestar. Este script
dibuja un suelo limpio con las vías, parques, río y el lote del Santiago
Plaza, en baldosas WebP, para que el juego se vea coherente con el mapa.
"""

from __future__ import annotations

import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
MAP = ROOT / "public" / "map" / "cartago.json"
OUT = ROOT / "public" / "ground"

MPP = 0.8
TILE = 2048
TILE_M = TILE * MPP


def poly(draw: ImageDraw.ImageDraw, pts, fill):
    if len(pts) < 3:
        return
    draw.polygon([(p[0] / MPP, p[1] / MPP) for p in pts], fill=fill)


def main():
    data = json.loads(MAP.read_text(encoding="utf-8"))
    w = int(data["width"] / MPP) + 2
    h = int(data["height"] / MPP) + 2
    img = Image.new("RGB", (w, h), (154, 126, 84))
    dr = ImageDraw.Draw(img)

    for park in data["parks"]:
        poly(dr, park["p"], (78, 138, 72))
    for water in data["water"]:
        poly(dr, water["p"], (46, 116, 138))

    mall = next((b for b in data["buildings"] if "santiago" in b.get("name", "").lower()), None)
    if mall:
        xs = [p[0] for p in mall["p"]]
        ys = [p[1] for p in mall["p"]]
        pad = 18
        x0, y0, x1, y1 = min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad
        dr.rectangle((x0 / MPP, y0 / MPP, x1 / MPP, y1 / MPP), fill=(176, 176, 170))
        y = y0
        while y < y1:
            dr.line((x0 / MPP, y / MPP, x1 / MPP, y / MPP), fill=(236, 236, 232), width=2)
            y += 3.4

    for road in data["roads"]:
        pts = [(p[0] / MPP, p[1] / MPP) for p in road["p"]]
        if len(pts) < 2:
            continue
        width = max(2, int(road["w"] / MPP))
        walk = width + max(3, int(3.4 / MPP))
        dr.line(pts, fill=(214, 208, 196), width=walk, joint="curve")
        dr.line(pts, fill=(236, 232, 220), width=width + max(1, int(0.45 / MPP)), joint="curve")
        asphalt = (52, 56, 62) if not road.get("bridge") else (90, 96, 104)
        dr.line(pts, fill=asphalt, width=width, joint="curve")
        if road["k"] in {"trunk", "primary", "secondary"}:
            dr.line(pts, fill=(232, 196, 72), width=max(1, width // 10))
            dr.line(pts, fill=(230, 230, 226), width=max(1, width // 14))

    # Plaza de Bolívar: césped, andenes en cruz y un círculo central.
    for park in data["parks"]:
        name = park.get("name", "").lower()
        if "bolívar" not in name and "bolivar" not in name:
            continue
        pts = park["p"]
        poly(dr, pts, (86, 140, 74))
        cx = sum(p[0] for p in pts) / len(pts)
        cy = sum(p[1] for p in pts) / len(pts)
        path = 7 / MPP
        dr.rectangle((cx / MPP - path / 2, (min(p[1] for p in pts)) / MPP, cx / MPP + path / 2, (max(p[1] for p in pts)) / MPP), fill=(206, 198, 180))
        dr.rectangle(((min(p[0] for p in pts)) / MPP, cy / MPP - path / 2, (max(p[0] for p in pts)) / MPP, cy / MPP + path / 2), fill=(206, 198, 180))
        r = 11 / MPP
        dr.ellipse((cx / MPP - r, cy / MPP - r, cx / MPP + r, cy / MPP + r), fill=(186, 176, 156))
        r2 = 3.2 / MPP
        dr.ellipse((cx / MPP - r2, cy / MPP - r2, cx / MPP + r2, cy / MPP + r2), fill=(120, 118, 112))

    OUT.mkdir(parents=True, exist_ok=True)
    cols = (w + TILE - 1) // TILE
    rows = (h + TILE - 1) // TILE
    tiles = []
    for row in range(rows):
        for col in range(cols):
            x0, y0 = col * TILE, row * TILE
            x1, y1 = min(x0 + TILE, w), min(y0 + TILE, h)
            crop = img.crop((x0, y0, x1, y1))
            name = f"suelo_{col}_{row}.webp"
            crop.save(OUT / name, "WEBP", quality=80, method=4)
            tiles.append(
                {
                    "file": name,
                    "col": col,
                    "row": row,
                    "originX": round(x0 * MPP, 2),
                    "originY": round(y0 * MPP, 2),
                    "width": round((x1 - x0) * MPP, 2),
                    "height": round((y1 - y0) * MPP, 2),
                }
            )
            print(name, crop.size)
    manifest = {
        "source": "procedural-osm",
        "igac": False,
        "note": "exportImage del IGAC no respondió; el suelo se dibujó con las calles de OpenStreetMap.",
        "metersPerPixel": MPP,
        "tilePx": TILE,
        "tileMeters": TILE_M,
        "cols": cols,
        "rows": rows,
        "origin": "esquina noroeste, x al este, y al sur",
        "tiles": tiles,
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print("tiles", len(tiles), "image", img.size)


if __name__ == "__main__":
    main()
