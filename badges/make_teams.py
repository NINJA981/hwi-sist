"""Six variations of the ring badge, with the team names in the background instead of the college's.   Run: python make_teams.py
-> teams/<n name>.pdf (15 badges each), teams/ALL.pdf (90) and a preview."""
import math
import pymupdf
from make_joinup import *
from make import font
from make2 import glyphs
C.update(lit=(10,100,58,28), rose=(5,100,60,28), dk=(70,62,58,80), sun2=(2,32,100,8), blush=(0,16,7,0),
         d_content=(95,80,10,45), d_design=(20,100,100,50), d_tech=(95,40,90,55), d_events=(82,95,10,45), d_pr=(20,85,25,45))
KEYS = ['content','design','tech','events','pr']; SAY = dict(content='CONTENT', design='DESIGN', tech='TECHNICAL', events='EVENTS', pr='SPONSORSHIP & PR')
WORDS = ['CONTENT','DESIGN','TECHNICAL','EVENTS','SPONSORSHIP','PR']; ALLT = '  -  '.join(WORDS)+'  -  '; CX, CY = 13, 12.5; F8 = font(115, 800)
near = lambda x, y, m=5: -m < x < W+m and -m < y < H+m
def put(q, x, wd, deg, px, py, k=1): return affinity.translate(affinity.rotate(affinity.scale(affinity.translate(q, -x-wd/2, 0), k, k, origin=(0,0)), deg, origin=(0,0)), px, py)
def ring(words, cap, rad, start, first=0):
    """as many whole words as fit, then opened up slightly so the ring closes"""
    full = 2*math.pi*rad; t, k = '', first
    while True:
        nxt = t+words[k%len(words)]+'  -  '
        if t and glyphs(nxt, cap, F8)[1] > full: break
        t = nxt; k += 1
    g, w = glyphs(t, cap, F8); s = full/w; a, out = start, []
    for q, x, wd in g:
        st = wd*s/rad; m = a+st/2; px, py = CX+rad*math.cos(m), CY+rad*math.sin(m); a += st
        if not q.is_empty and near(px, py): out.append(put(q, x, wd, math.degrees(m)+90, px, py))
    return out
def radii():
    r, i = 11.7, 0
    while r < 64: cap = 1.7+.035*(r-11); yield i, r, cap; r += cap*1.75; i += 1
label = lambda n, r: (text(n.upper(), 26, 13.2, 5.3, 40.5), text(r, 26, 17.8, 2.2, 40.5, 115, 750))
def name(a, n, r, c1, c2): x, y = label(n, r); a.shape(x, c1); a.shape(y, c2)
HOLD = [None]              # space kept clear around the name and role
U = lambda l: A(unary_union(l)).difference(HOLD[0])

def rings(a, n, r, t):
    a.fill('hot'); a.shape(U([g for i, rad, cap in radii() for g in ring(WORDS, cap, rad, -.5+i*.9, i*2)]), 'hot2'); mark(a, CX, CY, 17.8, .9); name(a, n, r, 'white', 'black')
def mine(a, n, r, t):      # one team per ring, this person's team stands out
    a.fill('hot')
    for i, rad, cap in radii(): k = KEYS[i%5]; a.shape(U(ring([SAY[k]], cap, rad, i*.7)), 'lit' if k == t or not t and i%2 == 0 else 'hot2')
    mark(a, CX, CY, 17.8, .9); name(a, n, r, 'white', 'white')
def night(a, n, r, t):     # every team in its own colour
    a.fill('dk')
    for i, rad, cap in radii(): k = KEYS[i%5]; a.shape(U(ring([SAY[k]], cap, rad, i*.7)), 'd_'+k)
    mark(a, CX, CY, 17.8); name(a, n, r, 'white', 'yellow')
def rays(a, n, r, t):      # the names shoot out of the logo and grow
    a.fill('hot'); N = 30; out = []; words = WORDS
    for j in range(N):
        th = 2*math.pi*j/N; rad = 10.9+(j%2)*1.6; w = j
        while rad < 66:
            for q, x, wd in glyphs(words[w%6]+'  ', 1, F8)[0]:
                k = 2*math.pi*rad/N*.62; m = rad+wd*k/2; px, py = CX+m*math.cos(th), CY+m*math.sin(th); rad += wd*k
                if not q.is_empty and near(px, py): c = affinity.translate(q, 0, .5); out.append(put(c, x, wd, math.degrees(th), px, py, k))
            w += 1
    a.shape(U(out), 'hot2'); mark(a, CX, CY, 17.8, .9); name(a, n, r, 'white', 'black')
