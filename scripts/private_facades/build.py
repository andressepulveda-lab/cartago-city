#!/usr/bin/env python3
"""Genera public/private-facades/ (ignorado por git) a partir de las imágenes de Street View ya descargadas.

Uso:
  python3 scripts/private_facades/build.py --src /workspace/cartago-streetview --anchors anchors.json --out public/private-facades

Salida:
  map.json            fachadas con ancla (applyFacadeTexture): id -> textura
  street.json         fachadas de calle (cuadros pegados a las paredes de los edificios) + atlas
  lm/<id>.jpg         texturas de los lugares emblemáticos
  street/atlas-N.jpg  atlas de cuadros rectificados
Nada de esto se versiona. """
import argparse, json, math, os, sys
import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from common import *

ap = argparse.ArgumentParser()
ap.add_argument("--src", default="/workspace/cartago-streetview")
ap.add_argument("--anchors", required=True, help="JSON con los anclajes reales del juego (dev hook)")
ap.add_argument("--map", default="public/map/cartago.json")
ap.add_argument("--out", default="public/private-facades")
ap.add_argument("--picks", default=os.path.join(os.path.dirname(__file__), "picks.json"))
ap.add_argument("--max-street", type=int, default=3200)
args = ap.parse_args()

IMG = os.path.join(args.src, "images")
manifest = json.load(open(os.path.join(args.src, "manifest.json")))
by_file = {m["file"]: m for m in manifest}
for m in manifest:
    m["x"], m["z"] = to_xz(m["pano_lat"], m["pano_lng"])
anchors = json.load(open(args.anchors))
os.makedirs(os.path.join(args.out, "lm"), exist_ok=True)
os.makedirs(os.path.join(args.out, "street"), exist_ok=True)


def resolve(prefix):
    hits = [f for f in by_file if f.startswith(prefix)]
    if len(hits) != 1:
        raise SystemExit(f"prefijo ambiguo o inexistente: {prefix} -> {hits[:3]}")
    return hits[0]


def read(f):
    im = cv2.imread(os.path.join(IMG, f))
    if im is None:
        raise SystemExit("no se pudo leer " + f)
    return im


# ---------------------------------------------------------------- 1. lugares con ancla
picks = json.load(open(args.picks))
entries, skipped = [], []
for a in anchors:
    fid = a["facade"]
    p = picks.get(fid)
    if not p:
        skipped.append({"id": fid, "reason": "sin imagen"})
        continue
    if a["width"] < 3:
        skipped.append({"id": fid, "reason": "ancla degenerada (%.2f m de ancho): el motor no encontró el edificio" % a["width"], "pick": p["file"]})
        continue
    f = resolve(p["file"])
    im = read(f)
    A = a["width"] / a["height"]            # el plano estira un lienzo cuadrado: recortamos a la proporción del plano
    zoom = p.get("zoom", 1.0)
    cw = SIZE * zoom if A >= 1 else SIZE * zoom * A
    ch = cw / A
    if ch > SIZE:
        ch = SIZE * zoom
        cw = ch * A
    cx, cy = p.get("cx", 0.5) * SIZE, p.get("cy", 0.5) * SIZE
    x0 = min(max(cx - cw / 2, 0), SIZE - cw)
    y0 = min(max(cy - ch / 2, 0), SIZE - ch)
    crop = im[int(round(y0)):int(round(y0 + ch)), int(round(x0)):int(round(x0 + cw))]
    tex = cv2.resize(crop, (1024, 1024), interpolation=cv2.INTER_LANCZOS4)
    cv2.imwrite(os.path.join(args.out, "lm", fid + ".jpg"), tex, [cv2.IMWRITE_JPEG_QUALITY, 90])
    m = by_file[f]
    d = math.hypot(a["x"] - m["x"], a["z"] - m["z"])
    entries.append({"id": fid, "url": "lm/%s.jpg" % fid, "file": f, "pano": m["pano_id"], "heading": m["heading"],
                    "date": m["date"], "distance_m": round(d, 1), "plane_aspect": round(A, 2), "note": p.get("note", "")})
json.dump({"version": 1, "attribution": "Imágenes © Google Street View", "entries": entries, "skipped": skipped},
          open(os.path.join(args.out, "map.json"), "w"), ensure_ascii=False, indent=1)
