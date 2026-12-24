"""Set 2: six designs with the official HackWithIndia chapter logo, SIST version. Same size, bleed and marks as make.py.
Run: python make2.py ["Name" "Role"]   Logo shapes come from hackwithindia.in (hwi-official.svg)."""
import math, random, re, sys
import make as M
from make import Art, BLEED, C, H, HERE, W, font
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from shapely import affinity, contains_xy, prepare
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

C.update(hot=(0,100,50,0), hot2=(0,100,55,14), char=(70,62,58,72), char2=(62,54,50,48), lime=(25,0,95,0), maroon=(30,100,70,48), pale=(0,45,18,0))
FULL = box(-BLEED, -BLEED, W+BLEED, H+BLEED)
_s = {}
def static(name):
    if name not in _s: f = TTFont(HERE/'fonts'/name); _s[name] = (f.getGlyphSet(), f.getBestCmap(), f['head'].unitsPerEm)
    return _s[name]
INTER, MONO = 'inter-700.woff2', 'jetbrains-mono-700.woff2'

def flat(ops, n=10):
    """drawing commands -> closed point lists"""
    out, cur = [], None
    for op, a in ops:
        if op == 'moveTo': r = [a[0]]; out.append(r); cur = a[0]
        elif op == 'lineTo': r.append(a[0]); cur = a[0]
        elif op == 'curveTo':
            p = [cur, *a]
            for i in range(1, n+1):
                t = i/n; b = ((1-t)**3, 3*t*(1-t)**2, 3*t*t*(1-t), t**3); r.append(tuple(sum(b[j]*p[j][k] for j in range(4)) for k in (0,1)))
            cur = a[-1]
        elif op == 'qCurveTo':
            for i in range(len(a)-1):
                q = a[i]; e = a[i+1] if i == len(a)-2 else ((q[0]+a[i+1][0])/2, (q[1]+a[i+1][1])/2)
                for m in range(1, n+1): t = m/n; r.append(tuple((1-t)**2*cur[k]+2*t*(1-t)*q[k]+t*t*e[k] for k in (0,1)))
                cur = e
    return [r for r in out if len(r) > 2]
def solid(rings):
    """outer contours joined, minus the holes (they run the other way round)"""
    area = lambda r: sum(r[i-1][0]*r[i][1]-r[i][0]*r[i-1][1] for i in range(len(r)))
    if not rings: return Polygon()
    s = max(map(area, rings), key=abs); same = [Polygon(r).buffer(0) for r in rings if area(r)*s > 0]; hole = [Polygon(r).buffer(0) for r in rings if area(r)*s < 0]
    return unary_union(same).difference(unary_union(hole))
def glyphs(t, cap, fnt, track=0):
    gs, cm, upm = fnt; bp = BoundsPen(gs); gs[cm[ord('H')]].draw(bp); k = cap/bp.bounds[3]; x = 0; out = []
    for ch in t:
        g = gs[cm[ord(ch)]]; p = DecomposingRecordingPen(gs); g.draw(p)
        out.append((affinity.affine_transform(solid(flat(p.value)), [k,0,0,-k,x,0]), x, g.width*k)); x += g.width*k + track*cap
    return out, x - track*cap
def text(t, x, base, cap, maxw=999, wdth=135, wght=850, fnt=None, track=0, anchor=0):
    while True:
        g, w = glyphs(t, cap, fnt or font(wdth, wght), track)
        if w <= maxw: break
        if not fnt and wdth > 70: wdth -= 5
        else: cap *= .97
    return affinity.translate(unary_union([q for q, _, _ in g]), x-anchor*w, base)

