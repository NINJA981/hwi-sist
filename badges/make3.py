"""Set 3: eighteen more designs, and the PDF that holds all thirty.   Run: python make3.py ["Name" "Role"]"""
import math, random, sys
from pathlib import Path
import make as M, make2 as K
from make import BLEED, C, H, HERE, W, Art
from make2 import FULL, INTER, MONO, affinity, box, mark, static, text, Point, Polygon, LineString, unary_union
SERIF, PIXEL = 'playfair-display-latin-900-normal.woff2', 'press-start-2p-latin-400-normal.woff2'
C.update(cream=(3,5,14,0), sky=(80,30,0,0), navy=(100,85,30,35), orange=(0,58,95,0), mint=(45,0,25,0), teal=(92,45,48,32), teal2=(80,30,42,14), violet=(82,95,0,12), plum=(75,100,25,30), ltgreen=(22,0,24,0), ltred=(0,20,12,0), dgreen=(85,20,90,20), mid=(0,0,0,55), bpblue=(95,70,5,5), bpline=(65,35,0,0))
A = lambda g: g.intersection(FULL)
def circ(x, y, r): return Point(x, y).buffer(r, quad_segs=32)
def rr(x0, y0, x1, y1, r): return box(x0+r, y0+r, x1-r, y1-r).buffer(r, quad_segs=16)
def line(pts, w, cap=2): return LineString(pts).buffer(w/2, cap_style=cap, join_style=1)
def star(x, y, r1, r2, n, rot=0): return Polygon([(x+(r1 if i % 2 == 0 else r2)*math.cos(rot+i*math.pi/n), y+(r1 if i % 2 == 0 else r2)*math.sin(rot+i*math.pi/n)) for i in range(2*n)])
def lab(a, n, r, x, y, cap, w, c1, c2=None, rc=2, gap=4.2, wd=135, fnt=None, rf=None, up=True, anchor=0):
    a.shape(text(n.upper() if up else n, x, y, cap, w, wd, fnt=fnt, anchor=anchor), c1); a.shape(text(r, x, y+gap, rc, w, 115, 700, fnt=rf or fnt, anchor=anchor), c2 or c1)
def stripes(x0, x1, y0, y1, w, lean): return unary_union([Polygon([(x,y1),(x+w,y1),(x+w+lean,y0),(x+lean,y0)]) for x in [x0-abs(lean)+2*w*i for i in range(int((x1-x0+2*abs(lean))/(2*w))+1)]]).intersection(box(x0,y0,x1,y1))

def access(a, n, r):
    a.fill('white'); a.rect(-3,-3,76,13.2,'hot'); a.shape(text('SIST ALL ACCESS', 25.5, 7.7, 3.7, 41, 150, 900), 'white'); a.shape(stripes(-3,73,23.6,28,1.6,2), 'char'); mark(a, 13, 12.2, 17.6, .9); lab(a, n, r, 25.5, 16.7, 4.2, 41, 'char', 'hot')
def comic(a, n, r):
    a.fill('yellow'); dots = [circ(x*1.7+(y%2)*.85-3, y*1.5-3, .12+.75*max(0, (x*1.7-20)/55)) for x in range(46) for y in range(22)]; a.shape(A(unary_union(dots)), 'orange')
    b = star(13.4, 12.5, 14.6, 11.4, 15, .1); a.shape(A(affinity.translate(b, .7, .7)), 'black'); a.shape(A(b), 'white'); mark(a, 13.4, 12.5, 17)
    t = text(n.upper(), 29.5, 13.9, 4.7, 35.5, 135, 900); a.shape(affinity.translate(t, .5, .5).buffer(.45), 'black'); a.shape(t.buffer(.42), 'black'); a.shape(t, 'white')
    rt = text(r, 30.8, 19.2, 1.9, 34, 115, 750); x0, _, x1, _ = rt.bounds; a.shape(box(x0-1.3, 16.2, x1+1.3, 20.5).buffer(.25), 'black'); a.shape(box(x0-1.3, 16.2, x1+1.3, 20.5), 'white'); a.shape(rt, 'black')
    s = star(60, 4.4, 5.6, 4.2, 11); s = affinity.scale(s, 1.15, .6); a.shape(A(s.buffer(.3)), 'black'); a.shape(A(s), 'hot'); a.shape(affinity.rotate(text('SIST!', 60, 5.2, 1.6, anchor=.5), -6), 'white')
