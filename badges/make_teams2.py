"""Twelve badges with the team names packed tight behind the name: no dashes, no gaps. Neighbouring words change shade instead.
Run: python make_teams2.py  -> teams-tight/ : one 15-page PDF per design, ALL.pdf and previews."""
import math, sys
from concurrent.futures import ProcessPoolExecutor
import pymupdf
from make_teams import *
C.update(t1=(0,100,55,20), t2=(0,100,52,8), y1=(2,32,100,10), y2=(0,24,100,4), w1=(0,20,9,0), w2=(0,10,4,0), k1=(66,58,54,58), k2=(68,60,56,66), lit=(20,100,65,46), m1=(30,100,70,64), m2=(30,100,70,56))
KEY = dict(CONTENT='content', DESIGN='design', TECHNICAL='tech', EVENTS='events', SPONSORSHIP='pr', PR='pr')
G = {w: glyphs(w, 1, F8) for w in WORDS+['SIST']}
OUT = HERE/'teams-tight'
class Ink:
    """collects letters by colour, then draws each colour once"""
    def __init__(s, a): s.a, s.d = a, {}
    def add(s, c, g): s.d.setdefault(c, []).append(g)
    def draw(s):
        for c, g in s.d.items(): s.a.shape(A(unary_union(g)), c)
def two(c1, c2): return lambda i, w, t: (c1, c2)[i%2]
def lit(c1, c2, c3): return lambda i, w, t: c3 if (KEY[w] == t if t else i%2 == 0) else (c1, c2)[i%2]
def own(r, t):
    if not t: return 'SIST'
    return 'PR' if r.startswith('PR') else next(w for w in WORDS if KEY[w] == t)
def tight_rings(a, t, tone, grow=.035):
    ink, rad, i = Ink(a), 11.5, 0
    while rad < 64:
        full, want, first = 2*math.pi*rad, 1.75+grow*(rad-11), i*2+i//3
        n = min(range(2, 41, 2), key=lambda n: abs(full/sum(G[WORDS[(first+j)%6]][1] for j in range(n))-want))   # an even number of whole words
        cap = full/sum(G[WORDS[(first+j)%6]][1] for j in range(n)); ang = -.5+i*.9
        for j in range(n):
            w = WORDS[(first+j)%6]
            for q, x, wd in G[w][0]:
                m = ang+wd*cap/rad/2; ang += wd*cap/rad; px, py = CX+rad*math.cos(m), CY+rad*math.sin(m)
                if not q.is_empty and near(px, py): ink.add(tone(j, w, t), put(q, x, wd, math.degrees(m)+90, px, py, cap))
        rad += cap*1.32; i += 1
    ink.draw()
def fit(w, x0, y0, x1, y1):
    g = unary_union([q for q, _, _ in G[w][0] if not q.is_empty]); b = g.bounds; sx, sy = (x1-x0)/(b[2]-b[0]), (y1-y0)/(b[3]-b[1])
    return affinity.affine_transform(g, [sx, 0, 0, sy, x0-b[0]*sx, y0-b[1]*sy])
def end(a, n, r, c1, c2): mark(a, CX, CY, 17.8, .9); name(a, n, r, c1, c2)

def rings(a, n, r, t): a.fill('hot'); tight_rings(a, t, two('t1','t2')); end(a, n, r, 'white', 'black')
def mine(a, n, r, t): a.fill('hot'); tight_rings(a, t, lit('t1','t2','lit')); end(a, n, r, 'white', 'white')
def night(a, n, r, t): a.fill('dk'); tight_rings(a, t, lambda i, w, t: 'd_'+KEY[w] if w != 'PR' else 'd_pr2'); end(a, n, r, 'white', 'yellow')
C.update(d_pr2=(15,65,20,60))
def burst(a, n, r, t):
    a.fill('hot'); ink = Ink(a); N = 30
    for j in range(N):
        th = 2*math.pi*j/N; rad = 10.9; w = j*2
        while rad < 66:
            W_ = WORDS[w%6]
            for q, x, wd in G[W_][0]:
                k = 2*math.pi*rad/N*.72; k = k/(1-wd*k/2/rad*.5) if wd*k < rad else k; m = rad+wd*k/2; px, py = CX+m*math.cos(th), CY+m*math.sin(th); rad += wd*k
                if not q.is_empty and near(px, py, 8): ink.add(('t1','t2')[w%2], put(affinity.translate(q, 0, .5), x, wd, math.degrees(th), px, py, k))
            w += 1
    ink.draw(); end(a, n, r, 'white', 'black')
