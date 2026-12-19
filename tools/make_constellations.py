# © 2026 Michael Wahrman. All rights reserved.
# Disclaimer: These mini-applications are sketches, not final or well-tested code. They are intended to be finger exercises to judge the utility of AI coding for a variety of real-time and/or animated applications. Because some of them are at least somewhat entertaining, I make them available in order to increase the perceived well-being of my fellow biped mammals. Use with caution. Remember that you get what you pay for, generally speaking. No fitness for purpose is implied. Comments, hopefully complements, can be sent to michael.wahrman@gmail.com. Tips are gratefully accepted.
"""CT83.B2 (item 90): constellation lines and names from d3-celestial (Olaf Frohn, BSD 3-clause; the licence is kept in
research/2026-12-18_d3-celestial_constellations/LICENSE and quoted in data/constellations.js). The files give J2000 RA (degrees,
-180..180) and Dec. Written out as unit vectors in the star frame used by data/stars.js (x = cos d cos a, y = cos d sin a, z = sin d):
line segments as pairs of points, and one name point per constellation (d3-celestial's label position, IAU Latin name).
Run: python tools/make_constellations.py"""
import json, math
SRC = 'research/2026-12-18_d3-celestial_constellations/'
L = json.load(open(SRC + 'constellations.lines.json', encoding='utf-8'))
C = json.load(open(SRC + 'constellations.json', encoding='utf-8'))
lic = open(SRC + 'LICENSE', encoding='utf-8').read().strip()

def v(ra, dec):
    a, d = math.radians(ra % 360), math.radians(dec)
    return [round(math.cos(d) * math.cos(a), 5), round(math.cos(d) * math.sin(a), 5), round(math.sin(d), 5)]

seg = []
for f in L['features']:
    for line in f['geometry']['coordinates']:
        for p, q in zip(line[:-1], line[1:]):
            seg += v(*p) + v(*q)
names = [{'n': f['properties']['name'], 'p': v(*f['geometry']['coordinates'])} for f in C['features']]
out = ('/* CT83.B2 (item 90): constellation lines and names, from d3-celestial by Olaf Frohn, https://github.com/ofrohn/d3-celestial\n'
       ' * (data/constellations.lines.json, data/constellations.json), converted to J2000 unit vectors by tools/make_constellations.py.\n *\n'
       + '\n'.join(' * ' + s for s in lic.splitlines()) + '\n */\n'
       'window.CT83_CONST = ' + json.dumps({'seg': seg, 'names': names}, separators=(',', ':')) + ';\n')
open('data/constellations.js', 'w', encoding='utf-8').write(out)
print('%d constellations with lines, %d segments, %d names' % (len(L['features']), len(seg) // 6, len(names)))
