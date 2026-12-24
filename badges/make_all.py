"""All 35 badges in one PDF: 1-20 creative HWI logos, 21-35 the official logo.   Run: python make_all.py ["Name" "Role"]"""
import math, random, sys
from pathlib import Path
import make as M, make2 as K, make3 as T
from make3 import *
C.update(blue_d=(95,85,10,35), red_d=(15,100,100,40), green_d=(95,40,90,50), purple_d=(82,95,10,40), pink_d=(10,85,10,28), yellow_d=(5,40,100,22), gold=(8,30,85,4), pcb=(88,35,85,38), pcb2=(80,25,75,22), wood=(4,18,38,0), brick=(60,90,45,60), brick2=(55,88,42,48), glow1=(45,100,35,28), glow2=(15,100,35,5), night=(100,90,35,50))
def parts(cx, cy, w):
    k = w/96; x, y = cx-w/2, cy-36*k; return [(Polygon([(x+p*k, y+q*k) for p, q in pts]), c) for pts, c in M.BARS]
def whole(cx, cy, w): return M.bars_at(cx-w/2, cy-w*.375, w*.75)
def themed(fn, logo):
    """run a set-3 design with its own drawing of the HWI bars instead of the official logo"""
    def go(a, n, r):
        mod = sys.modules[fn.__module__]; keep = mod.mark
        try: mod.mark = lambda a, cx, cy, d, *z: logo(a, cx, cy); fn(a, n, r)
        finally: mod.mark = keep
    go.__name__ = fn.__name__; return go

def l_pixel(a, cx, cy):
    for g, c in parts(cx, cy, 18.5): a.shape(affinity.translate(g, .6, .6), 'black')
    for g, c in parts(cx, cy, 18.5): a.shape(g, c); x0, y0, x1, y1 = g.bounds; a.rect(x0, y0, .5, y1-y0, 'white'); a.rect(x0, y0, 1.9, .5, 'white')
def l_comic(a, cx, cy):
    u = whole(cx, cy, 16.6); a.shape(unary_union([affinity.translate(u, i*.1, i*.1).buffer(.4, join_style=2) for i in range(10)]), 'black')
    for g, c in parts(cx, cy, 16.6): a.shape(g, c)
def l_caution(a, cx, cy):
    u = whole(cx, cy, 18.4); a.shape(u.buffer(.75, join_style=2), 'yellow'); a.shape(u, 'black'); a.shape(u.buffer(-.4, join_style=2).intersection(affinity.rotate(unary_union([box(-20, i*2.4, 50, i*2.4+.75) for i in range(-10, 22)]), -40, origin=(cx,cy))), 'yellow')
def l_blue(a, cx, cy):
    u = whole(cx, cy, 15.6); a.shape(u.buffer(.6), 'bpblue'); a.shape(u.intersection(affinity.rotate(unary_union([box(-20, i*.75, 50, i*.75+.16) for i in range(-30, 60)]), -45, origin=(cx,cy))), 'bpline'); a.shape(u.boundary.buffer(.17, join_style=2), 'white')
def l_eq(a, cx, cy):
    u = whole(cx, cy, 18.6); y1 = u.bounds[3]; slits = unary_union([box(-5, y1-(i+1)*1.4, 30, y1-(i+1)*1.4+.32) for i in range(12)]); s = u.difference(slits)
    a.shape(s, 'white'); a.shape(s.intersection(box(-5, -5, 30, cy-3.2)), 'yellow')
def l_truck(a, cx, cy):
    a.shape(circ(cx, cy, 8.5), 'white'); a.shape(circ(cx, cy, 8.1), 'blue'); u = whole(cx, cy, 12.4); a.shape(affinity.translate(u, .35, .35), 'red'); a.shape(u, 'yellow')
    k = 12.4/96; x, y = cx-6.2, cy-36*k
    for b, top in ((5,6),(21,6),(40,6),(56,30),(72,6),(91,6)):
        for q in range(top, 70, 12): a.shape(circ(x+b*k, y+q*k, .24), 'red')
def l_sist(a, cx, cy):   # the bars, typed out of the letters S I S T
    w = 19; u = whole(cx, cy, w); k = w/96; x, y = cx-w/2, cy-36*k; f = static(MONO); L = {ch: text(ch, 0, 0, 1.02, fnt=f, anchor=.5) for ch in 'SIST'}
    for g, c in parts(cx, cy, w):
        out = []
        for row in range(10):
            for col in range(20):
                px, py = x+(col*4.8+2.4)*k, y+(row+.5)*7.2*k
                if g.contains(Point(px, py)): out.append(affinity.translate(L['SIST'[(row+col) % 4]], px, py+.51))
        a.shape(unary_union(out), {'blue':'sky','red':'hot','green':'lime','purple':'white','pink':'pink','yellow':'yellow'}[c])