def cassette(a, n, r):
    a.fill('char'); a.shape(rr(3.2,2.9,66.8,22.1,1.4), 'cream')
    for i, c in enumerate(('hot','orange','yellow')): a.rect(3.2, 12.6+i*1.9, 63.6, 1.9, c)
    a.shape(rr(17,11.9,53,22.1-.6,4.8), 'char'); mark(a, 22.4, 16.7, 9); a.shape(circ(47.6,16.7,4.5), 'white'); a.shape(circ(47.6,16.7,3.2), 'char')
    a.shape(unary_union([affinity.rotate(box(47.1,13.2,48.1,15.2), k*60, origin=(47.6,16.7)) for k in range(6)]), 'white'); a.shape(rr(28.6,13.8,41.4,19.6,.6), 'hot'); a.shape(text('SIST', 35, 17.9, 2.4, 11.4, 120, 900, anchor=.5), 'white')
    lab(a, n, r, 5, 7.7, 3.3, 60, 'char', rc=1.6, gap=2.9, wd=150)
def vinyl(a, n, r):
    a.fill('orange'); a.shape(A(circ(12.5,12.5,18.5)), 'black')
    for q in range(8): a.shape(A(circ(12.5,12.5,17.6-q*1.15).boundary.buffer(.09)), 'mid')
    a.shape(A(unary_union([Polygon([(12.5,12.5),(12.5+19*math.cos(t),12.5+19*math.sin(t)),(12.5+19*math.cos(t+.2),12.5+19*math.sin(t+.2))]) for t in (-.75,2.4)]).intersection(circ(12.5,12.5,17.7))), 'char2')
    mark(a, 12.5, 12.5, 16.4, .5, 'black'); a.shape(text('SIST RECORDS', 33.8, 6.6, 1.7, 32.5, 140, 800), 'black'); lab(a, n, r, 33.8, 14.6, 4.7, 32.8, 'black', gap=4.4)
def plate(a, n, r):
    a.fill('white'); a.shape(rr(2.6,2.6,67.4,22.4,1.8).difference(rr(3.2,3.2,66.8,21.8,1.3)), 'black'); mark(a, 13, 12.5, 15.8)
    a.shape(text('TN 26 SIST', 23.6, 8.8, 3.5, 41, 110, 800, track=.08), 'black')
    lab(a, n, r, 23.6, 15.4, 4.2, 41.5, 'hot', 'black', gap=4)
def news(a, n, r):
    a.fill('cream'); S = static(SERIF); a.shape(text('The SIST Times', 46, 6.2, 2.6, 41, fnt=S, anchor=.5), 'black'); a.rect(25.5,7.5,41,.35,'black'); a.rect(25.5,8.2,41,.15,'black')
    mark(a, 13, 12.5, 18.5); lab(a, n, r, 25.5, 14.1, 4.3, 41, 'black', fnt=S, rc=2.1, gap=3.9, up=False)
    rnd = random.Random(3)
    for c in range(3):
        for l in range(3): a.rect(25.5+c*14, 19.8+l*.85, 13-(rnd.random()*5 if l == 2 else 0), .3, 'mid')
def pixel(a, n, r):
    a.fill('navy'); P = static(PIXEL); rnd = random.Random(5)
    for _ in range(90):
        x, y = round(rnd.uniform(-3,72)*2)/2, round(rnd.uniform(-3,20)*2)/2
        if not (24 < x < 68 and 3 < y < 20): a.rect(x, y, .4, .4, 'bpline')
    for i in range(38): a.rect(-3+i*2, 23, 2, 5, 'dgreen'); a.rect(-3+i*2+(i%2), 23, 1, .8, 'lime')
    mark(a, 13, 11.8, 17); a.shape(text('SIST WORLD 1-1', 25.5, 6, 1.6, 27, fnt=P), 'yellow')
    for i in range(3):
        for y, row in enumerate(('01010','11111','11111','01110','00100')):
            for x, v in enumerate(row):
                if v == '1': a.rect(54.6+i*4+x*.6, 3.9+y*.5, .61, .51, 'hot')
    lab(a, n, r, 25.5, 13.6, 3.6, 41, 'white', 'mint', fnt=P, rc=1.7, gap=4.6)
