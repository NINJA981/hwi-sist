"""Every design for every crew member.   Run: python make_everyone.py   ->  everyone/<name>.pdf (41 pages each) and everyone/ALL.pdf"""
import re, sys
from concurrent.futures import ProcessPoolExecutor
import pymupdf
from make_joinup import crew, HERE
OUT = HERE/'everyone'
def one(job):
    i, n, r = job; import make_all as A; A.M.DESIGNS = A.CREATIVE+A.OFFICIAL; doc = A.M.build(n, r)
    with pymupdf.open(HERE/'hwi-joinup-badges.pdf') as j:
        for s in range(6): doc.insert_pdf(j, from_page=s*15+i, to_page=s*15+i)
    p = OUT/f"{i+1:02} {re.sub(r'[^A-Za-z ]', '', n)}.pdf"; doc.save(p, deflate=True, garbage=3); return p, len(doc)
if __name__ == '__main__':
    OUT.mkdir(exist_ok=True); P = [(i, n, r) for i, (n, r, _) in enumerate(crew())]
    with ProcessPoolExecutor(8) as ex: made = list(ex.map(one, P))
    al = pymupdf.open(); toc = []
    for (p, k), (_, n, r) in zip(made, P): toc.append([1, f'{n}, {r}', len(al)+1]); al.insert_pdf(pymupdf.open(p)); print(p.name, k)
    al.set_toc(toc); al.save(OUT/'ALL.pdf', deflate=True, garbage=1); print('ALL', len(al))