def tape(a, n, r, t):
    a.fill('yellow'); ink = Ink(a); cap = 3.3
    for j in range(-6, 15):
        x, i = -30-(j*19)%47, j
        while x < 95:
            W_ = WORDS[i%6]; g, w = G[W_]
            for q, gx, wd in g:
                if not q.is_empty:
                    p = affinity.rotate(affinity.translate(affinity.scale(q, cap, cap, origin=(0,0)), x, j*4.1), -14, origin=(35,12.5))
                    if p.intersects(FULL): ink.add('y1', p if i%2 else p.boundary.buffer(.1))
            x += w*cap; i += 1
    ink.draw(); end(a, n, r, 'black', 'black')
def waves(a, n, r, t):
    a.fill('white'); ink = Ink(a); cap = 2.25; f = lambda x: 2.3*math.sin(x/7.5); d = lambda x: 2.3/7.5*math.cos(x/7.5)
    for j in range(-2, 13):
        x, i = -6-(j*13)%29, j
        while x < 78:
            W_ = WORDS[i%6]
            for q, gx, wd in G[W_][0]:
                dx = wd*cap*math.cos(math.atan(d(x))); m = x+dx/2; x += dx
                if not q.is_empty and near(m, j*2.95+f(m)): ink.add(('w1','w2')[i%2], put(q, gx, wd, math.degrees(math.atan(d(m))), m, j*2.95+f(m), cap))
            i += 1
    ink.draw(); end(a, n, r, 'char', 'hot')
def wall(a, n, r, t):        # every team gets a full row, yours is lit
    a.fill('maroon'); ink = Ink(a); x0, x1, y, h = 24.6, 68.4, 1.6, 4.04
    for i, w in enumerate(sorted(['CONTENT','DESIGN','TECHNICAL','EVENTS'], key=lambda w: KEY[w] != t)): ink.add('hot2' if KEY[w] == t else ('m1','m2')[i%2], fit(w, x0, y+i*4.44, x1, y+i*4.44+h))
    y += 4*4.44; ink.add('hot2' if t == 'pr' else 'm1', fit('SPONSORSHIP', x0, y, 60.6, y+h)); ink.add('hot2' if t == 'pr' else 'm2', fit('PR', 61, y, x1, y+h))
    ink.draw(); end(a, n, r, 'white', 'white')
def spiral(a, n, r, t):      # one unbroken line, winding out of the logo
    a.fill('yellow'); ink = Ink(a); rad, ang, i = 11.4, -math.pi/2, 0
    while rad < 66:
        W_ = WORDS[i%6]
        for q, x, wd in G[W_][0]:
            cap = 1.5+.075*(rad-11); st = wd*cap/rad; m = ang+st/2; px, py = CX+rad*math.cos(m), CY+rad*math.sin(m); ang += st; rad += cap*1.36*st/2/math.pi
            if not q.is_empty and near(px, py, 8): ink.add(('y1','y2')[i%2], put(q, x, wd, math.degrees(m)+92, px, py, cap))
        i += 1
    ink.draw(); end(a, n, r, 'black', 'black')
def giant(a, n, r, t):       # your team's name, as big as the badge
    a.fill('hot'); a.shape(A(fit(own(r, t), 24.4, 1.4, 68.6, 23.6)), 't1'); end(a, n, r, 'white', 'white')
def grow(a, n, r, t):        # your team's name, louder on every line
    a.fill('char'); y = 1.5; ink = Ink(a)
    for i, h in enumerate((1.1, 1.8, 2.8, 4.3, 10.4)): ink.add(('k1','k2')[i%2], fit(own(r, t), 24.6, y, 68.4, y+h)); y += h+.4
    ink.draw(); end(a, n, r, 'white', 'yellow')
def frame(a, n, r, t):       # the names run round the edge, the middle stays clean
    a.fill('char'); a.shape(rr(4.3, 4.3, 65.7, 20.7, 1.6), 'white'); ink = Ink(a); path = LineString([(2.3,2.3),(67.7,2.3),(67.7,22.7),(2.3,22.7)])
    sides = [(3.9,1.7+1.7,0,62.2),(66.6,3.9,90,17.2),(3.9,23.35,0,62.2),(3.4,21.1,270,17.2)]; k = 0
    for (x, y, deg, L), words in zip(sides, (['CONTENT','DESIGN','TECHNICAL','EVENTS'], ['PR','DESIGN'], ['SPONSORSHIP','PR','CONTENT','EVENTS'], ['TECHNICAL'])):
        cap = 1.75; tot = sum(G[w][1] for w in words)*cap; s = L/tot; u = 0
        for w in words:
            g = unary_union([q for q, _, _ in G[w][0] if not q.is_empty]); g = affinity.scale(g, cap*s, cap, origin=(0,0)); g = affinity.translate(affinity.rotate(affinity.translate(g, u, 0), deg, origin=(0,0)), x, y)
            ink.add('hot' if k%2 else 'white', g); u += G[w][1]*cap*s; k += 1
    ink.draw(); mark(a, 14, 12.5, 14.4); a.shape(text(n.upper(), 24.2, 13, 4.9, 39.6), 'char'); a.shape(text(r, 24.2, 17.3, 2.05, 39.6, 115, 750), 'hot')
