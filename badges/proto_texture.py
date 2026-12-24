"""Prototype image only: texture variations of design 2 (rings) and 4 (burst), all in the same pink."""
import numpy as np
from proto_2_4 import *
W2 = 1980; PINK = np.array([238,20,90.]); rng = np.random.default_rng(7)
C.update(z0=(0,0,0,0), z1=(0,0,0,100), z2=(0,0,0,50))
def shot(draw):
    M.DESIGNS = [lambda a, n, r: draw(a)]; return np.asarray(pic(M.build('Sai Charan','Vice President')[0], W2)).astype(float)
def blur(a, s, sy=None):
    fy, fx = np.fft.fftfreq(a.shape[0])[:,None], np.fft.rfftfreq(a.shape[1])[None]
    return np.fft.irfft2(np.fft.rfft2(a)*np.exp(-2*math.pi**2*((fx*s)**2+(fy*(s if sy is None else sy))**2)), s=a.shape)
def norm(a): a = a-a.mean(); return a/a.std()
def noise(sh, s, sy=None): return norm(blur(rng.standard_normal(sh), s, sy))
def light(h, k): gy, gx = np.gradient(h); return -(gx+gy)*k
def crumple(sh):      # flat folds, each catching the light its own way
    Y, X = np.mgrid[:sh[0],:sh[1]].astype(float); wx, wy = X+noise(sh, 40)*9, Y+noise(sh, 40)*9; out = np.zeros(sh)
    for n, k in ((26, 1.), (90, .6)):
        P = rng.uniform((-60,-60), (sh[1]+60, sh[0]+60), (n, 2)); D = np.full(sh, 1e9); I = np.zeros(sh, int)
        for q, (x, y) in enumerate(P): d = np.hypot(wx-x, wy-y); hit = d < D; D[hit] = d[hit]; I[hit] = q
        a = rng.uniform(0, 2*math.pi, n); b = rng.uniform(-1, 1, n)
        out += k*(b[I]*.7+((wx-P[I,0])*np.cos(a)[I]+(wy-P[I,1])*np.sin(a)[I])/150)
    return blur(out, 1.6)
