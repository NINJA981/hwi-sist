"""Prototype image only: variations of design 2 (rings) and 4 (burst)."""
from make_teams2 import *
from make2 import static, INTER, MONO
from PIL import Image, ImageDraw, ImageFont
C.update(b1=(96,84,0,26), b2=(93,79,0,11), p1=(80,92,0,24), p2=(76,86,0,10), g1=(92,35,85,34), g2=(91,30,82,24), h1=(0,95,48,45), h2=(0,95,48,62), o1=(0,72,100,10), o2=(0,64,98,3), r1=(20,100,70,60), r2=(12,95,55,28))
WIDE, TALL, THIN = font(115,800), font(70,850), font(135,450)
def words_of(f): return {w: glyphs(w, 1, f) for w in WORDS}
def ink_add(ink, cols, i, p, mode):
    if mode == 'line' or mode == 'mix' and i%2: p = p.boundary.buffer(.09)
    ink.add(cols[i%2], p)
def R(bg, cols, c=(CX,CY), r0=11.5, f=WIDE, mode='solid', base=1.75, grow=.035, lead=1.32):
    def d(a):
        a.fill(bg); g_, ink, rad, i = words_of(f), Ink(a), r0, 0
        while rad < 92:
            full, want, first = 2*math.pi*rad, base+grow*(rad-r0), i*2+i//3
            tot = lambda n: sum(g_[WORDS[(first+j)%6]][1] for j in range(n))
            n = min(range(2, 81, 2), key=lambda n: abs(full/tot(n)-want)); cap = full/tot(n); ang = -.5+i*.9
            for j in range(n):
                for q, x, wd in g_[WORDS[(first+j)%6]][0]:
                    m = ang+wd*cap/rad/2; ang += wd*cap/rad; px, py = c[0]+rad*math.cos(m), c[1]+rad*math.sin(m)
                    if not q.is_empty and near(px, py): ink_add(ink, cols, j, put(q, x, wd, math.degrees(m)+90, px, py, cap), mode)
            rad += cap*lead; i += 1
        ink.draw()
    return d
def B(bg, cols, c=(CX,CY), r0=10.9, N=30, f=WIDE, mode='solid', size=.72, swirl=0):
    def d(a):
        a.fill(bg); g_, ink = words_of(f), Ink(a)
        for j in range(N):
            rad, w = r0, j*2
            while rad < 92:
                for q, x, wd in g_[WORDS[w%6]][0]:
                    k = 2*math.pi*rad/N*size; k = k/(1-wd*k/4/rad) if wd*k < rad else k; m = rad+wd*k/2; th = 2*math.pi*j/N+swirl*(m-r0); px, py = c[0]+m*math.cos(th), c[1]+m*math.sin(th)
                    rad += wd*k*(math.cos(math.atan(m*swirl)) if swirl else 1)
                    if not q.is_empty and near(px, py, 9): ink_add(ink, cols, w, put(affinity.translate(q, 0, .5), x, wd, math.degrees(th+math.atan(m*swirl)), px, py, k), mode)
                w += 1
        ink.draw()
    return d
HOT = ('t1','t2')
V = [('2A  Rings from the right corner', R('hot', HOT, (72,-2), 3, base=1.6, grow=.05), 'white','white'),
     ('2B  Outlined, on black', R('dk', ('h1','h1'), mode='line', base=2.2), 'white','yellow'),
     ('2C  Tall narrow letters, yellow', R('yellow', ('y1','y2'), f=TALL, base=2.8, grow=.05), 'black','black'),
     ('2D  Arches from below, white', R('white', ('w1','w2'), (46,34), 4, base=2.3, grow=.03), 'char','hot'),
     ('2E  Code letters, blue', R('blue', ('b1','b2'), f=static(MONO), base=1.9), 'white','yellow'),
     ('2F  Solid and outline mix, dark red', R('maroon', ('r1','r2'), mode='mix', base=2.3, grow=.05), 'white','white'),
     ('4A  Burst from the bottom right', B('hot', HOT, (74,29), 4, 44), 'white','white'),
     ('4B  Outlined, on black', B('dk', ('h1','h1'), mode='line', N=26), 'white','yellow'),
     ('4C  Tall narrow letters, yellow', B('yellow', ('y1','y2'), f=TALL, N=26, size=.85), 'black','black'),
     ('4D  Swirl, purple', B('purple', ('p1','p2'), N=30, swirl=.018), 'white','yellow'),
     ('4E  Falling from the top, white', B('white', ('w1','w2'), (46,-9), 5, 40), 'char','hot'),
     ('4F  Code letters, green', B('green', ('g1','g2'), f=static(MONO), N=34), 'white','yellow')]
def one(i):
    t, bg, c1, c2 = V[i]
    def d(a, n, r): bg(a); end(a, n, r, c1, c2)
    M.DESIGNS = [d]; return pic(M.build('Sai Charan', 'Vice President')[0], 990)
if __name__ == '__main__':
    with ProcessPoolExecutor(6) as ex: P = list(ex.map(one, range(12)))
    im = Image.new('RGB', (2120, 2690), '#d9d9d6'); d = ImageDraw.Draw(im); ft = ImageFont.truetype('arialbd.ttf', 32)
    for i, p in enumerate(P): col, row = i//6, i%6; x, y = 40+col*1050, 20+row*445; d.text((x, y), V[i][0], '#222', font=ft); im.paste(p, (x, y+50))
    im.save(OUT/'Variations of 2 and 4.png')
