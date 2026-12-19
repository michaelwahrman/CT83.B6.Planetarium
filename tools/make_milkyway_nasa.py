# © 2026 Michael Wahrman. All rights reserved.
# Disclaimer: These mini-applications are sketches, not final or well-tested code. They are intended to be finger exercises to judge the utility of AI coding for a variety of real-time and/or animated applications. Because some of them are at least somewhat entertaining, I make them available in order to increase the perceived well-being of my fellow biped mammals. Use with caution. Remember that you get what you pay for, generally speaking. No fitness for purpose is implied. Comments, hopefully complements, can be sent to michael.wahrman@gmail.com. Tips are gratefully accepted.
"""CT83.B1 (item 88): the Earth-mode Milky Way from NASA's Deep Star Maps 2020 (NASA/Goddard Scientific Visualization Studio,
Ernie Wright; https://science.nasa.gov/svs/deep-star-maps-2020), file milkyway_2020_8k.exr (8192 x 4096, linear HDR).
The source is plate carree in celestial coordinates (ICRF/J2000 RA/Dec; RA 0h at the centre, RA increasing to the left, north up).
The dome's photo hook (from A5) wants galactic coordinates (centre = galactic centre, longitude increasing to the left, north galactic
pole at the top), so every output pixel's (l, b) is turned into (RA, Dec) with the IAU J2000 galactic rotation and the source is
sampled there (bilinear). Tone: the faint glow away from the band (60th percentile) subtracted (a liberty), linear values divided by their 99.9th percentile, the same soft knee as A5's ESO picture
(x / (1 + 0.6 x)), stored as sRGB JPEG 8192 x 4096 and embedded as assets/milkyway_nasa_svs.js.
Run (WSL, needs OpenEXR, numpy, scipy, Pillow): python3 tools/make_milkyway_nasa.py <path to milkyway_2020_8k.exr>"""
import sys, base64, io, numpy as np, OpenEXR, Imath
from scipy import ndimage
from PIL import Image

src = sys.argv[1]
f = OpenEXR.InputFile(src)
dw = f.header()['dataWindow']; W, H = dw.max.x - dw.min.x + 1, dw.max.y - dw.min.y + 1
FT = Imath.PixelType(Imath.PixelType.FLOAT)
chans = [np.frombuffer(f.channel(c, FT), np.float32).reshape(H, W) for c in 'RGB']
print('source', W, H, 'channels', list(f.header()['channels'].keys()))

OW, OH = 8192, 4096
# galactic -> equatorial: e = M^T g, M = the J2000 equatorial-to-galactic matrix (Hipparcos introduction, vol. 1, sect. 1.5.3)
M = np.array([[-0.0548755604, -0.8734370902, -0.4838350155],
              [ 0.4941094279, -0.4448296300,  0.7469822445],
              [-0.8676661490, -0.1980763734,  0.4559837762]])
u = (np.arange(OW) + 0.5) / OW; v = (np.arange(OH) + 0.5) / OH
l = (0.5 - u) * 2 * np.pi                      # longitude increasing to the left, l = 0 at the centre
b = (0.5 - v) * np.pi                          # north galactic pole at the top
L, B = np.meshgrid(l, b)
g = np.stack([np.cos(B) * np.cos(L), np.cos(B) * np.sin(L), np.sin(B)])
e = np.einsum('ji,jhw->ihw', M, g)             # M^T g
ra = np.mod(np.arctan2(e[1], e[0]), 2 * np.pi); dec = np.arcsin(np.clip(e[2], -1, 1))
# source pixel: RA 0h at the centre, increasing to the left; Dec +90 at the top
x = np.mod(0.5 - ra / (2 * np.pi), 1.0) * W - 0.5
y = (0.5 - dec / np.pi) * H - 0.5
out = np.stack([ndimage.map_coordinates(c, [y, x], order=1, mode='grid-wrap') for c in chans], -1)
out = np.clip(out, 0, None)
sky = np.percentile(out.mean(2), 60)           # B1: the level of the faint glow away from the band (60th percentile), subtracted so only the band shows (a liberty; A5 used the 20th for ESO)
out = np.clip(out - sky, 0, None)
print('dark-sky level subtracted (linear) %.4g' % sky)
top =np.percentile(out.mean(2), 99.9)
xk = out / top; lin = xk / (1 + 0.6 * xk)
srgb = np.where(lin <= 0.0031308, 12.92 * lin, 1.055 * np.power(np.clip(lin, 0, None), 1 / 2.4) - 0.055)
img = Image.fromarray(np.clip(srgb * 255 + 0.5, 0, 255).astype(np.uint8))
img.save('assets/milkyway_nasa_svs.jpg', quality=90)
bb = io.BytesIO(); img.save(bb, 'JPEG', quality=90)
open('assets/milkyway_nasa_svs.js', 'w').write('/* CT83.B1 (item 88): the Earth-mode Milky Way from NASA Deep Star Maps 2020, milkyway_2020_8k.exr,\n'
  ' * NASA/Goddard Space Flight Center Scientific Visualization Studio (Ernie Wright), https://science.nasa.gov/svs/deep-star-maps-2020\n'
  ' * Modified: reprojected from celestial to galactic coordinates, dark-sky level subtracted, tone-mapped, 8192x4096 JPEG (tools/make_milkyway_nasa.py).\n'
  ' * Equirectangular, galactic: centre = galactic centre, longitude increasing to the left, north galactic pole at the top. */\n'
  'window.CT83_MILKYWAY = "data:image/jpeg;base64,' + base64.b64encode(bb.getvalue()).decode() + '";\n')
# checks: the galactic centre must land at RA 266.40, Dec -28.94 (J2000); the north galactic pole at RA 192.86, Dec +27.13
def radec(lg, bg):
    gv = np.array([np.cos(bg) * np.cos(lg), np.cos(bg) * np.sin(lg), np.sin(bg)]); ev = M.T @ gv
    return np.degrees(np.mod(np.arctan2(ev[1], ev[0]), 2 * np.pi)), np.degrees(np.arcsin(ev[2]))
print('galactic centre -> RA %.2f Dec %.2f (expect 266.40, -28.94)' % radec(0.0, 0.0))
print('north galactic pole -> RA %.2f Dec %.2f (expect 192.86, +27.13)' % radec(0.0, np.pi / 2))
print('99.9th percentile (linear) %.4g; mean brightness: band |b|<5 deg %.3f, |b|>60 deg %.3f' % (top, lin[np.abs(B) < np.radians(5)].mean(), lin[np.abs(B) > np.radians(60)].mean()))