def tex(k, T, S):   # T = letters 0..1, S = shade of the word 0, .5 or 1 ; returns RGB
    sh = T.shape; Y, X = np.mgrid[:sh[0],:sh[1]].astype(float); m = np.ones(sh); g = lambda f: PINK*np.clip(f, 0, 2.2)[...,None]
    def shade(f):     # f<1 darker, f>1 towards white
        f = f[...,None]; return np.clip(np.where(f <= 1, PINK*f, PINK+(255-PINK)*(f-1)), 0, 255)
    if k == 'half':
        p = 15; u, v = (X+Y)/p/1.414, (X-Y)/p/1.414; d = np.hypot(u-np.round(u), v-np.round(v)); r = .13+.36*blur(S, 4); return shade(1-.36*np.clip((r-d)*9, 0, 1))
    if k == 'emboss': return shade(1+np.clip(light(blur(T, 3.2), 3.2), -.45, .5)-.05*T+.012*noise(sh, .8))
    if k == 'crumple': h = crumple(sh); return shade((1-.24*S)*(1+np.clip(norm(h)*.085+np.clip(light(h, .35), -.12, .16), -.34, .34))+.01*noise(sh, .8))
    if k == 'fabric':
        p = 9; weave = np.where((np.floor(X/p)+np.floor(Y/p))%2 == 0, np.sin(X%p/p*math.pi), np.sin(Y%p/p*math.pi)); th = np.sin((X+Y*.55)/2.4); e = light(blur(T, 3), 2.6)
        return shade((1-T)*(.84+.18*weave)+T*(.68+.10*th-.10*S)+np.clip(e, -.3, .3)+.03*noise(sh, 1))
    if k == 'stamp': w = noise(sh, 2.2)+.9*noise(sh, 14)+.6*noise(sh, .9); ink = T*np.clip((1.05-w)*2.5, 0, 1); sp = np.clip((noise(sh, 1.5)-2.7)*3, 0, 1); return shade(1-(.17+.17*S)*ink-.2*sp)
    if k == 'engrave':
        p = 11; ph = (Y+16*np.sin(X/95)+7*np.sin(X/41+1))/p; d = np.abs(ph-np.round(ph)); r = .07+.27*blur(S, 2.2); return shade(1-.42*np.clip((r-d)*8, 0, 1))
    if k == 'spray': e = np.clip(blur(S, 3)*.9+.55*np.clip(blur(S, 26), 0, 1), 0, 1); return shade(1-.42*(rng.random(sh) < e*.62)-.10*(rng.random(sh) < .12))
    if k == 'brush': b = noise(sh, 90, .7)*.055+noise(sh, 25, .5)*.03; s = .13*np.sin((X-.5*Y)/330+.6); return shade((1+b+s)*(1-.22*S)+np.clip(light(blur(T, 1.6), 1.3), -.35, .4))
    if k == 'cut':
        sd = np.roll(blur(T, 9), (0, 0), (0, 1)); inner = np.clip(np.roll(1-T, (13, 11), (0, 1)), 0, 1); f = noise(sh, 1.3)*.018; edge = np.clip(light(blur(T, 1), .7), -.1, .35)
        return shade((1-T)*(1+f)+T*(.74-.08*S-.30*np.clip(blur(inner, 7), 0, 1)+f)+edge*(1-T))
    if k == 'glitch':
        out, y = S.copy(), 0
        while y < sh[0]: h = int(rng.integers(6, 60)); o = int(rng.normal(0, 26)) if rng.random() < .55 else 0; out[y:y+h] = np.roll(S[y:y+h], o, 1); y += h
        return shade(1-.32*out-.13*(Y%8 < 3)+.05*noise(sh, 60, .6)*(rng.random((sh[0], 1)) < .3))
    if k == 'concrete': base = .035*noise(sh, 60)+.03*noise(sh, 9)+.035*noise(sh, 1); pit = np.clip((noise(sh, 3.2)-2.1)*2, 0, 1); drip = np.clip((1.25-noise(sh, 3)*.8-noise(sh, 30)*.55)*2, 0, 1); return shade(1+base-.3*pit-.27*S*drip+np.clip(light(pit, .8), -.2, .25))
    if k == 'pixel':
        p = 14; q = S[p//2::p, p//2::p]; q = np.kron(q, np.ones((p, p)))[:sh[0],:sh[1]]; q = np.pad(q, ((0, sh[0]-q.shape[0]), (0, sh[1]-q.shape[1])), 'edge'); u, v = X%p-p/2, Y%p-p/2
        return shade((1-.34*q+.03*np.kron(rng.standard_normal((sh[0]//p+1, sh[1]//p+1)), np.ones((p, p)))[:sh[0],:sh[1]])*(1-.32*(np.maximum(abs(u), abs(v)) > p/2-1.6)))
LIST = [('2 / 1  Newspaper dots','half'), ('2 / 2  Pressed-up letters','emboss'), ('2 / 3  Crumpled paper','crumple'), ('2 / 4  Stitched fabric','fabric'), ('2 / 5  Worn rubber stamp','stamp'), ('2 / 6  Banknote lines','engrave'),
        ('4 / 1  Spray paint','spray'), ('4 / 2  Brushed metal','brush'), ('4 / 3  Cut-out paper','cut'), ('4 / 4  Glitchy screen','glitch'), ('4 / 5  Painted concrete','concrete'), ('4 / 6  Pixels','pixel')]
def go(i):
    global rng; rng = np.random.default_rng(20+i); mk = R if i < 6 else B; kw = dict(base=2.3, grow=.05) if i < 6 else dict(N=24)
    S = 1-shot(mk('z0', ('z1','z2'), **kw))[...,1]/255; S = S/S.max(); T = 1-shot(mk('z0', ('z1','z1'), **kw))[...,1]/255; T = T/T.max()
    fg = [shot(lambda a, b=b: (a.fill(b), end(a, 'Sai Charan', 'Vice President', 'white', 'white'))) for b in ('white','hot')]
    white, hot = np.array(fg[0][3,3]), np.array(fg[1][3,3]); al = 1-np.clip(((fg[0]-fg[1])@(white-hot))/((white-hot)@(white-hot)), 0, 1); al = al[...,None]
    bg = tex(LIST[i][1], T, S); sd = np.clip(blur(al[...,0], 9), 0, 1)[...,None]*.28; out = (bg*(1-sd))*(1-al)+(fg[1]-hot*(1-al))
    return Image.fromarray(np.clip(out, 0, 255).astype('uint8')).resize((990, round(990*T.shape[0]/W2)), Image.LANCZOS)
if __name__ == '__main__':
    with ProcessPoolExecutor(6) as ex: P = list(ex.map(go, range(12)))
    im = Image.new('RGB', (2120, 2690), '#d9d9d6'); d = ImageDraw.Draw(im); ft = ImageFont.truetype('arialbd.ttf', 32)
    for i, p in enumerate(P): x, y = 40+i//6*1050, 20+i%6*445; d.text((x, y), LIST[i][0], '#222', font=ft); im.paste(p, (x, y+50))
    im.save(OUT/'Textures of 2 and 4.png')