def tape(a, n, r, t):      # slanted rows, solid then outlined
    a.fill('yellow'); solid, edge = [], []
    for j in range(-7, 16):
        w = glyphs(ALLT, 3.1, F8)[1]; g = text(ALLT*2, -40-(j*17.3)%w, j*4.5, 3.1, fnt=F8); g = affinity.rotate(g, -14, origin=(35,12.5))
        (solid if j%2 else edge).append(A(g))
    a.shape(U(solid), 'sun2'); a.shape(U([g.boundary.buffer(.09) for g in edge if not g.is_empty]), 'sun2'); mark(a, CX, CY, 17.8, .9); name(a, n, r, 'black', 'black')
def waves(a, n, r, t):     # the names ride the waves
    a.fill('white'); g, w = glyphs(ALLT, 2.1, F8); L = {0: [], 1: []}
    f = lambda x: 2.3*math.sin(x/7.5); d = lambda x: 2.3/7.5*math.cos(x/7.5)
    for j in range(-2, 11):
        x = -6-(j*23.7)%w; i = 0
        while x < 78:
            q, gx, wd = g[i%len(g)]; i += 1; dx = wd*math.cos(math.atan(d(x))); m = x+dx/2; x += dx
            if not q.is_empty and near(m, j*3.4+f(m)): L[j%2].append(put(q, gx, wd, math.degrees(math.atan(d(m))), m, j*3.4+f(m)))
    a.shape(U(L[0]+L[1]), 'blush'); mark(a, CX, CY, 17.8, .9); name(a, n, r, 'char', 'hot')

SETS6 = [('1 Rings', rings), ('2 My team', mine), ('3 Night', night), ('4 Burst', rays), ('5 Tape', tape), ('6 Waves', waves)]
def make(job):
    k, P = job; title, fn = SETS6[k]; doc = pymupdf.open()
    for n, r, t in P:
        x, y = label(n, r); HOLD[0] = unary_union([x.buffer(.55), y.buffer(.5)]); M.DESIGNS = [lambda a, n, r, t=t: fn(a, n, r, t)]; doc.insert_pdf(M.build(n, r))
    p = HERE/'teams'/f'{title}, 15 badges.pdf'; doc.save(p, deflate=True, garbage=3); return p
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    P = crew(); out = HERE/'teams'; out.mkdir(exist_ok=True); al = pymupdf.open(); toc = []
    with ProcessPoolExecutor(6) as ex: files = list(ex.map(make, [(k, P) for k in range(6)]))
    for (title, _), f in zip(SETS6, files): toc.append([1, title, len(al)+1]); al.insert_pdf(pymupdf.open(f))
    al.set_toc(toc); al.save(out/'ALL, 90 badges.pdf', deflate=True, garbage=3); mm = 72/25.4
    print(len(al), 'bad pages', [i for i, p in enumerate(al) if [round(v/mm, 1) for v in (p.trimbox.width, p.trimbox.height, p.bleedbox.width, p.bleedbox.height)] != [70, 25, 76, 31] or p.get_fonts() or p.get_images()])
    from PIL import Image, ImageDraw, ImageFont
    def pic(i, w):
        p = al[i]; t = p.trimbox; m = p.get_pixmap(clip=pymupdf.Rect(t.x0, p.rect.height-t.y1, t.x1, p.rect.height-t.y0), matrix=pymupdf.Matrix(w/t.width, w/t.width)); return Image.frombytes('RGB', (m.width, m.height), m.samples)
    ft = ImageFont.truetype('arialbd.ttf', 34); im = Image.new('RGB', (2120, 1360), '#d9d9d6'); d = ImageDraw.Draw(im)
    for s in range(6): x, y = 40+s%2*1050, 20+s//2*445; d.text((x, y), SETS6[s][0], '#222', font=ft); im.paste(pic(s*15+1, 990), (x, y+50))
    im.save(out/'Preview, 6 variations.png')
    im = Image.new('RGB', (6*420+20, 15*160+20), '#d9d9d6')
    for s in range(6):
        for i in range(15): im.paste(pic(s*15+i, 400), (20+s*420, 20+i*160))
    im.save(out/'Preview, everyone.png')
