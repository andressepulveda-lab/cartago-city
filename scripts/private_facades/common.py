"""Proyección del juego (idéntica a scripts/bake_map.py) y utilidades de cámara de Street View.
Solo se usa en la máquina que tiene las imágenes; nada de esto toca imágenes del repo."""
import math

LAT0 = 4.752
M_PER_LAT = 111_132.0
M_PER_LON = 111_320.0 * math.cos(math.radians(LAT0))
MIN_LON = -75.928   # esquina noroeste del mapa
MAX_LAT = 4.764

CAM_H = 2.5          # altura aproximada de la cámara de Street View (m)
FOV = 80.0
PITCH = 5.0
SIZE = 640
F = (SIZE / 2) / math.tan(math.radians(FOV / 2))


def to_xz(lat, lon):
    return (lon - MIN_LON) * M_PER_LON, (MAX_LAT - lat) * M_PER_LAT


def to_ll(x, z):
    return MAX_LAT - z / M_PER_LAT, MIN_LON + x / M_PER_LON


def bearing(dx, dz):
    """Rumbo en grados desde el norte, horario. x es este, z es sur."""
    return math.degrees(math.atan2(dx, -dz)) % 360


def adiff(a, b):
    return abs((a - b + 180) % 360 - 180)


def project(qx, qy, qz, px, pz, heading_deg):
    """Punto del mundo (x este, y arriba, z sur) -> píxel de la imagen 640x640. None si queda detrás."""
    th = math.radians(heading_deg)
    dx, dy, dz = qx - px, qy - CAM_H, qz - pz
    right = dx * math.cos(th) + dz * math.sin(th)
    fwd = dx * math.sin(th) - dz * math.cos(th)
    ph = math.radians(PITCH)
    f2 = fwd * math.cos(ph) + dy * math.sin(ph)
    u2 = dy * math.cos(ph) - fwd * math.sin(ph)
    if f2 <= 0.1:
        return None
    return SIZE / 2 + F * right / f2, SIZE / 2 - F * u2 / f2
