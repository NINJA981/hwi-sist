"""Prototype image only: lettering variations of design 2. Left: background text. Right: name and role."""
from proto_2_4 import *
SERIF, PIXEL = static('playfair-display-latin-900-normal.woff2'), static('press-start-2p-latin-400-normal.woff2'); JB = static(MONO)
def bgtext(words, f=WIDE, sizes=(1.75,), grow=.035, lead=1.32):
    def d(a):
        a.fill('hot'); g_ = {w: glyphs(w, 1, f) for w in words}; L = len(words); ink, rad, i = Ink(a), 11.5, 0
        while rad < 70:
            full, want, first = 2*math.pi*rad, sizes[i%len(sizes)]+grow*(rad-11.5), i*2+i//3
            tot = lambda n: sum(g_[words[(first+j)%L]][1] for j in range(n)); n = min(range(2, 81, 2), key=lambda n: abs(full/tot(n)-want)); cap = full/tot(n); ang = -.5+i*.9
            for j in range(n):
                for q, x, wd in g_[words[(first+j)%L]][0]:
                    m = ang+wd*cap/rad/2; ang += wd*cap/rad; px, py = CX+rad*math.cos(m), CY+rad*math.sin(m)
                    if not q.is_empty and near(px, py): ink.add(HOT[j%2], put(q, x, wd, math.degrees(m)+90, px, py, cap))
            rad += cap*lead; i += 1
        ink.draw()
    return d
T = lambda a, t, y, cap, c, f=None, wd=135, wg=850, x=26, w=40.5: a.shape(text(t, x, y, cap, w, wd, wg, fnt=f), c)
def fit2(g, x0, y0, x1, y1): b = g.bounds; k, l = (x1-x0)/(b[2]-b[0]), (y1-y0)/(b[3]-b[1]); return affinity.affine_transform(g, [k,0,0,l,x0-b[0]*k,y0-b[1]*l])
def n_std(a): T(a, 'SAI CHARAN', 13.2, 5.3, 'white'); T(a, 'Vice President', 17.8, 2.2, 'white', wd=115, wg=750)
def n_tall(a): a.shape(fit2(text('SAI CHARAN', 26, 0, 5, 99, fnt=font(70,850)), 26, 4.6, 66.5, 15.6), 'white'); T(a, 'VICE PRESIDENT', 19.9, 2.1, 'white', wd=150, wg=700)
def n_stack(a): T(a, 'SAI', 10.6, 6.6, 'white', wd=150, wg=900); T(a, 'CHARAN', 18.3, 6.6, 'white', wd=150, wg=900); T(a, 'Vice President', 22.1, 1.9, 'black', wd=115, wg=750)
def n_code(a): T(a, 'sai_charan', 13, 5, 'white', JB); T(a, '> vice president', 17.8, 2.3, 'white', JB)
def n_serif(a): T(a, 'Sai Charan', 13.4, 5.6, 'white', SERIF); T(a, 'Vice President', 17.8, 2.1, 'white', wd=115, wg=600)
def n_pixel(a): T(a, 'SAI CHARAN', 13, 4.4, 'white', PIXEL); T(a, 'VICE PRESIDENT', 17.6, 2, 'white', PIXEL)
def n_label(a):
    for t, y, cap, bc, tc, wg in (('SAI CHARAN', 13.2, 4.7, 'char', 'white', 850), ('Vice President', 18.4, 2, 'white', 'hot', 750)):
        g = text(t, 26.8, y, cap, 38.6, 135 if wg > 800 else 115, wg); b = g.bounds; a.shape(box(b[0]-1.1, y-cap-1.1, b[2]+1.1, y+1.1), bc); a.shape(g, tc)
STD = bgtext(WORDS); LOW = [w.lower() if w != 'PR' else 'pr' for w in WORDS]
V3 = [('Background 1  Lowercase', bgtext(LOW, sizes=(1.9,), lead=1.62), n_std), ('Background 2  Big and small', bgtext(WORDS, sizes=(3.4, 1.2, 1.2), grow=.03, lead=1.3), n_std),
      ('Background 3  Thin letters', bgtext(WORDS, font(135,400), sizes=(2,)), n_std), ('Background 4  Code tags', bgtext(['<design/>','{content}','#events','technical()','[sponsorship]','&pr'], JB, sizes=(1.9,), lead=1.75), n_std),
      ('Background 5  Pixel letters', bgtext(WORDS, PIXEL, sizes=(1.7,), lead=1.4), n_std), ('Background 6  What the teams do', bgtext(['WE WRITE','WE DESIGN','WE BUILD','WE HOST','WE PITCH','WE SHARE'], sizes=(2,)), n_std),
      ('Name 1  Tall and huge', STD, n_tall), ('Name 2  Stacked', STD, n_stack), ('Name 3  Labels', STD, n_label), ('Name 4  Code', STD, n_code), ('Name 5  Classic serif', STD, n_serif), ('Name 6  Pixel', STD, n_pixel)]
def one3(i):
    def d(a, n, r): V3[i][1](a); mark(a, CX, CY, 17.8, .9); V3[i][2](a)
    M.DESIGNS = [d]; return pic(M.build('Sai Charan', 'Vice President')[0], 990)
if __name__ == '__main__':
    with ProcessPoolExecutor(6) as ex: P = list(ex.map(one3, range(12)))
    im = Image.new('RGB', (2120, 2690), '#d9d9d6'); d = ImageDraw.Draw(im); ft = ImageFont.truetype('arialbd.ttf', 32)
    for i, p in enumerate(P): x, y = 40+i//6*1050, 20+i%6*445; d.text((x, y), V3[i][0], '#222', font=ft); im.paste(p, (x, y+50))
    im.save(OUT/'Text variations.png')