def blueprint(a, n, r):
    a.fill('bpblue')
    for i in range(39): a.rect(-3+i*2, -3, .1 if i%5 else .2, 31, 'bpline')
    for i in range(16): a.rect(-3, -3+i*2, 76, .1 if i%5 else .2, 'bpline')
    a.shape(box(25.6,3.4,66.6,21.6), 'bpblue'); cx, cy = 13.2, 11.6; mark(a, cx, cy, 15.6)
    for x in (cx-7.8, cx+7.8): a.rect(x-.1, 12, .2, 10.2, 'white')
    a.rect(cx-7.8, 21.2, 15.6, .2, 'white')
    for s in (-1,1): a.shape(Polygon([(cx+s*7.8,21.3),(cx+s*6.3,20.8),(cx+s*6.3,21.8)]), 'white')
    M_ = static(MONO); a.shape(text('DWG SIST-26  SCALE 1:1', 26.3, 5.9, 1.45, 39, fnt=M_), 'white'); a.shape(box(25.5,3.3,66.7,21.7).difference(box(25.75,3.55,66.45,21.45)), 'white'); a.rect(25.5,7.1,41.2,.2,'white'); lab(a, n, r, 27.2, 14.4, 4.4, 38, 'white', rf=M_, gap=4.4, rc=1.9)
def station(a, n, r):
    a.fill('yellow'); a.shape(rr(2.6,2.6,67.4,22.4,.8).difference(rr(3.3,3.3,66.7,21.7,.4)), 'black'); mark(a, 13.2, 12.5, 16)
    a.shape(text('SIST JUNCTION', 24.2, 8, 2, 41, 120, 800), 'hot'); lab(a, n, r, 24.2, 14.8, 4.7, 41, 'black', gap=4.2)
def clapper(a, n, r):
    a.fill('char'); a.rect(-3,-3,76,8.6,'white'); a.shape(stripes(-3,73,-3,5.6,4.4,5), 'black'); a.rect(-3,5.6,76,.7,'hot'); mark(a, 13, 13.4, 15.8, .9)
    a.shape(text('SCENE SIST', 24.5, 10.3, 1.7, 25, 130, 750), 'yellow'); a.shape(text('TAKE 26', 66.5, 10.3, 1.7, 25, 130, 750, anchor=1), 'yellow'); a.rect(24.5,11.3,42,.18,'mid'); lab(a, n, r, 24.5, 17, 4.3, 42, 'white', gap=4.2, rc=1.9)
def diff(a, n, r):
    a.fill('white'); F = static(MONO); a.rect(-3,-3,76,8.8,'grey'); a.rect(-3,5.8,76,4.2,'ltred'); a.rect(-3,10,76,18,'ltgreen')
    a.shape(text('@@ sist/crew @@', 3.6, 4.7, 1.5, 40, fnt=F), 'char'); a.shape(text('- just a student', 3.6, 8.7, 1.6, 40, fnt=F), 'red'); a.shape(text('+', 3.6, 16.1, 2.6, fnt=F), 'dgreen'); a.shape(text('+', 3.6, 20.7, 2, fnt=F), 'dgreen')
    lab(a, n, r, 7, 16.4, 4.4, 37, 'char', 'dgreen', rf=F, gap=4.3, rc=1.9); mark(a, 57, 12.5, 18.4)
def metro(a, n, r):
    a.fill('white'); cols = ('blue','red','green','violet','orange')
    for i, c in enumerate(cols):
        k = i*1.5
        a.shape(A(line([(-6,4+k*.2+i*3.6),(13,12.5),(19+k*.4,12.5+(-1 if i<3 else 1)*3),(24, (3.6+k) if i < 3 else (17.4+(i-1)*1.5)),(76, (3.6+k) if i < 3 else (17.4+(i-1)*1.5))], .95)), c)
        for x in (36+i*7,): a.shape(circ(x, (3.6+k) if i < 3 else (17.4+(i-1)*1.5), .75), 'black'); a.shape(circ(x, (3.6+k) if i < 3 else (17.4+(i-1)*1.5), .45), 'white')
    mark(a, 13, 12.5, 17, 1, 'white'); lab(a, n, r, 26, 13.4, 4.2, 40.5, 'black', gap=3.6, rc=1.8)