def synth2(a, n, r):
    a.fill('plum'); a.rect(-3,-3,76,8,'violet'); hz = 18.6; a.rect(-3,hz,76,10,'black'); a.rect(-3,hz-.15,76,.3,'hot')
    L = [line([(35+k*3.2,hz),(35+k*12,28.5)], .22) for k in range(-14,15)]+[box(-3,hz+d,73,hz+d+.2) for d in (.7,1.7,3.1,5,7.4)]; a.shape(A(unary_union(L).intersection(box(-3,hz,73,28))), 'hot')
    u = whole(13.3, 11.2, 19); y0, y1 = u.bounds[1], u.bounds[3]; a.shape(u.buffer(.5, join_style=2), 'black'); N = 12
    for i in range(N):
        yy = y0+(y1-y0)*i/N; gap = max(0, (i-4)*.055); a.shape(u.intersection(box(-3, yy, 40, yy+(y1-y0)/N-gap+(.02 if gap == 0 else 0))), 'yellow' if i < 4 else 'orange' if i < 8 else 'hot')
    a.shape(text('SIST 2026', 26.5, 5.6, 1.5, 30, 140, 800), 'pink'); lab(a, n, r, 26.5, 11.9, 4.8, 40, 'white', 'yellow', gap=4.2)
def metro2(a, n, r):     # every bar is a line, every end is a station
    a.fill('white'); k = 19/96; x, y = 3.8, 5.1; P = lambda u, v: (x+u*k, y+v*k); w = 1.55; st = []
    for pts, c in (([(40,4),(40,67),(72,67)],'green'), ([(5,4),(5,68)],'blue'), ([(5,36),(21,36)],'blue'), ([(21,4),(21,68)],'red'), ([(56,28),(56,67)],'purple'), ([(72,4),(72,67)],'pink')): a.shape(line([P(*q) for q in pts], w, 1), c)
    a.shape(A(LineString([P(91,4), P(91,62), P(97,68), (76, y+68*k)]).buffer(w/2, join_style=1)), 'yellow')
    for q in ((5,4),(5,68),(21,4),(21,68),(40,4),(56,28),(72,4),(56,67),(91,4),(5,36),(21,36),(72,67)): st.append(P(*q))
    for s in st+[(30+i*9, y+68*k) for i in range(4)]: a.shape(circ(*s, .62), 'black'); a.shape(circ(*s, .36), 'white')
    e = (62.8, y+68*k); t = text('SIST', *e, 1.5, 9, 120, 850, anchor=.5); a.shape(rr(e[0]-4.2, e[1]-1.7, e[0]+4.2, e[1]+1.7, 1.7), 'black'); a.shape(affinity.translate(t, 0, .75), 'white')
    lab(a, n, r, 27.2, 9.6, 4.6, 39.3, 'black', gap=4)
def skyline(a, n, r):
    a.fill('night'); rnd = random.Random(4)
    for _ in range(40): a.shape(circ(rnd.uniform(-2,72), rnd.uniform(-2,4), rnd.choice((.12,.17))), 'white')
    a.shape(circ(63.6, 4.9, 1.9), 'yellow'); a.shape(circ(62.7, 4.4, 1.65), 'night'); x = -3
    while x < 73: w = rnd.uniform(2.5,5); a.rect(x, 25-rnd.uniform(1.4,4), w+.05, 8, 'blue_d'); x += w
    P_ = parts(13.6, 14.1, 20)
    for g, c in P_:
        x0, y0, x1, y1 = g.bounds; a.shape(g, c)
        if c != 'green': a.rect(x0, y1-.05, 10*20/96, 10, c)
        else: a.rect(x0, y1-.05, x1-x0, 10, c)
    for g, c in P_:
        x0, y0 = g.bounds[:2]; y = y0+.8
        while y < 23.5:
            for u in (.42, 1.2):
                a.rect(x0+u, y, .46, .62, 'yellow' if rnd.random() < .72 else 'night') if c != 'yellow' else a.rect(x0+u, y, .46, .62, 'night')
            y += 1.35
    a.shape(text('SIST CITY', 27.5, 6.4, 1.7, 30, 140, 850), 'pink'); lab(a, n, r, 27.5, 13.2, 4.8, 39, 'white', 'yellow', gap=4.3)
def pencils(a, n, r):
    a.fill('cream'); k = 19/96; x, y = 3.8, 6.8
    for pts, c in M.BARS: a.poly([[(x+u*k, y+v*k*.98) for u, v in pts]], c)
    for u, v, c in ((0,0,'blue'),(16,0,'red'),(35,0,'green'),(51,24,'purple'),(67,0,'pink'),(86,0,'yellow')):
        X, Y, w = x+u*k, y+v*k*.98, 10*k; a.poly([[(X,Y+.02),(X+w,Y+.02),(X+w/2,Y-3.1)]], 'wood'); a.poly([[(X+w*.34,Y-1.0*2.05),(X+w*.66,Y-1.0*2.05),(X+w/2,Y-3.1)]], c)
        a.rect(X+w*.33, Y, .12, (72-v)*k*.98-(1.9 if c in ('green',) else 0), c+'_d'); a.rect(X+w*.66, Y, .12, (72-v)*k*.98-(1.9 if c in ('green',) else 0), c+'_d')
    pts = [(27+i*.25, 21+.32*math.sin(i*.55)+.2*math.sin(i*.21)) for i in range(int(39/.25))]; a.shape(line(pts, .55, 1), 'hot'); a.shape(text('SKETCHED AT SIST', 27, 6, 1.6, 39, 125, 800), 'hot'); lab(a, n, r, 27, 13, 4.8, 39.5, 'char', gap=4.2)