def _official():
    svg = (HERE/'hwi-official.svg').read_text(); L = []
    for d in re.findall(r' d="([^"]+)"', svg):
        ops, cur = [], (0,0)
        for c, nums in re.findall(r'([MLHVCZ])([^MLHVCZ]*)', d):
            v = [float(z) for z in re.findall(r'-?[\d.]+', nums)]
            if c == 'Z': continue
            if c == 'H': v = [v[0], cur[1]]; c = 'L'
            elif c == 'V': v = [cur[0], v[0]]; c = 'L'
            pts = list(zip(v[::2], v[1::2]))
            for i in range(0, len(pts), 3 if c == 'C' else 1): ops.append(({'M':'moveTo','L':'lineTo','C':'curveTo'}[c], pts[i:i+3] if c == 'C' else [pts[i]]))
            cur = pts[-1]
        L.append(solid(flat(ops, 14)))
    letters = L[1:]; hack = unary_union([g for g in letters if g.bounds[1] < 280]); wi = unary_union([g for g in letters if g.bounds[1] > 280])
    def put(g, top, h):    # proportions measured from the published chapter logos
        x0, y0, x1, y1 = g.bounds; k = h/(y1-y0); return affinity.affine_transform(g, [k,0,0,k,.5-(x0+x1)/2*k, top-y0*k])
    return unary_union([put(hack, .290, .140), put(wi, .466, .1145)]), put(text('SIST', 0, 0, 1, fnt=static(INTER), track=-.05), .629, .140)
WHITE, SIST = _official()
def mark(a, cx, cy, d, halo=0, halo_c='char'):
    P = lambda r: Point(cx, cy).buffer(r, quad_segs=48); T = lambda g: affinity.affine_transform(g, [d,0,0,d,cx-d/2,cy-d/2])
    if halo: a.shape(P(d/2+halo), halo_c)
    a.shape(P(d/2), 'hot'); a.shape(P(d/2*(1-20/270)), 'char'); a.shape(T(WHITE), 'white'); a.shape(T(SIST), 'hot')

def signal(a, n, r):     # SIST only shows because the lines change
    a.fill('black'); g = text('SIST', 25.5, 12.1, 8.6, 41, wdth=150); s = 41/(g.bounds[2]-g.bounds[0]); g = affinity.scale(g, s, 1, origin=(25.5, 0)); g = affinity.translate(g, 25.5-g.bounds[0]); prepare(g); edge = g.boundary; prepare(edge)
    y = -2.7
    while y < 14:
        top, bot, x = [], [], -3.0
        while x <= 73.01:
            wave = .5*math.sin(x*.16+y*.28)+.22*math.sin(x*.41-y*.5); yy = y+wave*.8
            q = Point(x, yy); d = edge.distance(q)*(1 if contains_xy(g, x, yy) else -1); m = min(1, max(0, (d+.12)/.34)); m = m*m*(3-2*m)
            t = .08+.23*m; top.append((x, yy-t)); bot.append((x, yy+t)); x += .12
        a.shape(Polygon(top+bot[::-1]).intersection(FULL), 'hot'); y += .78
    a.shape(box(-3, 14.1, 73, 28), 'black'); mark(a, 13, 12.5, 18.5, 1.2, 'black')
    a.shape(text(n.upper(), 25.5, 18.4, 3.7, 41, 150), 'white'); a.shape(text(r, 25.5, 21.9, 1.9, 41, 115, 650), 'pale')