def caution(a, n, r):
    a.fill('yellow'); a.shape(stripes(-3,73,-3,4,3,4), 'black'); a.shape(stripes(-3,73,21,28,3,4), 'black'); mark(a, 13, 12.5, 18.4, 1, 'yellow'); a.shape(text('CAUTION: SIST AT WORK', 25.5, 8, 1.7, 41, 130, 850), 'hot'); lab(a, n, r, 25.5, 14.1, 4.7, 41, 'black', gap=4.3)
def topo(a, n, r):
    import contourpy, numpy as np
    a.fill('teal'); X, Y = np.meshgrid(np.linspace(-3,73,305), np.linspace(-3,28,125)); rnd = random.Random(11); Z = 2.4*np.exp(-((X-13)**2+(Y-12.5)**2)/190)
    for _ in range(20): Z = Z+rnd.uniform(-.8,.9)*np.exp(-((X-rnd.uniform(-3,73))**2+(Y-rnd.uniform(-3,28))**2)/rnd.uniform(15,110))
    g = contourpy.contour_generator(X, Y, Z)
    for i, z in enumerate(np.arange(-2.4, 4, .13)):
        L = [LineString(l).buffer(.16 if i % 5 == 0 else .08) for l in g.lines(z) if len(l) > 3]
        if L: a.shape(A(unary_union(L)), 'teal2' if i % 5 else 'mint')
    t = text(n.upper(), 25.5, 13.6, 5, 41); q = text(r, 25.5, 18.2, 2.1, 41, 115, 700); s = text('SIST  12.87 N  80.22 E', 25.5, 6.4, 1.4, 41, fnt=static(INTER))
    a.shape(unary_union([t, q, s]).buffer(.75), 'teal'); a.shape(t, 'white'); a.shape(q, 'yellow'); a.shape(s, 'mint'); mark(a, 13, 12.5, 17.6, 1, 'teal')
def bauhaus(a, n, r):
    a.fill('cream'); y, h, x = 3.3, 8.4, 25.5; q = h/2
    def S(x, c1, c2): a.shape(circ(x+q, y+q/2+q/2, q).intersection(box(x, y, x+q*2, y+q)), c1); a.shape(circ(x+q, y+q, q).intersection(box(x, y+q, x+q*2, y+h)), c2)
    def S2(x, c1, c2): a.shape(circ(x+q, y+q/2, q/2).union(box(x+q, y, x+q*2, y+q)).union(circ(x+q/2, y+q/2, q/2)).union(box(x+q/2, y, x+q, y+q)), c1); a.shape(box(x, y+q, x+q*1.5, y+h).union(circ(x+q*1.5, y+q*1.5, q/2)), c2)
    S2(x, 'red', 'black'); a.rect(x+10.6, y, 4.2, h, 'blue'); S2(x+17, 'yellow', 'red'); a.rect(x+27.6, y, 13.4, 3.4, 'black'); a.shape(Polygon([(x+32.2,y+3.4),(x+36.4,y+3.4),(x+36.4,y+h),(x+32.2,y+h)]), 'blue')
    a.shape(A(circ(-3,28,9)), 'yellow'); mark(a, 13, 12.5, 18.4, .8, 'cream'); lab(a, n, r, 25.5, 17.4, 4, 41, 'black', gap=4.1)
def synth(a, n, r):
    a.fill('plum'); a.rect(-3,-3,76,8,'violet'); hz = 18.6
    sun = circ(13,12.5,11.6).difference(unary_union([box(-3,13.5+i*2.1,30,13.5+i*2.1+.35+.16*i) for i in range(6)])); a.shape(A(sun), 'orange'); a.shape(sun.intersection(box(-3,-3,30,9)), 'yellow'); a.rect(-3,hz,76,10,'black')
    L = [line([(35+k*3.2,hz),(35+k*12,28.5)], .22) for k in range(-14,15)]+[box(-3,hz+d,73,hz+d+.2) for d in (0,.7,1.7,3.1,5,7.4)]; a.shape(A(unary_union(L).intersection(box(-3,hz,73,28))), 'hot')
    mark(a, 13, 12.2, 16.4, .5, 'black'); lab(a, n, r, 26.5, 10.6, 5, 40, 'white', 'yellow', gap=4.5)
