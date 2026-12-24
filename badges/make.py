"""HWI name badges, 70 x 25 mm: six designs as CMYK vector PDF with 3 mm bleed and crop marks.
Run: python make.py ["Name" "Role"]   Needs: pymupdf, fonttools, brotli, shapely"""
import math, random, sys
from pathlib import Path
import pymupdf
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from shapely import affinity
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

HERE = Path(__file__).parent
W, H, BLEED, SLUG, MM = 70, 25, 3, 5, 72 / 25.4
# CMYK, 0-100
C = dict(white=(0,0,0,0), ink=(0,0,0,100), black=(60,40,40,100), yellow=(0,20,100,0), blue=(90,75,0,0), blue2=(94,80,0,12),
         red=(5,95,100,0), green=(90,25,80,15), purple=(72,80,0,0), pink=(0,62,0,0), grey=(0,0,0,22))
BARS = [([(0,0),(10,0),(10,31),(16,31),(16,41),(10,41),(10,72),(0,72)],'blue'), ([(16,0),(26,0),(26,72),(16,72)],'red'),
        ([(35,0),(45,0),(45,62),(67,62),(67,72),(35,72)],'green'), ([(51,24),(61,24),(61,72),(51,72)],'purple'),
        ([(67,0),(77,0),(77,72),(67,72)],'pink'), ([(86,0),(96,0),(96,72),(86,72)],'yellow')]

FONT = HERE.parent / 'prototype/vendor/anybody.woff2'
_f = {}
def font(wdth, wght):
    k = (round(wdth), wght)
    if k not in _f:
        f = TTFont(FONT); _f[k] = (f.getGlyphSet(location={'wdth': k[0], 'wght': wght}), f.getBestCmap(), f['head'].unitsPerEm)
    return _f[k]

class Art:
    def __init__(s): s.ops = []
    def col(s, c, op): return ' '.join(f'{v/100:g}' for v in C[c]) + f' {op}'
    def poly(s, rings, c, stroke=None, dash=None):
        p = ' '.join(f'{x:.4f} {y:.4f} ' + ('m' if i == 0 else 'l') + (' h' if i == len(r) - 1 else '') for r in rings for i, (x, y) in enumerate(r))
        if stroke: s.ops.append(f"q {s.col(c,'K')} {stroke} w [{dash or ''}] 0 d {p} S Q")
        else: s.ops.append(f"{s.col(c,'k')} {p} f*")
    def rect(s, x, y, w, h, c): s.poly([[(x,y),(x+w,y),(x+w,y+h),(x,y+h)]], c)
    def fill(s, c): s.rect(-BLEED, -BLEED, W+2*BLEED, H+2*BLEED, c)
    def shape(s, g, c):
        for p in getattr(g, 'geoms', [g]):
            if not p.is_empty: s.poly([list(r.coords)[:-1] for r in [p.exterior, *p.interiors]], c)
    def logo(s, x, y, h, c=None):
        k = h/72
        if c: return s.shape(bars_at(x, y, h), c)   # one colour: one joined shape, no hairlines
        for pts, col in BARS: s.poly([[(x+a*k, y+b*k) for a, b in pts]], col)
    def text(s, t, x, base, cap, c, maxw, wdth=135, wght=850, rot=0, about=(0,0)):
        """cap = capital height in mm. Too long: narrow the letters first, then shrink. Returns the width."""
        while True:
            gs, cm, upm = font(wdth, wght)
            bp = BoundsPen(gs); gs[cm[ord('H')]].draw(bp); k = cap / bp.bounds[3]
            w = sum(gs[cm[ord(ch)]].width for ch in t) * k
            if w <= maxw: break
            if wdth > 70: wdth -= 5
            else: cap *= .97
        a = math.radians(rot); ca, sa = math.cos(a), math.sin(a); ox, oy = about; out = [s.col(c, 'k')]; cx = x
        def P(p):
            X, Y = cx+p[0]*k-ox, base-p[1]*k-oy
            return ox+X*ca-Y*sa, oy+X*sa+Y*ca
        for ch in t:
            pen = DecomposingRecordingPen(gs); g = gs[cm[ord(ch)]]; g.draw(pen); cur = None
            for op, a_ in pen.value:
                if op in ('moveTo','lineTo'):
                    cur = a_[0]; out.append('%.4f %.4f ' % P(cur) + ('m' if op == 'moveTo' else 'l'))
                elif op == 'curveTo':
                    out.append(' '.join('%.4f %.4f' % P(p) for p in a_) + ' c'); cur = a_[-1]
                elif op == 'qCurveTo':
                    pts = list(a_)
                    for i in range(len(pts)-1):
                        q = pts[i]; e = pts[i+1] if i == len(pts)-2 else ((q[0]+pts[i+1][0])/2, (q[1]+pts[i+1][1])/2)
                        c1 = tuple(cur[j]+2/3*(q[j]-cur[j]) for j in (0,1)); c2 = tuple(e[j]+2/3*(q[j]-e[j]) for j in (0,1))
                        out.append(' '.join('%.4f %.4f' % P(p) for p in (c1, c2, e)) + ' c'); cur = e
                else: out.append('h')
            cx += g.width*k
        s.ops.append(' '.join(out) + ' f'); return w