print("landmarks:", len(entries), "aplicadas;", len(skipped), "omitidas")

# ---------------------------------------------------------------- 2. fachadas de calle
world = json.load(open(args.map))
W, H = world["width"], world["height"]
blds = [b["p"] for b in world["buildings"] if len(b["p"]) >= 3]
# cuadrícula de aristas de edificios para ver si algo tapa la vista
CELL = 40.0
grid = {}
edges = []
for bi, poly in enumerate(blds):
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]
        ei = len(edges)
        edges.append((a[0], a[1], b[0], b[1], bi))
        for cx_ in range(int(min(a[0], b[0]) // CELL), int(max(a[0], b[0]) // CELL) + 1):
            for cz_ in range(int(min(a[1], b[1]) // CELL), int(max(a[1], b[1]) // CELL) + 1):
                grid.setdefault((cx_, cz_), []).append(ei)


def seg_hit(p, q, skip_b):
    """True si el segmento p-q cruza alguna pared que no sea de skip_b."""
    seen = set()
    n = int(max(abs(q[0] - p[0]), abs(q[1] - p[1])) // CELL) + 1
    for s in range(n + 1):
        t = s / max(n, 1)
        cx_, cz_ = int((p[0] + (q[0] - p[0]) * t) // CELL), int((p[1] + (q[1] - p[1]) * t) // CELL)
        for ei in grid.get((cx_, cz_), ()):
            if ei in seen:
                continue
            seen.add(ei)
            x1, z1, x2, z2, bi = edges[ei]
            if bi == skip_b:
                continue
            d1 = (q[0] - p[0]) * (z1 - p[1]) - (q[1] - p[1]) * (x1 - p[0])
            d2 = (q[0] - p[0]) * (z2 - p[1]) - (q[1] - p[1]) * (x2 - p[0])
            d3 = (x2 - x1) * (p[1] - z1) - (z2 - z1) * (p[0] - x1)
            d4 = (x2 - x1) * (q[1] - z1) - (z2 - z1) * (q[0] - x1)
            if d1 * d2 < 0 and d3 * d4 < 0:
                return True
    return False


pgrid = {}
for m in manifest:
    pgrid.setdefault((int(m["x"] // 50), int(m["z"] // 50)), []).append(m)


def near_panos(x, z, r):
    out = []
    for gx in range(int((x - r) // 50), int((x + r) // 50) + 1):
        for gz in range(int((z - r) // 50), int((z + r) // 50) + 1):
            out += pgrid.get((gx, gz), [])
    return out


plaza = next(l for l in world["landmarks"] if l["id"] == "bolivar")
CHUNK = 8.0
YB, YT = 0.12, 3.5
cands = []
for bi, poly in enumerate(blds):
    cxm = sum(p[0] for p in poly) / len(poly)
    czm = sum(p[1] for p in poly) / len(poly)
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 5:
            continue
        ux, uz = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        nx, nz = uz, -ux
        if nx * (cxm - (a[0] + b[0]) / 2) + nz * (czm - (a[1] + b[1]) / 2) > 0:
            nx, nz = -nx, -nz
        # u del plano de Three: (nz, -nx) -> de izquierda a derecha mirando a la pared
        rx, rz = nz, -nx
        n = max(1, math.ceil(L / CHUNK))
        w = min(L * 0.9 / n, CHUNK)
        for k in range(n):
            t = (k + 0.5) / n
            mx, mz = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            if any(math.hypot(mx - an["x"], mz - an["z"]) < 14 for an in anchors):
                continue
            best = None
            for m in near_panos(mx, mz, 40):
                dx, dz = m["x"] - mx, m["z"] - mz
                d = math.hypot(dx, dz)
                if d < 5 or d > 40:
                    continue
                cosinc = (dx * nx + dz * nz) / d      # cámara del lado de afuera
                if cosinc < 0.38:
                    continue
                # extremos del cuadro dentro del campo de visión
                ends = [(mx + rx * w / 2 * s_, mz + rz * w / 2 * s_) for s_ in (-1, 1)]
                hd = m["heading"]
                offs = [adiff(bearing(e[0] - m["x"], e[1] - m["z"]), hd) for e in ends]
                if max(offs) > 37:
                    continue
                if seg_hit((m["x"], m["z"]), (mx + nx * 0.4, mz + nz * 0.4), bi):
                    continue
                yr = int(m["date"][:4]) if m.get("date") else 2012
                score = d / 8 + max(offs) / 15 + (1 - cosinc) * 4 - (yr - 2012) * 0.25
                if best is None or score < best[0]:
                    best = (score, m, d)
            if best:
                dist_p = math.hypot(mx - plaza["x"], mz - plaza["y"])
                cands.append({"x": mx, "z": mz, "nx": nx, "nz": nz, "w": w, "rx": rx, "rz": rz, "m": best[1], "score": best[0], "dp": dist_p})
print("fachadas de calle posibles:", len(cands))
cands.sort(key=lambda c: c["dp"])
cands = cands[: args.max_street]

PXM = 20
tiles = []
img_cache = {}
for c in cands:
    m = c["m"]
    Wt, Ht = max(16, int(c["w"] * PXM)), int((YT - YB) * PXM)
    i = (np.arange(Wt) + 0.5) / Wt - 0.5
    j = (np.arange(Ht) + 0.5) / Ht
    I, J = np.meshgrid(i, j)
    qx = c["x"] + c["rx"] * c["w"] * I
    qz = c["z"] + c["rz"] * c["w"] * I
    qy = YT - J * (YT - YB)
    th = math.radians(m["heading"])
    dx, dy, dz = qx - m["x"], qy - CAM_H, qz - m["z"]
    right = dx * math.cos(th) + dz * math.sin(th)
    fwd = dx * math.sin(th) - dz * math.cos(th)
    ph = math.radians(PITCH)
    f2 = fwd * math.cos(ph) + dy * math.sin(ph)
    u2 = dy * math.cos(ph) - fwd * math.sin(ph)
    f2 = np.maximum(f2, 0.1)
    mapx = (SIZE / 2 + F * right / f2).astype(np.float32)
    mapy = (SIZE / 2 - F * u2 / f2).astype(np.float32)
    if m["file"] not in img_cache:
        if len(img_cache) > 200:
            img_cache.clear()
        img_cache[m["file"]] = read(m["file"])
    tile = cv2.remap(img_cache[m["file"]], mapx, mapy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    tiles.append((c, tile))

# empaquetado por estantes en atlas de 2048
AT = 2048
PAD = 3
atlases, quads = [], []
cur = np.zeros((AT, AT, 3), np.uint8)
cur[:] = (200, 210, 215)
sx = sy = rowh = 0
def flush():
    global cur
    n = len(atlases)
    cv2.imwrite(os.path.join(args.out, "street", "atlas-%d.jpg" % n), cur, [cv2.IMWRITE_JPEG_QUALITY, 84])
    atlases.append({"url": "street/atlas-%d.jpg" % n, "size": AT})
    cur = np.zeros((AT, AT, 3), np.uint8)
    cur[:] = (200, 210, 215)
for c, tile in tiles:
    h, w = tile.shape[:2]
    pw, ph_ = w + 2 * PAD, h + 2 * PAD
    if sx + pw > AT:
        sx, sy, rowh = 0, sy + rowh, 0
    if sy + ph_ > AT:
        flush()
        sx = sy = rowh = 0
    pad = cv2.copyMakeBorder(tile, PAD, PAD, PAD, PAD, cv2.BORDER_REPLICATE)
    cur[sy:sy + ph_, sx:sx + pw] = pad
    quads.append({"a": len(atlases), "x": round(c["x"], 2), "z": round(c["z"], 2), "nx": round(c["nx"], 3), "nz": round(c["nz"], 3),
                  "w": round(c["w"], 2), "y0": YB, "y1": YT,
                  "u0": (sx + PAD) / AT, "u1": (sx + PAD + w) / AT, "v0": 1 - (sy + PAD + h) / AT, "v1": 1 - (sy + PAD) / AT,
                  "pano": c["m"]["pano_id"], "heading": c["m"]["heading"]})
    sx += pw
    rowh = max(rowh, ph_)
flush()
json.dump({"version": 1, "attribution": "Imágenes © Google Street View", "atlases": atlases, "quads": quads},
          open(os.path.join(args.out, "street.json"), "w"))
print("street quads:", len(quads), "atlas:", len(atlases))
