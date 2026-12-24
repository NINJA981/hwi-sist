"""One image: the chosen badge (01 Rings) for everyone."""
from make_teams2 import *
from PIL import Image
def b(p): M.DESIGNS = [lambda a, n, r: rings(a, n, r, '')]; return pic(M.build(p[0], p[1])[0], 1000)
if __name__ == '__main__':
    with ProcessPoolExecutor(6) as ex: P = list(ex.map(b, crew()))
    h = P[0].height; im = Image.new('RGB', (3*1050+50, 5*(h+50)+50), '#d9d9d6')
    for i, p in enumerate(P): im.paste(p, (50+i%3*1050, 50+i//3*(h+50)))
    im.save(OUT/'Rings, whole team.png')
