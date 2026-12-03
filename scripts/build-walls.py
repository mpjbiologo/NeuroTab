#!/usr/bin/env python3
"""NeuroTab — gera os papéis de parede dos temas (0.9.4.3): assets/walls/<id>.webp (1920×1080).
Cada fundo nasce das 4 cores da paleta: degradê de base, manchas suaves de cor, uma faixa curva
e um grão leve. Determinístico (mesma paleta = mesma imagem). Uso: python3 scripts/build-walls.py"""
import json, re, subprocess, hashlib, os, sys
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# lê a lista de paletas direto de src/lib/palettes.js (fonte única)
src = open(os.path.join(ROOT, 'src/lib/palettes.js'), encoding='utf-8').read()
PAL = [(m[0], [c for c in re.findall(r"#[0-9A-Fa-f]{6}", m[2])]) for m in re.findall(r"\['(\w+)', '([^']+)', \[([^\]]+)\]", src)]
PAL += [('futurista', ['#0b0f22', '#1d2550', '#3a2d7a', '#3fd0e6']), ('sobria', ['#111216', '#1f2330', '#2c3a5c', '#5b7bd5']), ('calorosa', ['#16100c', '#3a2418', '#7a4320', '#e9a64a'])]

def rgb(h): return np.array([int(h[i:i+2], 16) for i in (1, 3, 5)], dtype=np.float32) / 255
def lum(c): return float(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2])
def rel_lum(c):
    l = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return float(0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2])
def sat(c): mx, mn = c.max(), c.min(); return 0 if mx == 0 else (mx - mn) / mx

W, H = 480, 270
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
xx /= W; yy /= H

def build(pid, hexes):
    rnd = np.random.default_rng(int(hashlib.md5(pid.encode()).hexdigest()[:8], 16))
    cols = sorted([rgb(h) for h in hexes], key=lum)
    dark = rel_lum(cols[0]) <= 0.11  # mesma regra de paletteTokens (lib/palettes.js): paleta com cor escura = fundo escuro
    a = rnd.uniform(0, np.pi * 2)
    t = np.clip(((xx - .5) * np.cos(a) + (yy - .5) * np.sin(a)) + .5, 0, 1)[..., None]
    if dark:
        base0, base1 = cols[0] * 0.55, cols[0] * 0.5 + cols[1] * 0.5
        blob_cols, blob_alpha = [cols[1], cols[2], cols[3]], (0.35, 0.6)
    else:
        base0, base1 = cols[3], cols[3] * 0.5 + cols[2] * 0.5
        blob_cols, blob_alpha = [cols[0], cols[1], cols[2]], (0.25, 0.5)
    img = base0 * (1 - t) + base1 * t
    for i in range(int(rnd.integers(3, 5))):
        cx, cy = rnd.uniform(-.1, 1.1), rnd.uniform(-.1, 1.1)
        r = rnd.uniform(.25, .6)
        c = blob_cols[i % len(blob_cols)]
        al = rnd.uniform(*blob_alpha) * (0.8 if dark and lum(c) > .6 else 1)
        d = ((xx - cx) * 1.78) ** 2 + (yy - cy) ** 2
        m = np.exp(-d / (2 * (r * .55) ** 2))[..., None] * al
        img = img * (1 - m) + c * m
    # faixa curva suave
    ph, fr, amp, y0 = rnd.uniform(0, 6.28), rnd.uniform(1.2, 2.4), rnd.uniform(.08, .16), rnd.uniform(.35, .7)
    curve = y0 + amp * np.sin(xx * fr * 3.14 + ph)
    band = np.exp(-((yy - curve) ** 2) / (2 * 0.06 ** 2))[..., None] * (0.22 if dark else 0.18)
    img = img * (1 - band) + (cols[3] if dark else cols[1]) * band
    # vinheta discreta nos escuros (o texto fica mais legível nas bordas)
    if dark:
        v = 1 - 0.35 * (((xx - .5) * 1.2) ** 2 + ((yy - .5) * 1.4) ** 2)
        img = img * np.clip(v, .55, 1)[..., None]
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).resize((1920, 1080), Image.BICUBIC).filter(ImageFilter.GaussianBlur(6))
    arr = np.asarray(im).astype(np.float32)
    arr += np.random.default_rng(7).normal(0, 2.2, arr.shape[:2])[..., None]  # grão: evita faixas no degradê
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).save(os.path.join(ROOT, 'src/assets/walls', f'{pid}.webp'), 'WEBP', quality=80, method=6)

for pid, hexes in PAL:
    build(pid, hexes)
tot = sum(os.path.getsize(os.path.join(ROOT, 'src/assets/walls', f)) for f in os.listdir(os.path.join(ROOT, 'src/assets/walls')))
print(f'{len(PAL)} fundos, {tot / 1024:.0f} KB')