def neon(a, n, r):
    a.fill('brick')
    for j in range(16):
        for i in range(-1, 14): a.shape(A(box(-3+i*6+(j%2)*3+.12, -3+j*2+.12, 3+i*6+(j%2)*3-.12, -1+j*2-.12)), 'brick2')
    u = whole(13.4, 12.5, 18.4); s = text('SIST', 27.4, 6.9, 2.6, wdth=120, wght=300)
    for g, c1, c2 in ((u.boundary, 'yellow', 'white'),):
        for w, c in ((1.5,'glow1'),(.85,'glow2'),(.42,'pink'),(.17,'white')): a.shape(g.buffer(w), c)
    for w, c in ((.75,'glow1'),(.4,'glow2'),(.02,'white')): a.shape(s.buffer(w), c)
    lab(a, n, r, 27.4, 15.2, 4.9, 39, 'white', 'yellow', gap=4.5)
def blocks(a, n, r):     # solid 3D letters
    a.fill('mint'); P_ = parts(12.4, 13.3, 17); dx, dy = 1.5, -1.5
    a.shape(A(affinity.translate(whole(12.4, 13.3, 17), -.9, 1.1)), 'teal2')
    for g, c in sorted(P_, key=lambda z: -z[0].bounds[0]):
        q = list(g.exterior.coords); a.shape(unary_union([Polygon([p, t, (t[0]+dx, t[1]+dy), (p[0]+dx, p[1]+dy)]).buffer(0) for p, t in zip(q, q[1:])]+[affinity.translate(g, dx, dy)]), c+'_d')
    for g, c in P_: a.shape(g, c)
    a.shape(text('BUILT AT SIST', 28, 6.8, 1.7, 38, 130, 850), 'hot'); lab(a, n, r, 28, 13.9, 4.9, 38.5, 'black', gap=4.4)
def pcb(a, n, r):
    a.fill('pcb'); y0 = 5.7; w = 18.6; k = w/96; x = 4
    for i, u in enumerate((5,21,40,72,91)):
        X = x+u*k; t = 1.9+(4-i)*.55-1.2; a.shape(A(line([(X, 7), (X, t+1.2), (X+1.2, t), (76, t)], .28, 1)), 'pcb2')
        b = 23.1+(4-i)*.55; a.shape(A(line([(X, 18), (X, b-1.2), (X+1.2, b), (76, b)], .28, 1)), 'pcb2')
    u = whole(x+w/2, 12.6, w); a.shape(u.buffer(.55, join_style=2), 'pcb'); a.shape(u, 'gold')
    for b, tops in ((5,(5,67)),(21,(5,67)),(40,(5,67)),(56,(29,67)),(72,(5,67)),(91,(5,67))):
        for v in tops: a.shape(circ(x+b*k, 12.6-36*k+v*k, .42), 'pcb')
    a.shape(rr(27,4.9,38.5,9.1,.4), 'black'); a.shape(text('SIST', 32.75, 7.9, 1.8, 9, 125, 850, anchor=.5), 'white')
    for i in range(6):
        for yy in (4.2, 9.1): a.rect(28+i*1.8, yy, .8, .7, 'gold')
    lab(a, n, r, 27, 15.7, 4.7, 39.4, 'white', 'gold', gap=4.2)

CREATIVE = [M.baseline, M.tower, M.barcode, M.ripple, M.sticker, M.unfinished, skyline, pencils, neon, blocks, pcb, metro2, synth2,
            themed(T.pixel, l_pixel), themed(T.comic, l_comic), themed(T.caution, l_caution), themed(T.blueprint, l_blue), themed(T.player, l_eq), themed(T.truck, l_truck), themed(K.shell, l_sist)]
OFFICIAL = [K.kolam, K.signal, K.boarding, K.echo, K.stretch, T.access, T.vinyl, T.cassette, T.station, T.news, T.plate, T.clapper, T.diff, T.topo, T.bauhaus]
if __name__ == '__main__':
    name, role = (sys.argv[1:3] if len(sys.argv) > 2 else ('Sai Charan', 'Vice President')); out = Path(sys.argv[3]) if len(sys.argv) > 3 else HERE
    M.DESIGNS = CREATIVE+OFFICIAL; assert (len(CREATIVE), len(OFFICIAL)) == (20, 15); doc = M.build(name, role); doc.save(out/'hwi-35-badges.pdf', deflate=True, garbage=3)
    sheet(doc, out/'hwi-35-badges-preview.png'); 
    if out != HERE: sheet(doc, out/'a.png', 2, 13, (0, 20)); sheet(doc, out/'b.png', 2, 13, (20, 35))