def player(a, n, r):
    a.fill('black'); a.rect(-3,-3,28,31,'hot'); mark(a, 12.6, 12.5, 17.8, .7); a.shape(text('NOW PLAYING: SIST', 28.5, 5.6, 1.5, 38, 125, 700), 'mid'); lab(a, n, r, 28.5, 11.8, 4.4, 38, 'white', 'grey', gap=3.6, rc=1.9)
    a.shape(rr(28.5,17.4,66.5,18,.3), 'char2'); a.shape(rr(28.5,17.4,53,18,.3), 'hot'); a.shape(circ(53,17.7,.75), 'white'); y = 20.9
    a.shape(Polygon([(46.7,y-1.2),(46.7,y+1.2),(48.7,y)]), 'white')
    for s in (-1,1): a.shape(Polygon([(47.5+s*5,y-.9),(47.5+s*5,y+.9),(47.5+s*6.5,y)]), 'white'); a.rect(47.5+s*6.7-.17, y-.9, .35, 1.8, 'white')
def truck(a, n, r):
    a.fill('dgreen')
    for y0, sg in ((-3,1),(28,-1)):
        for k, (d, c) in enumerate(((6.6,'red'),(5.5,'yellow'),(4.4,'blue'))):
            a.shape(A(unary_union([circ(-2+i*4.4, y0+sg*(d-1.9), 1.95-.3*k) for i in range(18)]+[box(-3,min(y0,y0+sg*(d-1.9)),73,max(y0,y0+sg*(d-1.9)))])), c)
        a.shape(A(unary_union([circ(-2+i*4.4, y0+sg*3.9, .45) for i in range(18)])), 'white')
    pet = lambda R, w, m, c, off=0: a.shape(A(unary_union([affinity.rotate(affinity.scale(circ(13+R,12.5,1), 2.3, w), 360/m*i+off, origin=(13,12.5)) for i in range(m)])), c)
    pet(9.2, 1.7, 16, 'yellow'); pet(8.7, 1.1, 16, 'red'); mark(a, 13, 12.5, 16.6, .4, 'white')
    a.shape(text('HORN OK SIST', 26.5, 7.5, 1.7, 39, 130, 850), 'white'); t = text(n.upper(), 26.5, 14.2, 4.8, 39.6, 135, 900); a.shape(affinity.translate(t, .45, .45), 'red'); a.shape(t, 'yellow'); a.shape(text(r, 26.5, 18.4, 2, 39, 115, 750), 'white')

NEW = [access, comic, cassette, vinyl, plate, news, pixel, blueprint, station, clapper, diff, metro, caution, topo, bauhaus, synth, player, truck]
def sheet(doc, path, cols=3, px=14, pages=None):
    import pymupdf; from PIL import Image, ImageDraw, ImageFont
    off = BLEED+K.M.SLUG; mm = M.MM; ps = list(doc)[slice(*(pages or (None,)))]; w, h, g, cap = W*px, H*px, 50, 34; rows = -(-len(ps)//cols)
    im = Image.new('RGB', (cols*w+(cols+1)*g, rows*(h+cap+g)+g), '#d9d9d6'); d = ImageDraw.Draw(im); ft = ImageFont.truetype('arialbd.ttf', 26)
    for i, p in enumerate(ps):
        m = p.get_pixmap(clip=pymupdf.Rect(off*mm, off*mm, (off+W)*mm, (off+H)*mm), matrix=pymupdf.Matrix(px/mm, px/mm)); t = Image.frombytes('RGB', (m.width, m.height), m.samples).resize((w, h)); x, y = g+i%cols*(w+g), g+i//cols*(h+cap+g); mk = Image.new('L', (w, h), 0); ImageDraw.Draw(mk).rounded_rectangle((0,0,w-1,h-1), 14, fill=255); im.paste(t, (x, y+cap), mk); d.text((x, y), f'{p.number+1}', '#333', font=ft)
    im.save(path)
