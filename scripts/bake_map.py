#!/usr/bin/env python3
"""Hornea el mapa de Cartago a partir de un extracto de OpenStreetMap.

Lee data/cartago-center.osm (descargado de la API oficial de OSM) y escribe
public/map/cartago.json, listo para el juego sin conexión.

El centro histórico tiene las calles bien dibujadas, pero casi ningún
edificio. Este script:
  1. Usa las vías reales (carreras, calles, avenida, puente).
  2. Arma las manzanas cerradas por esas vías.
  3. Les deja una acera y las convierte en edificios de relleno.
  4. Respeta parques, el río y los edificios que SÍ vienen en el mapa.
  5. Marca los lugares reconocibles y un punto de puerta al que se puede llegar.

Coordenadas de salida: metros, x hacia el este, y hacia el sur.
El origen es la esquina noroeste del extracto.
"""

from __future__ import annotations

import json
import math
import sys
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OSM_PATH = ROOT / "data" / "cartago-center.osm"
OUT_PATH = ROOT / "public" / "map" / "cartago.json"
PREVIEW_PATH = ROOT / "media" / "mapa-horneado.png"

LAT0 = 4.752
M_PER_LAT = 111_132.0
M_PER_LON = 111_320.0 * math.cos(math.radians(LAT0))

# Vías que forman manzanas. Las de servicio y las peatonales angostas
# se dibujan, pero no parten la cuadra: si no, aparecen astillas.
FACE_KINDS = {
    "motorway",
    "trunk",
    "trunk_link",
    "primary",
    "primary_link",
    "secondary",
    "secondary_link",
    "tertiary",
    "tertiary_link",
    "residential",
    "unclassified",
    "living_street",
    "pedestrian",
}
DRAW_KINDS = FACE_KINDS | {"service"}
ROAD_WIDTH = {
    "motorway": 14,
    "trunk": 14,
    "trunk_link": 10,
    "primary": 12,
    "primary_link": 9,
    "secondary": 10,
    "secondary_link": 8,
    "tertiary": 8,
    "tertiary_link": 7,
    "residential": 6.5,
    "unclassified": 6,
    "living_street": 5.5,
    "pedestrian": 8,
    "service": 3.5,
}
SKIP_KINDS = {"footway", "path", "steps", "track", "cycleway", "construction", "proposed", "corridor", "bridleway"}

CELL = 2.0  # metros por celda de colisión
SNAP = 11.0  # metros: une cruces que OSM dejó a unos metros de distancia
SIDEWALK = 8.0
MIN_BLOCK = 700.0
MAX_BLOCK = 22_000.0
BRIDGE_EXTRA = 8.0

LANDMARKS = [
    ("bolivar", "Plaza de Bolívar", "plaza-de-bolivar", ("parque bolívar", "parque bolivar")),
    ("virrey", "Casa del Virrey", "casa-del-virrey", ("casa del virrey",)),
    ("catedral", "Catedral", "catedral", ("catedral nuestra señora del carmen",)),
    ("galeria", "Galería", "galeria", ("plaza de mercado de cartago",)),
    ("puente", "Puente río La Vieja", "puente", ("puente bolívar", "puente bolivar")),
    ("coliseo", "Coliseo La Isleta", "coliseo", ("coliseo",)),
    ("alcaldia", "Alcaldía", "alcaldia", ("alcaldia municipal", "centro administrativo municipal")),
    ("isleta", "Parque La Isleta", "parque-isleta", ("parque de la isleta",)),
    ("sanjorge", "Iglesia San Jorge", "san-jorge", ("parroquia san jorge",)),
    # Pedido de Andrés a mitad del desarrollo: el centro comercial donde
    # probablemente será la charla. El edificio sí está en OpenStreetMap.
    ("santiago", "Santiago Plaza", "santiago-plaza", ("santiago plaza",)),
]


def norm(v):
    x, y = v
    L = math.hypot(x, y)
    if L < 1e-8:
        return (0.0, 0.0)
    return (x / L, y / L)


def sub(a, b):
    return (a[0] - b[0], a[1] - b[1])


def add(a, b):
    return (a[0] + b[0], a[1] + b[1])


def mul(a, s):
    return (a[0] * s, a[1] * s)


