"""Six join-up sets: every badge works alone, all fifteen together make one picture.   Run: python make_joinup.py
Sets 1-4: 3 across, 5 down, in page order. Set 5: any order. Set 6: one long row, engine first."""
import heapq, json, math, random, re, subprocess
import pymupdf
from make_all import *
ROWS, COLS, SLUG, MM = 5, 3, M.SLUG, M.MM; MW, MH = COLS*W, ROWS*H; TEAM = {'':'hot','content':'blue','design':'red','tech':'green','events':'violet','pr':'orange'}
def crew():
    js = "const fs=require('fs');const {PEOPLE,WALL}=new Function(fs.readFileSync(process.argv[1],'utf8')+';return{PEOPLE,WALL}')();const y=JSON.parse(fs.readFileSync(process.argv[2]));console.log(JSON.stringify([...PEOPLE.filter(p=>p.published&&y.includes(p.name)).map(p=>[p.name,p.role,p.team]),...WALL.filter(n=>y.includes(n)).map(n=>[n,'Crew',''])]))"
    return json.loads(subprocess.check_output(['node','-e',js,str(HERE.parent/'prototype/team-data.js'),str(HERE.parent/'app/public-names.json')], encoding='utf-8'))
TH = 13.6                # name tag height; the official logo inside it is 12.6 mm wide
def tag_text(n, r):
    ws = n.upper().split(); g = []
    if len(n) > 12 and len(ws) > 1:
        k = min(range(1, len(ws)), key=lambda k: abs(len(' '.join(ws[:k]))-len(' '.join(ws[k:])))); two = (' '.join(ws[:k]), ' '.join(ws[k:]))
        g = [text(two[0], 0, 4.5, 2.9, 30, 125), text(two[1], 0, 8.2, 2.9, 30, 125), text(r, 0, 11.2, 1.65, 31, 115, 700)]
    else: g = [text(n.upper(), 0, 6.6, 3.5, 30, 125), text(r, 0, 10.2, 1.75, 31, 115, 700)]
    return unary_union(g)
def tag_box(n, r, side, pos):
    w = 14.6+tag_text(n, r).bounds[2]+3.4; x = {'L':3.1, 'C':35-w/2, 'R':66.9-w}[side]; y = 3.1 if pos == 'T' else 25-3.1-TH
    return x, y, w
def tag(a, n, r, side='L', pos='B', bg='white', fg='black'):
    x, y, w = tag_box(n, r, side, pos); a.shape(rr(x, y, x+w, y+TH, TH/2-.01), bg); mark(a, x+TH/2, y+TH/2, 12.6); a.shape(affinity.translate(tag_text(n, r), x+14.6, y), fg)