def ticker(a, n, r, t):      # each team on its own coloured tile, all six in full
    a.fill('char'); col = dict(CONTENT='blue', DESIGN='red', TECHNICAL='green', EVENTS='purple', SPONSORSHIP='pink', PR='yellow'); lay, ink = Ink(a), Ink(a)
    for y0, y1, mid, words in ((-3, 5, 2.9, WORDS[:3]), (20, 28, 22.1, WORDS[3:])):
        x, x1, pad = 20.4, 69, .9; cap = min(2.2, (x1-x-6*pad)/sum(G[w][1] for w in words)); pad = (x1-x-cap*sum(G[w][1] for w in words))/6
        for i, w in enumerate(words):
            wd = G[w][1]*cap+2*pad; lay.add(col[w], box(-3 if i == 0 else x, y0, 73 if i == 2 else x+wd, y1))
            g = unary_union([q for q, _, _ in G[w][0] if not q.is_empty]); b = g.bounds
            ink.add('black' if w in ('PR','SPONSORSHIP') else 'white', affinity.translate(affinity.scale(g, cap, cap, origin=(0,0)), x+pad, mid+cap/2)); x += wd
    lay.draw(); ink.draw(); end(a, n, r, 'white', 'yellow')

SET = [('01 Rings', rings), ('02 My team', mine), ('03 Night', night), ('04 Burst', burst), ('05 Tape', tape), ('06 Waves', waves), ('07 Wall', wall), ('08 Spiral', spiral), ('09 Giant', giant), ('10 Louder', grow), ('11 Frame', frame), ('12 Ticker', ticker)]
def pic(p, w):
    from PIL import Image
    t = p.trimbox; m = p.get_pixmap(clip=pymupdf.Rect(t.x0, p.rect.height-t.y1, t.x1, p.rect.height-t.y0), matrix=pymupdf.Matrix(w/t.width, w/t.width)); return Image.frombytes('RGB', (m.width, m.height), m.samples)
def make2(job):
    k, P = job; title, fn = SET[k]; doc = pymupdf.open(); mm = 72/25.4
    for n, r, t in P: M.DESIGNS = [lambda a, n, r, t=t: fn(a, n, r, t)]; doc.insert_pdf(M.build(n, r))
    bad = [i for i, p in enumerate(doc) if [round(v/mm, 1) for v in (p.trimbox.width, p.trimbox.height, p.bleedbox.width, p.bleedbox.height)] != [70,25,76,31] or p.get_fonts() or p.get_images()]
    f = OUT/f'{title}.pdf'; doc.save(f, deflate=True, garbage=3); return f, bad, pic(doc[1 if k not in (1,6,8,9) else 4], 990), [pic(p, 330) for p in doc]
if __name__ == '__main__':
    from PIL import Image, ImageDraw, ImageFont
    P = crew(); OUT.mkdir(exist_ok=True); al = pymupdf.open(); toc = []; print([(r, t) for _, r, t in P])
    with ProcessPoolExecutor(6) as ex: res = list(ex.map(make2, [(k, P) for k in range(12)]))
    for (title, _), x in zip(SET, res): toc.append([1, title, len(al)+1]); al.insert_pdf(pymupdf.open(x[0]))
    al.set_toc(toc); al.save(OUT/'ALL.pdf', deflate=True, garbage=3); print(len(al), 'pages, bad:', [x[1] for x in res if x[1]])
    ft = ImageFont.truetype('arialbd.ttf', 32)
    for part in (0, 6):
        im = Image.new('RGB', (2120, 1360), '#d9d9d6'); d = ImageDraw.Draw(im)
        for s in range(6): x, y = 40+s%2*1050, 20+s//2*445; d.text((x, y), SET[part+s][0], '#222', font=ft); im.paste(res[part+s][2], (x, y+50))
        im.save(OUT/f'Preview {part+1} to {part+6}.png')
    im = Image.new('RGB', (12*345+15, 15*133+15), '#d9d9d6')
    for s in range(12):
        for i, q in enumerate(res[s][3]): im.paste(q, (15+s*345, 15+i*133))
    im.save(OUT/'Preview, everyone.png')