def dist(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def angle_of(dx, dy):
    return math.atan2(dy, dx)


def shoelace(pts):
    if len(pts) < 3:
        return 0.0
    a = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        a += x1 * y2 - x2 * y1
    return a / 2.0


def dedupe(pts, tol=1.2):
    if not pts:
        return []
    out = [pts[0]]
    for p in pts[1:]:
        if dist(p, out[-1]) >= tol:
            out.append(p)
    if len(out) > 2 and dist(out[0], out[-1]) < tol:
        out.pop()
    return out


def douglas(pts, eps):
    pts = dedupe(pts, 0.4)
    if len(pts) < 3:
        return pts

    def rec(a, b, acc):
        ax, ay = pts[a]
        bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        den = dx * dx + dy * dy
        best_i, best_d = None, eps
        for i in range(a + 1, b):
            px, py = pts[i]
            if den == 0:
                d = math.hypot(px - ax, py - ay)
            else:
                t = ((px - ax) * dx + (py - ay) * dy) / den
                t = max(0.0, min(1.0, t))
                d = math.hypot(px - (ax + t * dx), py - (ay + t * dy))
            if d > best_d:
                best_d = d
                best_i = i
        if best_i is None:
            return
        rec(a, best_i, acc)
        acc.append(pts[best_i])
        rec(best_i, b, acc)

    acc = [pts[0]]
    rec(0, len(pts) - 1, acc)
    acc.append(pts[-1])
    return dedupe(acc, 0.8)


def pip(poly, x, y):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def inset_polygon(poly, amount):
    """Mueve cada vértice hacia adentro siguiendo la bisectriz. El polígono va en sentido antihorario (y hacia arriba)."""
    n = len(poly)
    out = []
    for i in range(n):
        prev = poly[(i - 1) % n]
        cur = poly[i]
        nxt = poly[(i + 1) % n]
        v1 = norm(sub(cur, prev))
        v2 = norm(sub(nxt, cur))
        n1 = (-v1[1], v1[0])
        n2 = (-v2[1], v2[0])
        bis = add(n1, n2)
        bl = math.hypot(bis[0], bis[1])
        if bl < 1e-4:
            bis = n1
            bl = 1.0
        bis = (bis[0] / bl, bis[1] / bl)
        cosang = max(0.35, n1[0] * bis[0] + n1[1] * bis[1])
        miter = min(amount / cosang, amount * 2.6)
        out.append(add(cur, mul(bis, miter)))
    return out


def self_test():
    """Un cuadrado de calles debe producir una sola manzana."""
    # Se prueba la lógica de giro con un grafo mínimo, más abajo en build_faces
    # si se llama con segmentos sintéticos. Aquí solo probamos el inset.
    square = [(0, 0), (100, 0), (100, 80), (0, 80)]
    assert shoelace(square) > 0
    inner = inset_polygon(square, 8)
    assert shoelace(inner) > 0
    assert abs(shoelace(inner)) < abs(shoelace(square))
    assert all(pip(square, x, y) for x, y in inner)


class UnionFind:
    def __init__(self):
        self.p = {}

    def add(self, a):
        self.p.setdefault(a, a)

    def find(self, a):
        while self.p[a] != a:
            self.p[a] = self.p[self.p[a]]
            a = self.p[a]
        return a

    def union(self, a, b):
        self.add(a)
        self.add(b)
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.p[rb] = ra


def parse_osm(path: Path):
    root = ET.parse(path).getroot()
    nodes = {}
    for n in root.findall("node"):
        tags = {t.get("k"): t.get("v") for t in n.findall("tag")}
        nodes[n.get("id")] = (float(n.get("lat")), float(n.get("lon")), tags)
    ways = {}
    for w in root.findall("way"):
        tags = {t.get("k"): t.get("v") for t in w.findall("tag")}
        nds = [nd.get("ref") for nd in w.findall("nd")]
        ways[w.get("id")] = (tags, nds)
    rels = []
    for r in root.findall("relation"):
        tags = {t.get("k"): t.get("v") for t in r.findall("tag")}
        members = [(m.get("type"), m.get("ref"), m.get("role") or "") for m in r.findall("member")]
        rels.append((tags, members))
    bounds = root.find("bounds")
    box = (
        float(bounds.get("minlat")),
        float(bounds.get("minlon")),
        float(bounds.get("maxlat")),
        float(bounds.get("maxlon")),
    )
    return nodes, ways, rels, box


def project_factory(box):
    minlat, minlon, maxlat, maxlon = box
    height = (maxlat - minlat) * M_PER_LAT
    width = (maxlon - minlon) * M_PER_LON

    def xy_up(lat, lon):
        x = (lon - minlon) * M_PER_LON
        y = (lat - minlat) * M_PER_LAT
        return (x, y)

    def to_down(pt):
        return (pt[0], height - pt[1])

    return width, height, xy_up, to_down


def stitch_rings(ways, way_ids):
    segs = []
    for wid in way_ids:
        if wid not in ways:
            continue
        nds = ways[wid][1]
        if len(nds) >= 2:
            segs.append(list(nds))
    unused = segs
    rings = []
    while unused:
        chain = list(unused.pop(0))
        progressed = True
        while progressed and chain[0] != chain[-1]:
            progressed = False
            for i, seg in enumerate(unused):
                if seg[0] == chain[-1]:
                    chain.extend(seg[1:])
                elif seg[-1] == chain[-1]:
                    chain.extend(list(reversed(seg[:-1])))
                elif seg[-1] == chain[0]:
                    chain = seg[:-1] + chain
                elif seg[0] == chain[0]:
                    chain = list(reversed(seg[1:])) + chain
                else:
                    continue
                unused.pop(i)
                progressed = True
                break
        rings.append(chain)
    return rings


def ring_to_pts(nodes, chain, xy_up):
    pts = []
    for nid in chain:
        if nid not in nodes:
            continue
        lat, lon, _ = nodes[nid]
        pts.append(xy_up(lat, lon))
    return dedupe(pts, 1.0)


def collect_named_points(nodes, ways, rels, xy_up):
    """Devuelve listas de puntos (y-up) por nombre normalizado."""
    found = defaultdict(list)

    def add(name, pts):
        if not name or len(pts) == 0:
            return
        found[name.casefold().strip()].append(pts)

    for lat, lon, tags in nodes.values():
        add(tags.get("name"), [xy_up(lat, lon)])
    for tags, nds in ways.values():
        pts = []
        for nid in nds:
            if nid in nodes:
                lat, lon, _ = nodes[nid]
                pts.append(xy_up(lat, lon))
        add(tags.get("name"), pts)
    for tags, members in rels:
        pts = []
        for typ, ref, role in members:
            if typ == "way" and ref in ways:
                for nid in ways[ref][1]:
                    if nid in nodes:
                        lat, lon, _ = nodes[nid]
                        pts.append(xy_up(lat, lon))
            elif typ == "node" and ref in nodes:
                lat, lon, _ = nodes[ref]
                pts.append(xy_up(lat, lon))
        add(tags.get("name"), pts)
    return found


def centroid(pts):
    return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))