# where each set keeps its name tags: one letter per column (left, centre, right), one per row (top, bottom)
PLACE = {'bars':('LRR','TTBTB'), 'chennai':('LRR','TBTBB'), 'peacock':('LRR','TTTBB'), 'circuit':('LLR','TTBBB')}
def spot(k, i): return PLACE[k][0][i%COLS], PLACE[k][1][i//COLS]
def big(a, c): a.rect(-4, -4, MW+8, MH+8, c)

def m_bars(a):           # the crossbar and the foot sit in the gaps between name tags
    big(a, 'black'); w = 128; g = whole(105, 50, w)
    for i in range(24, 0, -1): a.shape(g.buffer(i*4.2, quad_segs=12).intersection(box(-4,-4,MW+4,MH+4)), 'char' if i % 2 else 'black')
    for q, c in parts(105, 50, w): a.shape(q, c)
def m_chennai(a):        # sunrise on the Marina, after the all-nighter
    big(a, 'plum')
    for y, c in ((16,'violet'),(34,'hot2'),(52,'hot'),(68,'orange'),(82,'yellow')): a.rect(-4, y, MW+8, 130, c)
    a.shape(circ(112, 72, 40).difference(unary_union([box(60, 72+i*6, 160, 73.2+i*6+i*.6) for i in range(5)])), 'cream'); hz = 95
    rnd = random.Random(9); x = -4
    while x < MW+4: w = rnd.uniform(5,11); a.rect(x, hz-rnd.uniform(4,14), w+.1, 30, 'plum'); x += w
    gx = 70; w, y = 46, hz    # gopuram
    a.rect(gx-25, hz-9, 50, 10, 'black'); a.shape(rr(gx-4, hz-8, gx+4, hz+4, 3.5), 'orange'); y -= 9
    for i in range(8):
        h = 6.8-.35*i; w2 = w-4.1; a.poly([[(gx-w/2+1,y),(gx+w/2-1,y),(gx+w2/2,y-h+.9),(gx-w2/2,y-h+.9)]], 'black'); a.rect(gx-w2/2-1.3, y-h, w2+2.6, 1.1, 'black'); m = max(2, int(w2//5))
        for j in range(m): X = gx-w2/2+w2*(j+.5)/m; a.shape(rr(X-.75, y-h+1.7, X+.75, y-1.1, .7), 'yellow' if (i+j) % 3 else 'hot')
        y -= h; w = w2
    a.shape(rr(gx-w/2-1, y-5, gx+w/2+1, y+3, 3.4), 'black')
    for j in range(5): X = gx-5+j*2.5; a.shape(circ(X, y-5.6, .85), 'yellow'); a.poly([[(X-.35,y-6),(X+.35,y-6),(X,y-8.6)]], 'yellow')
    lx = 153.5; top = 33        # lighthouse
    a.poly([[(lx-2,top-4),(-4,4),(-4,22)]], 'violet') if False else None
    for i in range(8):
        y0 = top+i*8.2; f = lambda yy: 4.2+(yy-top)*.055; y1 = min(y0+8.2, hz); a.poly([[(lx-f(y0),y0),(lx+f(y0),y0),(lx+f(y1),y1+.1),(lx-f(y1),y1+.1)]], 'red' if i % 2 == 0 else 'white')
    a.rect(lx-6.5, top-1.6, 13, 1.8, 'black'); a.rect(lx-3.4, top-8, 6.8, 6.6, 'yellow')
    for d in (-3.4,-.3,2.8): a.rect(lx+d, top-8, .6, 6.6, 'black')
    a.poly([[(lx-5,top-8),(lx+5,top-8),(lx,top-13)]], 'red')
    for px, ph, s in ((38,21,1),(133,21,-1),(196,21,-1)):    # palms
        c = [(px+s*4*(t/10)**2, hz+2-ph*t/10) for t in range(11)]; a.shape(line(c, 1.3), 'black'); tx, ty = c[-1]
        for k in range(8): th = math.radians(-200+k*31); a.shape(affinity.rotate(affinity.scale(circ(tx+6, ty, 1), 6.3, 1.05), math.degrees(th), origin=(tx,ty)), 'black')
    for i, c in enumerate(('navy','blue_d','blue','navy','blue_d')):    # sea
        y = hz+i*6.6; f = lambda x: y+1.3*math.sin(x*.24+i*1.7); xs = [-4+k for k in range(int(MW)+9)]
        a.poly([[(x, f(x)) for x in xs]+[(MW+4,MH+4),(-4,MH+4)]], c); a.shape(LineString([(x, f(x)) for x in xs]).buffer(.28), 'pink' if i < 2 else 'sky')
    for bx, by, s in ((60,107,1.15),(148,109,1)): a.poly([[(bx-9*s,by),(bx+9*s,by),(bx+6*s,by+3.6*s),(bx-6*s,by+3.6*s)]], 'red'); a.poly([[(bx-.5,by-.6),(bx-.5,by-15*s),(bx+8.5*s,by-.6)]], 'white'); a.poly([[(bx-1.4,by-.6),(bx-1.4,by-11*s),(bx-6.5*s,by-.6)]], 'yellow')
    a.shape(rr(38,17.6,116,29.6,1), 'white'); a.shape(text('HWI SIST', 77, 27.5, 7.8, 72, 150, 900, anchor=.5), 'hot'); a.shape(line([(116,24),(126,24)], .4), 'white')
    P = lambda q: [(124+(u-141)*1.2, 24+(v-30.5)*1.2) for u, v in q]
    a.shape(rr(124,21.7,142,26.3,2.25), 'yellow'); a.poly([P([(146,30),(151,30),(147.5,35.5),(144.5,35.5)])], 'yellow_d'); a.poly([P([(141,29.6),(145,29.4),(141.4,25.6),(140,25.6)])], 'yellow_d'); a.shape(circ(142.5,24,.9), 'black'); a.rect(142.9,20,.6,8,'white')
def m_peacock(a):
    big(a, 'night'); cx, cy = 71, 120; rnd = random.Random(2)
    for k, R in enumerate((160,144,128,112,96,80,64,48,33)):
        m = int(math.pi*R/11.5); base = 'dgreen' if k % 2 == 0 else 'teal2'
        for i in range(-1, m+2):
            th = math.pi+(i+(.5 if k % 2 else 0))*math.pi/m; deg = math.degrees(th); dr = lambda g: affinity.rotate(g, deg, origin=(cx,cy)); el = lambda r, u, v, off=0: dr(affinity.scale(circ(cx+r+off, cy, 1), u, v)); s = .72+.28*min(1,R/112)
            for g, c in ((dr(Polygon([(cx+R*.45,cy-.4),(cx+R,cy-5*s),(cx+R,cy+5*s),(cx+R*.45,cy+.4)])), base),(el(R,9.6*s,6.5*s),base),(el(R,8*s,5*s,.6),'lime' if k % 2 else 'gold'),(el(R,6.4*s,4*s,1),'orange' if k % 2 else 'teal'),(el(R,4.8*s,3.1*s,1.3),'sky'),(el(R,3.1*s,2.1*s,1.7),'navy')):
                g = g.intersection(box(-4,-4,MW+4,MH+4)); a.shape(g, c)
    B = lambda t: ((1-t)**3*70+3*t*(1-t)**2*82+3*t*t*(1-t)*58+t**3*70, (1-t)**3*132+3*t*(1-t)**2*106+3*t*t*(1-t)*90+t**3*66)
    body = unary_union([circ(*B(t/40), 18-12.6*(t/40)**.75) for t in range(41)]+[circ(69.4,64.5,7.6)]); a.shape(body.buffer(1.3), 'night'); a.shape(body, 'blue')
    for t in range(3, 34, 3):
        X, Y = B(t/40); rad = 18-12.6*(t/40)**.75
        for j in (-1,0,1): a.shape(circ(X+j*rad*.52+(t%2)*.8, Y, .95), 'sky')
    for k in range(5): th = math.radians(-128+k*19); e = (70.5+16*math.cos(th), 60+16*math.sin(th)); a.shape(line([(70.5,59),e], .7), 'sky'); a.shape(circ(*e, 2.1), 'gold'); a.shape(circ(*e, 1.05), 'navy')
    a.poly([[(63.2,62),(63,67.4),(53.4,66.4)]], 'gold'); a.shape(affinity.scale(circ(67,63,1), 3.3, 2.1), 'white'); a.shape(circ(66.8,63,1.4), 'black')
def m_circuit(a, people):   # fifteen name tags, fifteen live wires, one chip
    big(a, 'char'); p = 2.5; nx, ny = int(MW/p)+4, int(MH/p)+4; X = lambda i: -4+p*i+.25; chip = box(60,42.4,150,57.6); D = [(1,0),(1,1),(0,1),(-1,1),(-1,0),(-1,-1),(0,-1),(1,-1)]
    boxes = [(lambda t, i: box(i%COLS*W+t[0], i//COLS*H+t[1], i%COLS*W+t[0]+t[2], i//COLS*H+t[1]+TH))(tag_box(n, r, *spot('circuit', i)), i) for i, (n, r, _) in enumerate(people)]
    blocked = {(i,j) for i in range(nx) for j in range(ny) if any(b.buffer(.9).contains(Point(X(i),X(j))) for b in boxes+[chip])}; inside = {(i,j) for i in range(nx) for j in range(ny) if 0 < X(i) < MW and 0 < X(j) < MH}
    near = lambda b: [(i,j) for i, j in inside-blocked if b.distance(Point(X(i),X(j))) < 2.9]
    ends = set(near(chip)); starts = [set(near(b))-ends for b in boxes]; order = sorted(range(15), key=lambda i: boxes[i].distance(chip)); best = None
    def route(src, occ, diag):
        h = [(0, 0, s, -1, None) for s in src if s not in occ]; heapq.heapify(h); seen = {}; c = 0
        while h:
            d, _, u, dr, prev = heapq.heappop(h)
            if (u, dr) in seen: continue
            seen[(u, dr)] = prev
            if u in ends:
                path, st = [], (u, dr)
                while st: path.append(st[0]); st = seen[st]
                return path[::-1]
            for k, (x, y) in enumerate(D):
                v = (u[0]+x, u[1]+y)
                if v not in inside or v in blocked or v in occ or dr >= 0 and min((k-dr)%8, (dr-k)%8) > 1: continue
                if x and y and frozenset(((v[0],u[1]),(u[0],v[1]))) in diag: continue
                c += 1; heapq.heappush(h, (d+math.hypot(x, y)+(.35 if k != dr and dr >= 0 else 0), c, v, k, (u, dr)))
    for seed in range(60):
        rnd = random.Random(seed); occ, diag, nets = set(), set(), {}; o = sorted(order, key=lambda i: boxes[i].distance(chip)+rnd.uniform(0, 3+seed))
        for i in o:
            q = route(starts[i], occ, diag)
            if not q: break
            nets[i] = q; occ |= set(q); diag |= {frozenset(e) for e in zip(q, q[1:]) if e[0][0] != e[1][0] and e[0][1] != e[1][1]}
        if len(nets) == 15: best = nets; break
    assert best, 'not every badge could be wired'
    rnd = random.Random(21); free = [(i,j) for i in range(nx) for j in range(ny) if (i,j) not in occ and not chip.buffer(.9).contains(Point(X(i),X(j)))]; rnd.shuffle(free); ok = set(free); dim = []
    for s in free:
        if s not in ok: continue
        ok.discard(s); q = [s]; k = rnd.randrange(8)
        for _ in range(13):
            for t in (k, k, (k+1)%8, (k-1)%8):
                v = (q[-1][0]+D[t][0], q[-1][1]+D[t][1]); e = (q[-1], v); dg = D[t][0] and D[t][1]
                if v in ok and not (dg and frozenset(((v[0],e[0][1]),(e[0][0],v[1]))) in diag):
                    q.append(v); ok.discard(v); k = t if rnd.random() < .8 else (t+rnd.choice((1,-1)))%8
                    if dg: diag.add(frozenset(e))
                    break
            else: break
        if len(q) > 2: dim.append([(X(i),X(j)) for i, j in q])
    for q in dim:
        a.shape(line(q, .4, 1), 'char2')
        for e in (q[0], q[-1]): a.shape(circ(*e, .75), 'char2'); a.shape(circ(*e, .32), 'char')
    from shapely.ops import nearest_points
    for i, q in best.items():
        pts = [(X(u),X(v)) for u, v in q]; b0 = nearest_points(boxes[i].buffer(-1.5), Point(pts[0]))[0]; b1 = nearest_points(chip.buffer(-.5), Point(pts[-1]))[0]; c = ('hot','gold','mint')[i%3]
        a.shape(line([(b0.x,b0.y)]+pts+[(b1.x,b1.y)], 1, 1), c); a.shape(circ(b1.x, b1.y, 1.2), c)
    a.shape(rr(60,42.4,150,57.6,1.6), 'gold'); a.shape(rr(60.9,43.3,149.1,56.7,1), 'black'); a.shape(text('SIST', 105, 55.2, 10.4, 80, 150, 900, anchor=.5), 'white')

ALT = ('hot','blue','green','violet','orange')
def flow(a, i, c):        # line ends always meet the edge at the same places, so any badge fits any other
    a.fill(c); rnd = random.Random(100+i); s = 5; out = []
    for x in range(14):
        for y in range(5):
            X, Y = x*s, y*s; cs = ((X,Y),(X+s,Y+s)) if rnd.random() < .5 else ((X+s,Y),(X,Y+s))
            for q in cs: out.append(circ(*q, s/2+.8).difference(circ(*q, s/2-.8)).intersection(box(X-.01,Y-.01,X+s+.01,Y+s+.01)))
    for x in range(14): out += [box(x*s+1.7,-4,x*s+3.3,.02), box(x*s+1.7,24.98,x*s+3.3,29)]
    for y in range(5): out += [box(-4,y*s+1.7,.02,y*s+3.3), box(69.98,y*s+1.7,74,y*s+3.3)]
    a.shape(A(unary_union(out)), 'white' if c != 'yellow' else 'black')
def coach(a, i, n, r, c, last):   # one train, one coach each
    a.fill('mint'); a.rect(-3,21,76,10,'char'); a.rect(-3,23.1,76,.5,'grey'); a.rect(-3,2,76,.22,'char')
    for k in range(13): a.rect(-3+k*6, 24, 3, 5, 'wood')
    if i: a.rect(-3.1, 7, 6, 12.5, 'char')
    if i != last: a.rect(67, 7, 6.1, 12.5, 'char')
    body = rr(1.6,4,68.4,20.6,1.2)
    if i == 0: body = Polygon([(10.5,4),(68.4,4),(68.4,20.6),(1.6,20.6),(1.6,14.5),(4,9)]).buffer(-.8).buffer(.8, quad_segs=12)
    for x in (9,16,54,61): a.shape(circ(x,21.1,2), 'black'); a.shape(circ(x,21.1,.8), 'grey')
    a.shape(body, c); a.shape(body.intersection(box(0,18.6,70,21)), 'white'); a.rect(28 if i else 30,2.9,12,1.2,'char2'); a.shape(line([(31,3),(34,2.1),(37,3)], .3), 'char'); lx = 11 if i else 14; mark(a, lx, 11.6, 12.4, .5, 'white'); X = lx+8
    ch = 'HACK WITH INDIA'[i]; R_ = 54.6          # one letter each; the two spaces carry SIST
    a.shape(rr(X,5.4,X+9.5,8.3,.3), 'black'); a.shape(text('SIST', X+4.75, 7.65, 1.6, 8, 120, 850, anchor=.5), 'yellow')
    for k in range(3):
        x = X+10.6+k*8; x1 = min(x+7, R_-1)
        if x1-x > 4: a.shape(rr(x,5.4,x1,8.3,.5), 'white'); a.shape(circ(x+2.3,7.3,.85).union(rr(x+1,7.6,x+3.6,8.3,.3)), 'char2') if (k+i) % 3 else None
    a.shape(rr(R_,5.2,66.6,18,.9), 'white'); m = (R_+66.6)/2
    if ch == ' ': a.shape(text('SI', m, 11, 4.4, 10, 120, 900, anchor=.5), 'black'); a.shape(text('ST', m, 16.7, 4.4, 10, 120, 900, anchor=.5), 'black')
    else:
        g = text(ch, 0, 0, 9.6, 10.4, 120, 900); b = g.bounds; a.shape(affinity.translate(g, m-(b[0]+b[2])/2, 11.6-(b[1]+b[3])/2), 'black')
    t = tag_text(n, r); a.shape(affinity.translate(affinity.scale(t, min(1, (R_-1.2-X)/t.bounds[2]), .82 if len(n) > 12 else 1, origin=(0,0)), X, 8.05 if len(n) > 12 else 6.7), 'white')

def page(doc, streams):
    off = BLEED+SLUG; pw, ph = (W+2*off)*MM, (H+2*off)*MM; pg = doc.new_page(width=pw, height=ph); pg.set_contents(streams[0]); doc.xref_set_key(pg.xref, 'Contents', '['+' '.join(f'{x} 0 R' for x in streams)+']')
    b = lambda e: f'[{(off-e)*MM:.3f} {(off-e)*MM:.3f} {pw-(off-e)*MM:.3f} {ph-(off-e)*MM:.3f}]'; doc.xref_set_key(pg.xref, 'TrimBox', b(0)); doc.xref_set_key(pg.xref, 'BleedBox', b(BLEED))
def stream(doc, s): x = doc.get_new_xref(); doc.update_object(x, '<<>>'); doc.update_stream(x, s.encode()); return x
def build_all(people):
    doc = pymupdf.open(); off = BLEED+SLUG; ph = (H+2*off)*MM; open_ = f'q {MM} 0 0 {-MM} {off*MM} {ph-off*MM} cm q {-BLEED} {-BLEED} {W+2*BLEED} {H+2*BLEED} re W n q '
    mk = [z for x in (0,W) for z in ((x,-off,x,-BLEED-.5),(x,H+BLEED+.5,x,H+off))]+[z for y in (0,H) for z in ((-off,y,-BLEED-.5,y),(W+BLEED+.5,y,W+off,y))]; end = ' Q 0 0 0 1 K .09 w [] 0 d '+' '.join(f'{p} {q} m {u} {v} l S' for p,q,u,v in mk)+' Q'
    for key, fn in (('bars',m_bars),('chennai',m_chennai),('peacock',m_peacock),('circuit',lambda a: m_circuit(a, people))):
        a = Art(); fn(a); art = stream(doc, '\n'.join(a.ops)+' Q ')     # the picture is stored once and shared by its 15 pages
        for i, (n, r, t) in enumerate(people): b = Art(); tag(b, n, r, *spot(key, i)); page(doc, [stream(doc, open_+f'1 0 0 1 {-(i%COLS)*W} {-(i//COLS)*H} cm '), art, stream(doc, '\n'.join(b.ops)+end)])
    for i, (n, r, t) in enumerate(people): b = Art(); flow(b, i, ALT[(i*2+i//3) % 5]); tag(b, n, r, 'L', 'T' if i % 2 else 'B', 'black', 'white'); page(doc, [stream(doc, open_+'\n'.join(b.ops)+' Q'+end)])
    for i, (n, r, t) in enumerate(people): b = Art(); coach(b, i, n, r, TEAM[t], len(people)-1); page(doc, [stream(doc, open_+'\n'.join(b.ops)+' Q'+end)])
    return doc
SETS = [('The Big HWI', 'Five team colours and one yellow I: the logo is only whole when all fifteen of us are here.', 'Three across, five down, in this order.'),
        ('Marina Sunrise', 'The sun coming up over Chennai after an all-night build: nobody holds the whole sunrise alone.', 'Three across, five down, in this order.'),
        ('Peacock', 'One feather is pretty; the whole tail, India\u2019s national bird in full display, takes everyone.', 'Three across, five down, in this order.'),
        ('Circuit', 'Every name tag has its own live wire into SIST: take one badge away and a wire goes dead.', 'Three across, five down, in this order.'),
        ('Flow', 'No first and no last: the lines meet in any order, so there is always room for the next person.', 'Any order, any number, any shape of grid. This is one example.'),
        ('SIST Express', 'Fifteen coaches, one letter each: only the full train spells HACK WITH INDIA.', 'One long row, engine first. Wrapped into three lines here.')]
def cell(s, i): return (i%5, i//5, 5, 3) if s == 5 else (i%3, i//3, 3, 5)
def overview(doc, path, px=8, gap=6):
    from PIL import Image, ImageDraw, ImageFont
    off = BLEED+SLUG; w, h = W*px, H*px; bw, bh = 3*w+2*gap, 5*h+4*gap; g = 70; ft = ImageFont.truetype('arialbd.ttf', 44); im = Image.new('RGB', (2*bw+3*g, 3*(bh+70)+4*g), '#d9d9d6'); d = ImageDraw.Draw(im)
    for s in range(6):
        ox, oy = g+(s%2)*(bw+g), g+(s//2)*(bh+70+g); d.text((ox, oy), f'{s+1}  {SETS[s][0]}', '#222', font=ft); k = .6 if s == 5 else 1
        for i in range(15):
            x, y, *_ = cell(s, i); m = doc[s*15+i].get_pixmap(clip=pymupdf.Rect(off*MM,off*MM,(off+W)*MM,(off+H)*MM), matrix=pymupdf.Matrix(px/MM,px/MM)); t = Image.frombytes('RGB',(m.width,m.height),m.samples).resize((round(w*k),round(h*k)), Image.LANCZOS)
            im.paste(t, (ox+round(x*(w*k+(gap if s < 5 else 0))), oy+70+round(y*(h*k+(gap if s < 5 else 40)))))
    im.save(path)
def assembly(doc, people, path):
    out = pymupdf.open(); off = BLEED+SLUG; clip = pymupdf.Rect(off*MM,off*MM,(off+W)*MM,(off+H)*MM)
    for s, (name, why, how) in enumerate(SETS):
        pg = out.new_page(width=842, height=595); T = lambda x, y, t, z, b=False, c=(.1,.1,.1): pg.insert_text((x, y), t.replace('\u2019', "'"), fontsize=z, fontname='hebo' if b else 'helv', color=c); T(40, 46, f'{s+1}. {name}', 22, True); T(40, 66, why, 11.5); T(40, 82, how, 10, c=(.4,.4,.4))
        cols, rows = cell(s, 0)[2:]; bw = 762 if s == 5 else 545; k = bw/cols; hh = k*H/W; gp = 14 if s == 5 else 1.5; y0 = 100
        for i in range(15): x, y, *_ = cell(s, i); pg.insert_image(pymupdf.Rect(40+x*k+(.7 if s < 5 else 0), y0+y*(hh+gp), 40+(x+1)*k-(.7 if s < 5 else 0), y0+y*(hh+gp)+hh), stream=doc[s*15+i].get_pixmap(clip=clip, dpi=250).tobytes('jpeg', 90))
        mx, my, cw, chh = (40, 390, 152, 38) if s == 5 else (604, 100, 66, 44) 
        T(mx, my-6 if s == 5 else my-6, 'Which badge goes where (PDF page number)', 9, True)
        for i, (n, r, _) in enumerate(people):
            x, y, *_ = cell(s, i); R = pymupdf.Rect(mx+x*cw, my+y*chh, mx+(x+1)*cw, my+(y+1)*chh); pg.draw_rect(R, color=(.3,.3,.3), width=.6); T(R.x0+4, R.y0+15, str(s*15+i+1), 13, True); words = n.split(); 
            pg.insert_textbox(pymupdf.Rect(R.x0+3, R.y0+18, R.x1-2, R.y1), n, fontsize=9 if s == 5 else 6.6, fontname='helv')
    out.save(path, deflate=True, garbage=3)
if __name__ == '__main__':
    P_ = crew(); assert len(P_) == 15, len(P_); doc = build_all(P_); assert len(doc) == 90; doc.save(HERE/'hwi-joinup-badges.pdf', deflate=True, garbage=1); overview(doc, HERE/'hwi-joinup-preview.png'); assembly(doc, P_, HERE/'hwi-joinup-assembly.pdf')
