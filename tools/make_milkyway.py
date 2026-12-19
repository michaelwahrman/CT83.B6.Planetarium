# © 2026 Michael Wahrman. All rights reserved.
# Disclaimer: These mini-applications are sketches, not final or well-tested code. They are intended to be finger exercises to judge the utility of AI coding for a variety of real-time and/or animated applications. Because some of them are at least somewhat entertaining, I make them available in order to increase the perceived well-being of my fellow biped mammals. Use with caution. Remember that you get what you pay for, generally speaking. No fitness for purpose is implied. Comments, hopefully complements, can be sent to michael.wahrman@gmail.com. Tips are gratefully accepted.
"""CT83.A5: make the dome's Milky Way from ESO's panorama eso0932a (credit ESO/S. Brunier, CC BY 4.0).
Changes made (CC BY asks that they be stated): point stars and the planets caught in the photo removed (each masked pixel is filled
smoothly from its unmasked surroundings), the dark-sky level subtracted, the brightest parts gently compressed, resampled to
4096 x 2048, saved as JPEG and embedded as assets/milkyway_eso0932a.js. The Zeiss's own catalogue stars are drawn separately.
Run: python tools/make_milkyway.py"""
import base64, io, numpy as np
from PIL import Image
from scipy import ndimage
SRC = 'research/2026-12-03_eso_milky-way-panorama/eso0932a_large.jpg'
a = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32)
def fill(img, mask, sigma):      # normalized convolution: a smooth fill of the masked pixels from their surroundings
    keep = (~mask).astype(np.float32); out = img.copy()
    wk = ndimage.gaussian_filter(keep, sigma) + 1e-6
    for c in range(3):
        f = ndimage.gaussian_filter(img[:, :, c] * keep, sigma) / wk
        out[:, :, c] = np.where(mask, f, img[:, :, c])
    return out
lum = a.mean(2)
m1 = ndimage.binary_dilation((lum - ndimage.median_filter(lum, size=9)) > 14, iterations=2)       # point stars
out = fill(a, m1, 3.0)
l2 = out.mean(2)
m2 = ndimage.binary_dilation((l2 - ndimage.median_filter(l2, size=41)) > 30, iterations=10)    # planets, bright-star halos
out = fill(out, m2, 12.0)
lab, n2 = ndimage.label(m2)
sky = np.percentile(out.mean(2), 20)
out = np.clip(out - sky, 0, None); top = np.percentile(out.mean(2), 99.9)
x = out / top; out = 255 * x / (1 + 0.6 * x)                                                     # soft knee for the bright core
img = Image.fromarray(np.clip(out * 1.6, 0, 255).astype(np.uint8)).resize((4096, 2048), Image.LANCZOS)
img.save('assets/milkyway_eso0932a.jpg', quality=88)
b = io.BytesIO(); img.save(b, 'JPEG', quality=88)
open('assets/milkyway_eso0932a.js', 'w').write('/* CT83.A5: the Milky Way from "The Milky Way panorama", ESO/S. Brunier, https://www.eso.org/public/images/eso0932a/ , CC BY 4.0.\n'
  ' * Modified: point stars and planets removed, dark sky subtracted, bright core compressed, resampled to 4096x2048 (tools/make_milkyway.py).\n'
  ' * Equirectangular, galactic coordinates: centre = galactic centre, longitude increasing to the left, north galactic pole at the top. */\n'
  'window.CT83_MILKYWAY = "data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode() + '";\n')
print('point-star mask %.3f of pixels; %d compact sources filled; sky level %.1f' % (m1.mean(), n2, sky))
