#!/usr/bin/env python3
# Генератор иконки NNM RSS: оранжевый скруглённый квадрат (#c2410c — акцент
# сервиса nnm-rss), белый знак RSS — точка и две дуги. Чистый stdlib
# (zlib+struct), без Pillow. Формы заданы знаковыми расстояниями, поэтому
# каждый размер рендерится из геометрии, а не масштабируется из растра.
# Запуск в контейнере (хост не пачкаем):
#   docker run --rm --user "$(id -u):$(id -g)" -e PYTHONDONTWRITEBYTECODE=1 \
#     -v "$PWD/nnm-rss-ext":/src -w /src python:3.12-alpine python gen_icon.py
import math
import os
import struct
import zlib

SIZES = (16, 32, 48, 128, 256, 512)
BG = (0xC2, 0x41, 0x0C, 255)
FG = (255, 255, 255, 255)

RADIUS = 0.225             # угол квадрата, в долях стороны (стиль иконок macOS)
CENTER = (0.315, 0.685)    # точка знака — в левом нижнем углу
DOT = 0.070
ARCS = (0.175, 0.385)      # радиусы дуг
THICK = 0.095              # толщина дуги
SS = 4                     # суперсэмплинг маленьких размеров (SS×SS точек на пиксель)


def sd_rect(u, v):
    """Знаковое расстояние до скруглённого квадрата во весь холст."""
    qx = abs(u - 0.5) - (0.5 - RADIUS)
    qy = abs(v - 0.5) - (0.5 - RADIUS)
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - RADIUS


def sd_glyph(u, v):
    """Знаковое расстояние до знака RSS: точка + две четверти-дуги с круглыми концами."""
    cx, cy = CENTER
    dx, dy = u - cx, v - cy
    d = math.hypot(dx, dy)

    def arc(r):
        if dx >= 0 and dy <= 0:  # сектор «вверх и вправо» от точки — сама дуга
            return abs(d - r) - THICK / 2
        # вне сектора — расстояние до ближайшего конца дуги (круглый кап)
        return min(math.hypot(dx, dy + r), math.hypot(dx - r, dy)) - THICK / 2

    return min(d - DOT, arc(ARCS[0]), arc(ARCS[1]))


def coverage(sd, size):
    """Покрытие 0..1 по знаковому расстоянию (расстояние — в долях стороны)."""
    return max(0.0, min(1.0, 0.5 - sd * size))


def sample(u, v, size):
    a = coverage(sd_rect(u, v), size)
    if a <= 0.0:
        return (0, 0, 0, 0)
    g = coverage(sd_glyph(u, v), size)
    return tuple(int(FG[i] * g + BG[i] * (1 - g)) for i in range(3)) + (a * 255,)


def pixel(x, y, size):
    """Цвет пикселя (x, y): SS×SS точек внутри пикселя, каждая — в долях стороны."""
    n = SS if size <= 64 else 1
    acc = [0.0, 0.0, 0.0, 0.0]
    for sy in range(n):
        for sx in range(n):
            px = sample((x + (sx + 0.5) / n) / size, (y + (sy + 0.5) / n) / size, size)
            for i in range(4):
                acc[i] += px[i]
    return tuple(int(round(a / (n * n))) for a in acc)


def write_png(path, size):
    rows = bytearray()
    for y in range(size):
        rows.append(0)  # фильтр None
        for x in range(size):
            rows.extend(pixel(x, y, size))

    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))

    png = (b"\x89PNG\r\n\x1a\n"
           + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(bytes(rows), 9))
           + chunk(b"IEND", b""))
    with open(path, "wb") as f:
        f.write(png)


here = os.path.dirname(os.path.abspath(__file__))
os.makedirs(os.path.join(here, "icons"), exist_ok=True)
for s in SIZES:
    write_png(os.path.join(here, "icons", "icon%d.png" % s), s)
    print("icons/icon%d.png" % s)