def match_landmark(found, needles):
    pts = []
    for key, groups in found.items():
        if any(n in key for n in needles):
            # El coliseo no debe tragarse el parque La Isleta.
            if needles == ("coliseo",) and "parque" in key:
                continue
            for g in groups:
                pts.extend(g)
    if not pts:
        return None
    return centroid(pts)


def load_roads(ways, nodes, xy_up):
    roads = []
    for tags, nds in ways.values():
        kind = tags.get("highway")
        if kind not in DRAW_KINDS:
            continue
        if tags.get("area") == "yes":
            continue
        pts = []
        raw_ids = []
        for nid in nds:
            if nid not in nodes:
                continue
            lat, lon, _ = nodes[nid]
            pts.append(xy_up(lat, lon))
            raw_ids.append(nid)
        pts = dedupe(pts, 1.0)
        if len(pts) < 2:
            continue
        length = sum(dist(a, b) for a, b in zip(pts, pts[1:]))
        if length < 8:
            continue
        roads.append(
            {
                "kind": kind,
                "name": tags.get("name") or "",
                "bridge": tags.get("bridge") in {"yes", "viaduct", "aqueduct"},
                "width": ROAD_WIDTH.get(kind, 6),
                "pts": pts,
                "length": length,
                "oneway": tags.get("oneway") in {"yes", "1"},
            }
        )
    return roads


def load_polygons(nodes, ways, rels, xy_up):
    parks = []
    water = []
    osm_buildings = []

    def push_ring(bucket, name, chain, role=""):
        pts = ring_to_pts(nodes, chain, xy_up)
        if len(pts) < 3:
            return
        area = abs(shoelace(pts))
        if area < 40:
            return
        # Normaliza a antihorario (y arriba) para el relleno.
        if shoelace(pts) < 0:
            pts = list(reversed(pts))
        bucket.append({"name": name or "", "pts": pts, "role": role, "area": area})

    for tags, nds in ways.values():
        closed = len(nds) >= 4 and nds[0] == nds[-1]
        if not closed:
            continue
        if tags.get("leisure") in {"park", "garden", "pitch"} or tags.get("landuse") in {
            "grass",
            "recreation_ground",
            "cemetery",
            "forest",
            "meadow",
        }:
            push_ring(parks, tags.get("name"), nds)
        if tags.get("natural") == "water" or tags.get("waterway") == "riverbank":
            push_ring(water, tags.get("name"), nds)
        if "building" in tags and tags.get("building") != "no":
            push_ring(osm_buildings, tags.get("name"), nds)

    for tags, members in rels:
        outers = [ref for typ, ref, role in members if typ == "way" and role in {"outer", "outline", ""}]
        inners = [ref for typ, ref, role in members if typ == "way" and role == "inner"]
        want_park = tags.get("leisure") in {"park", "garden"} or tags.get("landuse") in {
            "grass",
            "recreation_ground",
            "cemetery",
        }
        want_water = tags.get("natural") == "water" or tags.get("waterway") in {"riverbank", "river"}
        want_b = "building" in tags
        if not (want_park or want_water or want_b):
            continue
        target = parks if want_park else water if want_water else osm_buildings
        for ring in stitch_rings(ways, outers):
            push_ring(target, tags.get("name"), ring, "outer")
        # Los huecos se restan al rasterizar: se guardan en el mismo grupo con role inner
        # pero en otra lista paralela. Aquí los metemos como polígonos "hole".
        for ring in stitch_rings(ways, inners):
            pts = ring_to_pts(nodes, ring, xy_up)
            if len(pts) >= 3:
                if shoelace(pts) < 0:
                    pts = list(reversed(pts))
                target.append({"name": tags.get("name") or "", "pts": pts, "role": "inner", "area": abs(shoelace(pts))})

    return parks, water, osm_buildings


