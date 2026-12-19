#!/usr/bin/env python3
# © 2026 Michael Wahrman. All rights reserved.
# Disclaimer: These mini-applications are sketches, not final or well-tested code. They are intended to be finger exercises to judge the utility of AI coding for a variety of real-time and/or animated applications. Because some of them are at least somewhat entertaining, I make them available in order to increase the perceived well-being of my fellow biped mammals. Use with caution. Remember that you get what you pay for, generally speaking. No fitness for purpose is implied. Comments, hopefully complements, can be sent to michael.wahrman@gmail.com. Tips are gratefully accepted.
"""Build data/stars.js from the Yale Bright Star Catalogue, 5th ed. (research/2026-12-02_bsc5_yale-bright-star-catalogue/bsc5.dat.gz).
Each star: J2000 unit vector (x toward RA 0h, z toward the north celestial pole, y toward RA 6h), V magnitude, B-V.
Byte columns from the catalogue ReadMe (research/2026-12-02_bsc5_yale-bright-star-catalogue/bsc5.readme.txt). Usage: python3 tools/make_stars.py
(c) 2026 Michael Wahrman. All rights reserved.
"""
import gzip, math, os, json
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
rows, names = [], {}
with gzip.open(os.path.join(ROOT, 'research', '2026-12-02_bsc5_yale-bright-star-catalogue', 'bsc5.dat.gz'), 'rt', encoding='latin-1') as f:
    for line in f:
        line = line.rstrip('\n').ljust(200)
        hr = int(line[0:4]); ras = line[79:83].strip(); vm = line[102:107].strip()
        if not ras or not vm: continue          # 14 entries (novae, non-stellar) have no position
        ra = (int(line[75:77]) + int(line[77:79]) / 60 + float(ras) / 3600) * 15
        de = (int(line[84:86]) + int(line[86:88]) / 60 + int(line[88:90]) / 3600) * (-1 if line[83] == '-' else 1)
        bv = line[109:114].strip(); bv = float(bv) if bv else 0.6
        a, d = math.radians(ra), math.radians(de)
        rows.append((round(math.cos(d) * math.cos(a), 6), round(math.cos(d) * math.sin(a), 6), round(math.sin(d), 6), float(vm), bv, hr))
        nm = line[4:14].strip()
        if float(vm) < 2.2 or hr in (424, 7001, 5191, 2061, 1903, 1948, 1852):   # a few named stars for checks and labels
            names[hr] = dict(name=nm, ra=ra, dec=de, v=float(vm))
flat = [v for r in rows for v in r[:5]]
with open(os.path.join(ROOT, 'data', 'stars.js'), 'w') as f:
    f.write('/* Yale Bright Star Catalogue 5th ed. (Hoffleit & Warren 1991), J2000; x,y,z,V,B-V per star. Built by tools/make_stars.py */\n')
    f.write('window.CT83_STARS = { n: %d, d: new Float32Array(%s), hr: %s, named: %s };\n' % (len(rows), json.dumps(flat, separators=(',', ':')), json.dumps([r[5] for r in rows], separators=(',', ':')), json.dumps(names)))
print(len(rows), 'stars;', sum(1 for r in rows if r[3] <= 6.5), 'to V 6.5')