def bars_at(x, y, h): return unary_union([Polygon([(x+a*h/72, y+b*h/72) for a, b in p]) for p, _ in BARS])

def baseline(a, n, r):   # a line in your colour carries the name off the edge
    a.fill('black'); h = 15; x, y, k = 4.5, 5, h/72
    a.logo(x, y, h); a.rect(x+102*k, y+62*k, 80, 10*k, 'yellow')
    a.text(n.upper(), 27.2, 10.3, 5.3, 'white', 38.8); a.text(r, 27.2, 14.7, 2.1, 'yellow', 38.8, 115, 650); a.text('SIST', 60.5, 19.65, 1.35, 'black', 8, 130, 850)
def tower(a, n, r):      # the logo as architecture, edge to edge
    a.fill('yellow'); k = H/72; x = 3.5; g = [bars_at(x, 0, H)]
    for u, v, up in ((0,10,1),(16,26,1),(35,45,1),(51,61,0),(67,77,1),(86,96,1)):
        if up: g.append(box(x+u*k, -BLEED, x+v*k, .05))
        g.append(box(x+u*k, H-.05, x+v*k, H+BLEED))
    g.append(box(x+35*k, H-.05, x+77*k, H+BLEED)); a.shape(unary_union(g), 'ink')
    a.text('SIST', 0, 0, 2.1, 'yellow', 20, 130, 850, rot=-90, about=(0,0)); a.ops[-1] = f'q 1 0 0 1 {x+92.2*k:.3f} 21.6 cm {a.ops[-1]} Q'
    parts = n.upper().split(); parts = [' '.join(parts[:2])]+parts[2:] if len(parts[0].strip('.')) == 1 else parts; first, rest = parts[0], ' '.join(parts[1:]); X, M = 41, 25.5
    a.text(first, X, 9.2 if rest else 13, 5, 'ink', M); rest and a.text(rest, X, 15.8, 5, 'ink', M); a.text(r, X, 20.8 if rest else 17.2, 2, 'ink', M, 115, 700)
def barcode(a, n, r):    # one real thing in a row of lines
    a.fill('red'); rnd = random.Random(26); h, y = 8.8, 3.5; lw = h/72*96; lx = 28; x = 3.5
    while x < 66.2:
        w = rnd.choice([.35,.35,.6,.9,1.3]); w = min(w, 66.5-x)
        if lx-.9 < x+w and x < lx+lw+.9:
            if x < lx+lw: x = lx+lw+.9; continue
        a.rect(x, y, w, h, 'ink')
        x += w + rnd.choice([.4,.4,.65,.9])
    a.logo(lx, y, h, 'white')
    a.text(n.upper(), 3.5, 17.6, 3.7, 'white', 63, 150); a.text(r, 3.5, 21.4, 1.9, 'white', 48, 120, 650); a.text('SIST', 57, 21.4, 1.9, 'black', 9.5, 130, 850)
def ripple(a, n, r):     # the club spreading outwards
    a.fill('blue'); g = bars_at(6, 5.75, 13.5); full = box(-BLEED, -BLEED, W+BLEED, H+BLEED)
    for i in range(46, 0, -1): a.shape(g.buffer(i*1.15, quad_segs=24).intersection(full), 'blue' if i % 2 else 'blue2')
    a.logo(6, 5.75, 13.5, 'white')
    a.text(n.upper(), 29.5, 13.4, 5.2, 'white', 36.5); a.text(r, 29.5, 18, 2.1, 'yellow', 36.5, 115, 700); a.text('SIST', 29.5, 6.5, 1.8, 'yellow', 20, 140, 850)