def build_intersection_graph(roads):
    """Parte las vías en tramos entre cruces y agrupa cruces cercanos."""
    usage = defaultdict(int)
    # Identidad de punto: redondeo fino para contar nodos compartidos.
    def key_of(p):
        return (round(p[0], 1), round(p[1], 1))

    road_keys = []
    for road in roads:
        if road["kind"] not in FACE_KINDS:
            road_keys.append(None)
            continue
        keys = [key_of(p) for p in road["pts"]]
        road_keys.append(keys)
        for k in keys:
            usage[k] += 1
        # Los extremos siempre son vértices.
        usage[keys[0]] += 1
        usage[keys[-1]] += 1

    # Vértices: extremos o puntos usados por más de una vía.
    vertex_pts = {}
    for road, keys in zip(roads, road_keys):
        if keys is None:
            continue
        for p, k in zip(road["pts"], keys):
            if usage[k] >= 2:
                vertex_pts.setdefault(k, p)

    # Agrupa vértices a menos de SNAP metros.
    keys = list(vertex_pts.keys())
    uf = UnionFind()
    grid = defaultdict(list)
    cell = SNAP
    for i, k in enumerate(keys):
        uf.add(i)
        gx, gy = int(vertex_pts[k][0] // cell), int(vertex_pts[k][1] // cell)
        grid[(gx, gy)].append(i)
    for i, k in enumerate(keys):
        p = vertex_pts[k]
        gx, gy = int(p[0] // cell), int(p[1] // cell)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for j in grid.get((gx + dx, gy + dy), []):
                    if j <= i:
                        continue
                    if dist(p, vertex_pts[keys[j]]) <= SNAP:
                        uf.union(i, j)

    clusters = defaultdict(list)
    for i, k in enumerate(keys):
        clusters[uf.find(i)].append(k)
    key_to_cluster = {}
    cluster_pos = {}
    for cid, members in clusters.items():
        pts = [vertex_pts[m] for m in members]
        cluster_pos[cid] = centroid(pts)
        for m in members:
            key_to_cluster[m] = cid

    # También parte un tramo si pasa cerca de un cruce que no está en la vía.
    cluster_grid = defaultdict(list)
    for cid, p in cluster_pos.items():
        cluster_grid[(int(p[0] // cell), int(p[1] // cell))].append(cid)

    segments = []  # (c0, c1, polyline y-up incluyendo extremos)

    for road, keys in zip(roads, road_keys):
        if keys is None:
            continue
        pts = road["pts"]
        # Inserta cortes donde un clúster cae junto al segmento.
        cuts = {0, len(pts) - 1}
        for i, (a, b) in enumerate(zip(pts, pts[1:])):
            mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            gx, gy = int(mid[0] // cell), int(mid[1] // cell)
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for cid in cluster_grid.get((gx + dx, gy + dy), []):
                        cp = cluster_pos[cid]
                        if _dist_to_seg(cp, a, b) <= SNAP and dist(cp, a) > SNAP and dist(cp, b) > SNAP:
                            cuts.add(i + 1)
                            # Acerca el punto de corte al clúster asignando su llave.
                            # Se hace al armar tramos, no moviendo la geometría de la vía dibujada.
                            break
        # Marca índices que ya son vértices.
        for i, k in enumerate(keys):
            if k in key_to_cluster:
                cuts.add(i)
        ordered = sorted(cuts)
        # Mapea cada índice de corte a un clúster. Si el punto no era vértice,
        # lo engancha al clúster más cercano.
        def cluster_at(i):
            k = keys[i]
            if k in key_to_cluster:
                return key_to_cluster[k]
            p = pts[i]
            best, best_d = None, 1e9
            gx, gy = int(p[0] // cell), int(p[1] // cell)
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for cid in cluster_grid.get((gx + dx, gy + dy), []):
                        d = dist(p, cluster_pos[cid])
                        if d < best_d:
                            best, best_d = cid, d
            if best is not None and best_d <= SNAP * 1.4:
                return best
            return None

        for a, b in zip(ordered, ordered[1:]):
            c0 = cluster_at(a)
            c1 = cluster_at(b)
            if c0 is None or c1 is None or c0 == c1:
                continue
            poly = pts[a : b + 1]
            if len(poly) < 2:
                continue
            # Fuerza los extremos al centro del cruce para que las manzanas cierren.
            poly = [cluster_pos[c0], *poly[1:-1], cluster_pos[c1]]
            poly = dedupe(poly, 1.0)
            if len(poly) < 2 or dist(poly[0], poly[-1]) < 6:
                continue
            segments.append((c0, c1, poly, road["bridge"]))

    return segments, cluster_pos


def _dist_to_seg(p, a, b):
    ax, ay = a
    bx, by = b
    px, py = p
    dx, dy = bx - ax, by - ay
    den = dx * dx + dy * dy
    if den == 0:
        return dist(p, a)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / den))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


class DEdge:
    __slots__ = ("to", "poly", "rev", "rev_index", "bridge")

    def __init__(self, to, poly, bridge):
        self.to = to
        self.poly = poly
        self.rev = None
        self.rev_index = 0
        self.bridge = bridge


def build_faces(segments):
    adj = defaultdict(list)
    for c0, c1, poly, bridge in segments:
        e1 = DEdge(c1, poly, bridge)
        e2 = DEdge(c0, list(reversed(poly)), bridge)
        e1.rev = e2
        e2.rev = e1
        adj[c0].append(e1)
        adj[c1].append(e2)

    for v, edges in adj.items():
        edges.sort(key=lambda e: angle_of(e.poly[1][0] - e.poly[0][0], e.poly[1][1] - e.poly[0][1]))
    for v, edges in adj.items():
        for i, e in enumerate(edges):
            e.rev_index = adj[e.to].index(e.rev)

    used = set()
    faces = []

    for start_v, edges in adj.items():
        for start_i in range(len(edges)):
            if (start_v, start_i) in used:
                continue
            pts = []
            v, i = start_v, start_i
            guard = 0
            closed = False
            bridged = False
            while guard < 6000:
                guard += 1
                if (v, i) in used and not (v == start_v and i == start_i and guard > 1):
                    break
                used.add((v, i))
                e = adj[v][i]
                if e.bridge:
                    bridged = True
                pts.extend(e.poly[:-1])
                nv = e.to
                ni = (e.rev_index - 1) % len(adj[nv])
                v, i = nv, ni
                if (v, i) == (start_v, start_i):
                    closed = True
                    break
            if not closed or len(pts) < 3:
                continue
            pts = dedupe(pts, 1.5)
            if len(pts) < 3:
                continue
            area = shoelace(pts)
            if area <= MIN_BLOCK or area > MAX_BLOCK:
                continue
            faces.append({"pts": pts, "area": area, "bridge": bridged})
    return faces


def point_in_any(polys, x, y):
    for poly in polys:
        if pip(poly["pts"], x, y):
            # Los huecos (inner) se ignoran aquí: el centro del parque igual cae en el outer.
            if poly.get("role") == "inner":
                continue
            return True
    return False


def filter_blocks(faces, parks, water, osm_buildings):
    blocks = []
    for face in faces:
        c = centroid(face["pts"])
        if point_in_any(parks, c[0], c[1]) or point_in_any(water, c[0], c[1]):
            continue
        # Si el parque cae dentro de la manzana, no la tapamos (es la plaza).
        skip = False
        for park in parks:
            if park.get("role") == "inner":
                continue
            pc = centroid(park["pts"])
            if pip(face["pts"], pc[0], pc[1]) and park["area"] > face["area"] * 0.35:
                skip = True
                break
        if skip:
            continue
        simple = douglas(face["pts"], 2.2)
        if len(simple) < 3 or shoelace(simple) <= 0:
            continue
        inner = inset_polygon(simple, SIDEWALK)
        inner = dedupe(inner, 1.0)
        if len(inner) < 3 or shoelace(inner) < MIN_BLOCK * 0.35:
            continue
        if any(not pip(simple, x, y) for x, y in inner):
            inner = inset_polygon(simple, SIDEWALK * 0.65)
            inner = dedupe(inner, 1.0)
            if len(inner) < 3 or shoelace(inner) <= 0:
                continue
            if any(not pip(simple, x, y) for x, y in inner):
                continue
        # Si ya hay un edificio de OSM ocupando el centro, se respeta el real.
        ic = centroid(inner)
        if point_in_any(osm_buildings, ic[0], ic[1]):
            continue
        blocks.append({"pts": inner, "area": shoelace(inner)})
    return blocks


def rasterize(width, height, buildings, water, roads):
    W = int(math.ceil(width / CELL)) + 1
    H = int(math.ceil(height / CELL)) + 1
    grid = np.zeros((H, W), dtype=np.uint8)

    def fill(poly_down, value):
        if len(poly_down) < 3:
            return
        xs = [p[0] / CELL for p in poly_down]
        ys = [p[1] / CELL for p in poly_down]
        miny = max(0, int(math.floor(min(ys))))
        maxy = min(H - 1, int(math.ceil(max(ys))))
        n = len(poly_down)
        for y in range(miny, maxy + 1):
            yscan = y + 0.5
            ints = []
            for i in range(n):
                x1, y1 = xs[i], ys[i]
                x2, y2 = xs[(i + 1) % n], ys[(i + 1) % n]
                if (y1 <= yscan < y2) or (y2 <= yscan < y1):
                    t = (yscan - y1) / (y2 - y1)
                    ints.append(x1 + t * (x2 - x1))
            ints.sort()
            for a, b in zip(ints[0::2], ints[1::2]):
                xa = max(0, int(math.ceil(a)))
                xb = min(W - 1, int(math.floor(b)))
                if xb >= xa:
                    grid[y, xa : xb + 1] = value

    for b in buildings:
        fill(b, 1)
    for w in water:
        if w.get("role") == "inner":
            continue
        fill(w["pts_down"], 1)
    for w in water:
        if w.get("role") == "inner":
            fill(w["pts_down"], 0)

    def carve(pts, radius):
        if len(pts) < 2:
            return
        r = max(1, int(radius / CELL))
        r2 = r * r
        for a, b in zip(pts, pts[1:]):
            length = dist(a, b)
            steps = max(1, int(length / (CELL * 0.7)))
            for s in range(steps + 1):
                t = s / steps
                x = a[0] + (b[0] - a[0]) * t
                y = a[1] + (b[1] - a[1]) * t
                cx, cy = int(x / CELL), int(y / CELL)
                for yy in range(cy - r, cy + r + 1):
                    if yy < 0 or yy >= H:
                        continue
                    for xx in range(cx - r, cx + r + 1):
                        if xx < 0 or xx >= W:
                            continue
                        if (xx - cx) ** 2 + (yy - cy) ** 2 <= r2:
                            grid[yy, xx] = 0

    for road in roads:
        if not road["bridge"]:
            continue
        carve(road["pts_down"], road["width"] * 0.5 + BRIDGE_EXTRA)

    return grid, W, H


def nearest_open(grid, W, H, x, y, max_m=50):
    cx, cy = int(x / CELL), int(y / CELL)
    if 0 <= cx < W and 0 <= cy < H and grid[cy, cx] == 0:
        return (x, y)
    max_c = int(max_m / CELL)
    for rad in range(1, max_c + 1):
        for dy in range(-rad, rad + 1):
            for dx in range(-rad, rad + 1):
                if max(abs(dx), abs(dy)) != rad:
                    continue
                xx, yy = cx + dx, cy + dy
                if 0 <= xx < W and 0 <= yy < H and grid[yy, xx] == 0:
                    return ((xx + 0.5) * CELL, (yy + 0.5) * CELL)
    return (x, y)


def nearest_road_angle(roads_down, x, y):
    best = 1e9
    ang = 0.0
    for road in roads_down:
        pts = road["pts_down"]
        for a, b in zip(pts, pts[1:]):
            d = _dist_to_seg((x, y), a, b)
            if d < best:
                best = d
                ang = math.atan2(b[1] - a[1], b[0] - a[0])
    return ang


def pack_bits(grid):
    flat = grid.reshape(-1)
    packed = np.packbits(flat)
    return packed.tobytes()


def rle_bytes(grid):
    """RLE de valores 0/1: pares (valor, longitud) en uint8 + uint16 le."""
    flat = grid.reshape(-1)
    out = bytearray()
    if flat.size == 0:
        return bytes(out)
    cur = int(flat[0])
    run = 1
    for v in flat[1:]:
        v = int(v)
        if v == cur and run < 65535:
            run += 1
        else:
            out.append(cur)
            out.append(run & 255)
            out.append((run >> 8) & 255)
            cur = v
            run = 1
    out.append(cur)
    out.append(run & 255)
    out.append((run >> 8) & 255)
    return bytes(out)


def b64(data: bytes) -> str:
    import base64

    return base64.b64encode(data).decode("ascii")


def down_pts(pts, height):
    return [(p[0], height - p[1]) for p in pts]


def round_pts(pts):
    return [[round(p[0], 1), round(p[1], 1)] for p in pts]


def pathfind(segments, cluster_pos, start, goal):
    """A* sobre los cruces. start/goal son puntos y-up."""
    if not cluster_pos:
        return []
    def nearest(p):
        best, bd = None, 1e18
        for cid, c in cluster_pos.items():
            d = dist(p, c)
            if d < bd:
                best, bd = cid, d
        return best

    s = nearest(start)
    g = nearest(goal)
    if s is None or g is None:
        return []
    graph = defaultdict(list)
    for c0, c1, poly, _bridge in segments:
        length = sum(dist(a, b) for a, b in zip(poly, poly[1:]))
        graph[c0].append((c1, length, poly))
        graph[c1].append((c0, length, list(reversed(poly))))

    import heapq

    openh = [(0.0, s)]
    came = {}
    gscore = {s: 0.0}
    while openh:
        _, cur = heapq.heappop(openh)
        if cur == g:
            break
        for nxt, length, poly in graph[cur]:
            ng = gscore[cur] + length
            if ng < gscore.get(nxt, 1e18):
                gscore[nxt] = ng
                came[nxt] = (cur, poly)
                f = ng + dist(cluster_pos[nxt], cluster_pos[g])
                heapq.heappush(openh, (f, nxt))
    if g not in came and s != g:
        return []
    # Reconstruye
    chain = []
    cur = g
    polys = []
    while cur != s:
        prev, poly = came[cur]
        polys.append(poly)
        cur = prev
    polys.reverse()
    for poly in polys:
        if not chain:
            chain.extend(poly)
        else:
            chain.extend(poly[1:])
    return chain


def main():
    self_test()
    print("Leyendo", OSM_PATH)
    nodes, ways, rels, box = parse_osm(OSM_PATH)
    width, height, xy_up, _to_down = project_factory(box)
    print(f"Mapa {width:.0f} m × {height:.0f} m")

    roads = load_roads(ways, nodes, xy_up)
    parks, water, osm_buildings = load_polygons(nodes, ways, rels, xy_up)
    print(f"Vías {len(roads)}  parques {len(parks)}  agua {len(water)}  edificios OSM {len(osm_buildings)}")

    segments, cluster_pos = build_intersection_graph(roads)
    print(f"Tramos entre cruces: {len(segments)}  cruces: {len(cluster_pos)}")
    faces = build_faces(segments)
    print(f"Manzanas candidatas: {len(faces)}")
    blocks = filter_blocks(faces, parks, water, osm_buildings)
    print(f"Manzanas de relleno: {len(blocks)}")

    # Pasa todo a y-abajo para el juego.
    for road in roads:
        road["pts_down"] = down_pts(road["pts"], height)
    for group in (parks, water, osm_buildings):
        for item in group:
            item["pts_down"] = down_pts(item["pts"], height)
    for block in blocks:
        block["pts_down"] = down_pts(block["pts"], height)

    building_polys_down = [b["pts_down"] for b in blocks] + [
        b["pts_down"] for b in osm_buildings if b.get("role") != "inner"
    ]
    grid, GW, GH = rasterize(width, height, building_polys_down, water, roads)
    blocked = int(grid.sum())
    print(f"Colisión {GW}×{GH}  celdas bloqueadas {blocked}")

    found = collect_named_points(nodes, ways, rels, xy_up)
    landmarks = []
    by_id = {}
    for lid, label, facade, needles in LANDMARKS:
        c = match_landmark(found, needles)
        if c is None:
            print("FALTA HITO", lid, needles)
            continue
        dx, dy = c[0], height - c[1]
        door = nearest_open(grid, GW, GH, dx, dy, 70)
        # Si el punto cae dentro de un edificio, la puerta queda en la acera
        # y un paso más afuera, para poder caminar la fachada y entrar.
        cx, cy = int(dx / CELL), int(dy / CELL)
        inside = 0 <= cx < GW and 0 <= cy < GH and grid[cy, cx] == 1
        if inside:
            vx, vy = door[0] - dx, door[1] - dy
            mag = math.hypot(vx, vy) or 1.0
            door = nearest_open(grid, GW, GH, door[0] + vx / mag * 5.0, door[1] + vy / mag * 5.0, 12)
        landmarks.append(
            {
                "id": lid,
                "name": label,
                "facade": facade,
                "x": round(dx, 1),
                "y": round(dy, 1),
                "doorX": round(door[0], 1),
                "doorY": round(door[1], 1),
            }
        )
        by_id[lid] = (c[0], c[1], door)
        print(f"  hito {label}: ({dx:.0f},{dy:.0f}) puerta ({door[0]:.0f},{door[1]:.0f})")

    # Vehículos parqueados junto a la puerta, con el ángulo de la calle.
    parking = []
    offsets = {
        "bolivar": [("moto", 16, 1.2), ("car", -18, -1.4)],
        "galeria": [("moto", 14, 1.0)],
        "alcaldia": [("car", 16, -1.1)],
        "puente": [("moto", 18, 1.3)],
        "isleta": [("moto", -14, 0.8)],
        "santiago": [("car", 22, 1.4), ("moto", -20, -1.2)],
    }
    for lid, spots in offsets.items():
        if lid not in by_id:
            continue
        door = (landmarks[[l["id"] for l in landmarks].index(lid)]["doorX"], landmarks[[l["id"] for l in landmarks].index(lid)]["doorY"])
        ang = nearest_road_angle(roads, door[0], door[1])
        for kind, along, side in spots:
            px = door[0] + math.cos(ang) * along + math.cos(ang + math.pi / 2) * side * 5
            py = door[1] + math.sin(ang) * along + math.sin(ang + math.pi / 2) * side * 5
            px, py = nearest_open(grid, GW, GH, px, py, 18)
            parking.append({"kind": kind, "x": round(px, 1), "y": round(py, 1), "angle": round(ang, 3), "near": lid})

    # Rutas para las misiones largas.
    def route(a_id, b_id):
        if a_id not in by_id or b_id not in by_id:
            return []
        path_up = pathfind(segments, cluster_pos, by_id[a_id][:2], by_id[b_id][:2])
        return down_pts(path_up, height)

    race = route("bolivar", "puente")
    to_market = route("bolivar", "galeria")
    to_hide = route("puente", "isleta")
    print(f"Ruta carrera: {len(race)} pts  { _poly_len(race):.0f} m")
    print(f"Ruta galería: {len(to_market)} pts  {_poly_len(to_market):.0f} m")
    print(f"Ruta al parque: {len(to_hide)} pts  {_poly_len(to_hide):.0f} m")

    checkpoint = None
    if len(to_hide) >= 2:
        checkpoint = _point_along(to_hide, 0.28)
        checkpoint["angle"] = round(nearest_road_angle(roads, checkpoint["x"], checkpoint["y"]), 3)

    # Nombres de calles: un letrero por nombre, el tramo más cercano a la plaza.
    labels = []
    if "bolivar" in by_id:
        bx, by_ = by_id["bolivar"][0], height - by_id["bolivar"][1]
        best_for = {}
        for road in roads:
            name = road["name"]
            if not name:
                continue
            if road["kind"] not in {"secondary", "tertiary", "trunk", "primary", "residential", "pedestrian"}:
                continue
            if not any(name.lower().startswith(p) for p in ("calle", "carrera", "avenida", "vía", "via")):
                continue
            mid = road["pts_down"][len(road["pts_down"]) // 2]
            d = dist(mid, (bx, by_))
            # Prefiere el letrero que queda cerca del centro, para la charla.
            if name not in best_for or d < best_for[name][0]:
                best_for[name] = (d, mid, road["kind"])
        for name, (d, mid, kind) in best_for.items():
            if d > 900 and kind == "residential":
                continue
            if d > 1600:
                continue
            labels.append({"name": name, "x": round(mid[0], 1), "y": round(mid[1], 1), "kind": kind})

    def export_polys(items, generated=False):
        out = []
        for item in items:
            pts = item["pts_down"] if "pts_down" in item else item
            if isinstance(item, dict) and item.get("role") == "inner":
                continue
            simp = douglas(pts, 2.0)
            if len(simp) < 3:
                continue
            rec = {"p": round_pts(simp)}
            if isinstance(item, dict) and item.get("name"):
                rec["name"] = item["name"]
            if generated:
                rec["generated"] = True
            out.append(rec)
        return out

    road_out = []
    for road in roads:
        simp = douglas(road["pts_down"], 2.0)
        if len(simp) < 2:
            continue
        rec = {"k": road["kind"], "w": road["width"], "p": round_pts(simp)}
        if road["name"]:
            rec["n"] = road["name"]
        if road["bridge"]:
            rec["bridge"] = True
        road_out.append(rec)

    collision_rle = rle_bytes(grid)
    payload = {
        "city": "Cartago, Valle del Cauca, Colombia",
        "attribution": "© OpenStreetMap contributors",
        "license": "ODbL-1.0",
        "licenseUrl": "https://www.openstreetmap.org/copyright",
        "source": "https://api.openstreetmap.org/api/0.6/map?bbox=-75.928,4.740,-75.898,4.764",
        "fetched": "2026-12-11",
        "note": "Calles, río, parques y lugares salen de OpenStreetMap. Las manzanas marcadas generated:true son relleno, porque el centro casi no tiene edificios dibujados en OSM.",
        "width": round(width, 1),
        "height": round(height, 1),
        "origin": {"lat": box[2], "lon": box[1], "note": "esquina noroeste; x al este, y al sur"},
        "roads": road_out,
        "buildings": export_polys(osm_buildings) + export_polys(blocks, generated=True),
        "parks": export_polys(parks),
        "water": export_polys(water),
        "landmarks": landmarks,
        "parking": parking,
        "labels": labels,
        "routes": {
            "race": round_pts(douglas(race, 4)) if race else [],
            "toMarket": round_pts(douglas(to_market, 4)) if to_market else [],
            "toHide": round_pts(douglas(to_hide, 4)) if to_hide else [],
        },
        "checkpoint": checkpoint,
        "collision": {
            "cell": CELL,
            "width": GW,
            "height": GH,
            "rle": b64(collision_rle),
        },
        "counts": {
            "roads": len(road_out),
            "osmBuildings": len(osm_buildings),
            "generatedBlocks": len(blocks),
            "parks": len([p for p in parks if p.get("role") != "inner"]),
            "landmarks": len(landmarks),
        },
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    OUT_PATH.write_text(text, encoding="utf-8")
    print(f"Escribió {OUT_PATH} ({len(text)/1024:.0f} KB)")

    write_preview(payload, PREVIEW_PATH)
    missing = [lid for lid, *_ in LANDMARKS if lid not in by_id]
    if missing or not race or not to_market or checkpoint is None:
        print("ERROR: faltan hitos o rutas", missing)
        sys.exit(1)


def _poly_len(pts):
    if len(pts) < 2:
        return 0
    return sum(dist(a, b) for a, b in zip(pts, pts[1:]))


def _point_along(pts, t):
    total = _poly_len(pts)
    want = total * t
    run = 0.0
    for a, b in zip(pts, pts[1:]):
        d = dist(a, b)
        if run + d >= want:
            u = (want - run) / d if d else 0
            return {"x": round(a[0] + (b[0] - a[0]) * u, 1), "y": round(a[1] + (b[1] - a[1]) * u, 1)}
        run += d
    return {"x": round(pts[-1][0], 1), "y": round(pts[-1][1], 1)}


def write_preview(payload, path: Path):
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        print("Sin Pillow, no hay vista previa")
        return
    W, H = 1400, int(1400 * payload["height"] / payload["width"])
    sx = W / payload["width"]
    sy = H / payload["height"]
    im = Image.new("RGB", (W, H), (214, 196, 160))
    dr = ImageDraw.Draw(im)

    def conv(pts):
        return [(p[0] * sx, p[1] * sy) for p in pts]

    for park in payload["parks"]:
        if len(park["p"]) >= 3:
            dr.polygon(conv(park["p"]), fill=(92, 148, 78))
    for water in payload["water"]:
        if len(water["p"]) >= 3:
            dr.polygon(conv(water["p"]), fill=(58, 132, 168))
    for road in payload["roads"]:
        pts = conv(road["p"])
        width = max(1, int(road["w"] * sx * 0.5))
        dr.line(pts, fill=(70, 74, 82), width=width)
    for b in payload["buildings"]:
        if len(b["p"]) >= 3:
            color = (196, 122, 86) if b.get("generated") else (232, 214, 180)
            dr.polygon(conv(b["p"]), fill=color)
    for lm in payload["landmarks"]:
        x, y = lm["x"] * sx, lm["y"] * sy
        dr.ellipse((x - 6, y - 6, x + 6, y + 6), fill=(180, 40, 40))
        dr.text((x + 8, y - 6), lm["name"], fill=(40, 20, 20))
    if payload["routes"]["race"]:
        dr.line(conv(payload["routes"]["race"]), fill=(220, 180, 40), width=2)
    if payload.get("checkpoint"):
        c = payload["checkpoint"]
        dr.ellipse((c["x"] * sx - 5, c["y"] * sy - 5, c["x"] * sx + 5, c["y"] * sy + 5), fill=(240, 220, 40))
    im.save(path)
    print("Vista previa", path, im.size)


if __name__ == "__main__":
    main()