def kolam(a, n, r):      # the line art drawn outside homes in Chennai, looping round the wearer
    a.fill('maroon'); p = 2.5; nx, ny = 32, 14; ox, oy = W/2-nx*p/2, H/2-ny*p/2; rnd = random.Random(8); logo = Point(13, 12.5).buffer(10.4); hole = box(24.6, 5.1, 67, 19.9)
    on = {(i, j) for i in range(nx) for j in range(ny) if not logo.intersects(Point(ox+(i+.5)*p, oy+(j+.5)*p).buffer(.55*p)) and not hole.intersects(Point(ox+(i+.5)*p, oy+(j+.5)*p).buffer(.4*p))}
    mir = set()
    for i in range(nx):    # some joins turn back instead of crossing, mirrored left-right and top-bottom
        for j in range(ny):
            for e in 'EN':
                if rnd.random() < .2 and (i+j) % 2 == 0: mir |= {(i, j, e)}
    def crosses(i, j, e):
        di, dj, key = {'E':(1,0,(i,j,'E')), 'W':(-1,0,(i-1,j,'E')), 'S':(0,1,(i,j+1,'N')), 'N':(0,-1,(i,j,'N'))}[e]
        return (i+di, j+dj) in on and key not in mir
    mid = {'N':(0,-1), 'E':(1,0), 'S':(0,1), 'W':(-1,0)}; paths = []
    for i, j in on:
        cx, cy = ox+(i+.5)*p, oy+(j+.5)*p; h = p/2
        for u, v in ('NE','ES','SW','WN'):
            A, B = mid[u], mid[v]
            tang = lambda S, T, c: ((T[0]-S[0])*.4464, (T[1]-S[1])*.4464) if c else T   # crossing: diagonal; turning back: along the edge
            ta, tb = tang(A, B, crosses(i, j, u)), tang(B, A, crosses(i, j, v)); q = .56
            P = [A, (A[0]+ta[0]*q, A[1]+ta[1]*q), (B[0]+tb[0]*q, B[1]+tb[1]*q), B]
            paths.append(LineString([(cx+h*sum(b*z[0] for b, z in zip(w, P)), cy+h*sum(b*z[1] for b, z in zip(w, P))) for t in [k/10 for k in range(11)] for w in [((1-t)**3, 3*t*(1-t)**2, 3*t*t*(1-t), t**3)]]))
    a.shape(unary_union([l.buffer(.14, quad_segs=4) for l in paths]).intersection(FULL), 'white')
    for i, j in on:
        d = Point(ox+(i+.5)*p, oy+(j+.5)*p).buffer(.27, quad_segs=6).intersection(FULL)
        a.shape(d, 'hot')
    mark(a, 13, 12.5, 18.5)
    a.shape(text(n.upper(), 25.8, 11.5, 4.6, 40.7), 'white'); a.shape(text(r, 25.8, 15.2, 1.9, 40.7, 115, 650), 'white'); a.shape(text('SIST, CHENNAI', 25.8, 18.7, 1.5, 40.7, 120, 750), 'hot')

def boarding(a, n, r):   # from HackWithIndia to SIST
    a.fill('white'); a.rect(-3, -3, 28, 31, 'hot'); mark(a, 13, 12.5, 17.6, .7)
    y = -2.2
    while y < 28: a.shape(Point(25, y).buffer(.5), 'white'); y += 1.75
    X = 28.6; f, t = text('HWI', X, 8.5, 4.9, 11.5), text('SIST', 66.5, 8.5, 4.9, 13, anchor=1); a.shape(f, 'char'); a.shape(t, 'hot')
    x0, x1 = f.bounds[2]+1.4, t.bounds[0]-1.4; m = (x0+x1)/2; x = x0
    while x < x1-.3:
        if abs(x+.35-m) > 2: a.rect(x, 5.9, .7, .3, 'char')
        x += 1.15
    pl = [(1.75,0),(1.4,.24),(.5,.27),(-.45,1.6),(-.9,1.6),(-.4,.27),(-1.2,.24),(-1.6,.75),(-1.9,.75),(-1.65,0)]
    a.shape(Polygon([(m+u, 6.05+v) for u, v in pl+[(u, -v) for u, v in pl[::-1]]]), 'hot')
    a.poly([[(X,11),(66.5,11)]], 'char', .2, '.6 .5')
    a.shape(text(n.upper(), X, 17.3, 4.1, 66.5-X, 140), 'char'); a.shape(text(r, X, 21.2, 1.95, 66.5-X, 115, 700), 'char')