def sticker(a, n, r):    # a laptop lid the night before the deadline
    a.fill('pink'); g = bars_at(5.6, 5, 14.5); c = (15.3, 12.25)
    die = affinity.rotate(g.buffer(1.7, quad_segs=16).buffer(1.5).buffer(-1.5), -7, origin=c)
    a.shape(affinity.translate(die, .7, .8), 'ink'); a.shape(die, 'white')
    for pts, col in BARS: a.shape(affinity.rotate(Polygon([(5.6+p*14.5/72, 5+q*14.5/72) for p, q in pts]), -7, origin=c), col)
    a.shape(affinity.rotate(box(29.5, 5, 80, 13.8), -2, origin=(48, 10)), 'ink')
    a.text(n.upper(), 32, 11.75, 4.7, 'white', 34, rot=-2, about=(48,10))
    a.shape(affinity.rotate(box(33, 14.1, 80, 19.3), 1.5, origin=(48, 17)), 'yellow')
    a.text(r, 35.2, 17.75, 2.1, 'ink', 31, 115, 750, rot=1.5, about=(48,17))
    a.shape(affinity.rotate(box(56, 20, 66, 23.2), -5, origin=(61,21.6)), 'white'); a.text('SIST', 57.4, 22.4, 1.6, 'ink', 8, 120, 850, rot=-5, about=(61,21.6))
def unfinished(a, n, r): # everything is still a drawing except you
    a.fill('white'); h, x, y = 15.5, 4.5, 4.75; k = h/72
    for u in (0,10,16,26,35,45,51,61,67,77,86,96): a.poly([[(x+u*k,-3),(x+u*k,28)]], 'grey', .15)
    for v in (0,72): a.poly([[(-3,y+v*k),(73,y+v*k)]], 'grey', .15)
    for p in bars_at(x, y, h).geoms:
        if p.bounds[0] < x+80*k: a.poly([list(p.exterior.coords)[:-1]], 'ink', .4, '.9 .5')
    a.poly([[(x+p*k, y+q*k) for p, q in BARS[5][0]]], 'yellow'); a.poly([[(x+p*k, y+q*k) for p, q in BARS[5][0]]], 'ink', .4)
    a.text(n.upper(), 28.7, 13.7, 5, 'ink', 37.3); a.text('SIST', 28.7, 7.4, 1.7, 'ink', 20, 140, 850); a.text(r, 28.7, 18.1, 2.1, 'ink', 37.3, 115, 650)

DESIGNS = [baseline, tower, barcode, ripple, sticker, unfinished]

def build(name, role):
    doc = pymupdf.open(); off = BLEED+SLUG; pw, ph = (W+2*off)*MM, (H+2*off)*MM
    for d in DESIGNS:
        a = Art(); d(a, name, role); page = doc.new_page(width=pw, height=ph)
        marks = []
        for x in (0, W): marks += [(x,-off,x,-BLEED-.5), (x,H+BLEED+.5,x,H+off)]
        for y in (0, H): marks += [(-off,y,-BLEED-.5,y), (W+BLEED+.5,y,W+off,y)]
        m = '0 0 0 1 K .09 w [] 0 d ' + ' '.join(f'{p} {q} m {u} {v} l S' for p, q, u, v in marks)
        body = f'q {MM} 0 0 {-MM} {off*MM} {ph-off*MM} cm q {-BLEED} {-BLEED} {W+2*BLEED} {H+2*BLEED} re W n ' + '\n'.join(a.ops) + f' Q {m} Q'
        x = doc.get_new_xref(); doc.update_object(x, '<<>>'); doc.update_stream(x, body.encode()); page.set_contents(x)
        b = lambda e: f'[{(off-e)*MM:.3f} {(off-e)*MM:.3f} {pw-(off-e)*MM:.3f} {ph-(off-e)*MM:.3f}]'
        doc.xref_set_key(page.xref, 'TrimBox', b(0)); doc.xref_set_key(page.xref, 'BleedBox', b(BLEED))
    return doc

def preview(doc, path, px=24):
    from PIL import Image, ImageDraw
    off = BLEED+SLUG; ims = []
    for p in doc:
        m = p.get_pixmap(clip=pymupdf.Rect(off*MM, off*MM, (off+W)*MM, (off+H)*MM), matrix=pymupdf.Matrix(px/MM, px/MM)); ims.append(Image.frombytes('RGB', (m.width, m.height), m.samples))
    w, h = ims[0].size; g = 90; sheet = Image.new('RGB', (2*w+3*g, 3*h+4*g), '#d9d9d6')
    for i, im in enumerate(ims):
        mask = Image.new('L', im.size, 0); ImageDraw.Draw(mask).rounded_rectangle((0,0,w-1,h-1), 24, fill=255)
        sheet.paste(im, (g+(i%2)*(w+g), g+(i//2)*(h+g)), mask)
    sheet.resize((sheet.width//2, sheet.height//2), Image.LANCZOS).save(path)

if __name__ == '__main__':
    name, role = (sys.argv[1:3] if len(sys.argv) > 2 else ('Sai Charan', 'Vice President'))
    out = Path(sys.argv[3]) if len(sys.argv) > 3 else HERE; doc = build(name, role)
    doc.save(out/'badges-print.pdf', deflate=True, garbage=3); preview(doc, out/'badges-preview.png')