def echo(a, n, r):       # the college's full name, going out in rings
    a.fill('hot'); cx, cy = 13, 12.5; fnt = font(115, 800); rad = 11.6; i = 0; line = 'SATHYABAMA INSTITUTE OF SCIENCE AND TECHNOLOGY  ·  '; parts = []
    line = line.replace('·', '-')
    while rad < 64:
        cap = 1.7+.035*(rad-11); g, w = glyphs(line, cap, fnt); ang = -.5+i*.55; k = 0; start = ang
        while ang < start+2*math.pi-(.02):
            q, x, wd = g[k % len(g)]; st = wd/rad
            if ang+st > start+2*math.pi: break
            mx = ang+st/2; px, py = cx+rad*math.cos(mx), cy+rad*math.sin(mx)
            if not q.is_empty and -5 < px < 75 and -5 < py < 30:
                parts.append(affinity.translate(affinity.rotate(affinity.translate(q, -x-wd/2, 0), math.degrees(mx)+90, origin=(0,0)), px, py))
            ang += st; k += 1
        rad += cap*1.75; i += 1
    a.shape(unary_union(parts).intersection(FULL), 'hot2'); mark(a, cx, cy, 17.8, .9)
    a.shape(text(n.upper(), 26, 13.2, 5.3, 40.5), 'white'); a.shape(text(r, 26, 17.8, 2.2, 40.5, 115, 750), 'black')

def stretch(a, n, r):    # SIST at full volume
    a.fill('lime'); x0, x1 = 26, 66.5; y, h, gap = 3.5, 3.0, .5
    for row in range(3):
        ws = [1+.6*math.sin(row*2.1+i*1.65+.6) for i in range(4)]; ws = [max(.45, w)*(.3 if ch == 'I' else 1) for w, ch in zip(ws, 'SIST')]; tot = sum(ws); x = x0; room = x1-x0-3*.7
        for ch, w in zip('SIST', ws):
            cw = room*w/tot; best = min(range(50, 151, 10), key=lambda z: abs((lambda b: b[2]-b[0])(glyphs(ch, h, font(z, 900))[0][0][0].bounds)-cw)); q = glyphs(ch, h, font(best, 900))[0][0][0]; b = q.bounds
            a.shape(affinity.affine_transform(q, [cw/(b[2]-b[0]),0,0,h/(b[3]-b[1]),x-b[0]*cw/(b[2]-b[0]),y-b[1]*h/(b[3]-b[1])]), 'black'); x += cw+.7
        y += h+gap
    mark(a, 13, 12.5, 18.5, .9)
    a.shape(text(n.upper(), x0, 18.5, 3.6, x1-x0, 150), 'black'); a.shape(text(r, x0, 21.9, 1.9, x1-x0, 115, 750), 'black')

def shell(a, n, r):      # logged in at SIST
    a.fill('char'); a.rect(-3, -3, 76, 7.6, 'char2'); f = static(MONO)
    for i, c in enumerate(('hot', 'yellow', 'lime')): a.shape(Point(4.3+i*2.1, 2.9).buffer(.62), c)
    x, X = 3.6, 43.2; user = next(w for w in n.split() if len(w.strip('.')) > 1).lower(); y = 9.6; segs = [(user, 'white'), ('@sist', 'hot'), (':~$ ', 'white'), ('whoami', 'lime')]
    cap = 1.7; full = ''.join(s for s, _ in segs); w = glyphs(full, cap, f)[1]; cap *= min(1, (X-x)/w)
    for s, c in segs: g, w = glyphs(s, cap, f); a.shape(affinity.translate(unary_union([q for q, _, _ in g]), x, y), c); x += w
    a.shape(text(n.upper(), 3.6, 16.2, 4.7, X-3.6), 'white'); t = text(r, 3.6, 20.8, 1.9, X-6, fnt=f); a.shape(t, 'white'); a.rect(t.bounds[2]+.8, 18.5, 1.2, 2.6, 'hot')
    mark(a, 57, 13.2, 17, .9, 'char')

DESIGNS = [signal, kolam, boarding, echo, stretch, shell]
if __name__ == '__main__':
    from pathlib import Path
    name, role = (sys.argv[1:3] if len(sys.argv) > 2 else ('Sai Charan', 'Vice President'))
    out = Path(sys.argv[3]) if len(sys.argv) > 3 else HERE; M.DESIGNS = DESIGNS; doc = M.build(name, role)
    doc.save(out/'badges2-print.pdf', deflate=True, garbage=3); M.preview(doc, out/'badges2-preview.png')
