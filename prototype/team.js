{
const $=s=>document.querySelector(s),el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const team=p=>TEAMS.find(t=>t.id==p.team)||{name:'Core team',c:'#fac800',t:'#09090b'};
const nm=p=>p.published&&p.name?p.name:'Name on its way';
// each piece draws itself now, and again once the crew's own photos and answers arrive
const live=[],draw=f=>{live.push(f);f()};
const arrow='<svg viewBox="0 0 17 21" aria-hidden="true"><path d="M2 1V17L6.5 13 9.5 20 12.5 18.7 9.6 12H15.5Z" fill="#fff"/></svg>';
const photo=(box,p)=>{const t=team(p);box.replaceChildren();box.style.setProperty('--c',t.c);box.style.setProperty('--t',t.t);
 if(p.published&&p.photo){const i=el('img');i.src=p.photo;i.alt=p.name;box.append(i)}else box.append(p.published&&p.name?p.name[0]:el('i'))};
// orbit
const mid=$('#mid'),orb=$('#orb');let cur=0;
const show=i=>{cur=i;const p=PEOPLE[i],t=team(p);mid.replaceChildren(el('b','',nm(p)),document.createTextNode(p.role));mid.style.background=t.id?t.c:'#09090b';mid.style.color=t.id?t.t:'#fff';orb.querySelectorAll('.st').forEach((s,k)=>s.classList.toggle('on',k+1==i))};
PEOPLE.slice(1).forEach((p,k)=>{const b=el('button','st'),t=team(p),a=(-45+k*(270/(PEOPLE.length-2)))*Math.PI/180;b.style.setProperty('--c',t.id?t.c:'#09090b');draw(()=>b.setAttribute('aria-label',`${nm(p)}, ${p.role}`));b.innerHTML=arrow;
 b.style.left=50+37.5*Math.cos(a)+'%';b.style.top=50+37.5*Math.sin(a)+'%';b.onpointerenter=()=>show(k+1);b.onfocus=()=>show(k+1);b.onclick=()=>open(k+1);orb.append(b)});
const slot=el('a','slot');slot.href='/#you';slot.setAttribute('aria-label','The empty place is yours');orb.append(slot);
mid.onclick=()=>open(cur);draw(()=>show(cur));
// president
PEOPLE.forEach((p,i)=>{if(p.team)return;const s=el('section',(i?'white':'ink')+' pres'),w=el('div','wrap'),g=el('div','two'),ph=el('div','ph'),d=el('div'),o=el('button','btn o','Open profile');o.dataset.p=i;const own=el('p','own'),h=el('h2','nmx');draw(()=>{photo(ph,p);h.textContent=nm(p);own.textContent=p.words||'';own.hidden=!p.words});
 d.append(el('p','h3',`${p.role}, ${TERM.replace('–','\u2060–\u2060')}`),el('p','lead',p.does),own,o);g.append(ph,d);w.append(h,g);s.append(w);$('#top').append(s)});
$('#tm').textContent=TERM;
// teams
TEAMS.forEach(t=>{const s=el('section','bk');s.id=t.id;s.style.setProperty('--c',t.c);s.style.setProperty('--t',t.t);const h=el('div');h.append(el('h3','',t.name),el('h2','',t.verb));const u=el('ul','pl');
 PEOPLE.forEach((p,i)=>{if(p.team!=t.id)return;const l=el('li'),b=el('button');const n=el('b'),go=el('span','go');b.append(n,el('span','rl',p.role),el('span','',p.does),go);draw(()=>{n.textContent=nm(p);const pic=p.published&&p.photo;go.classList.toggle('pic',!!pic);go.replaceChildren();if(pic){const i=el('img');i.src=p.photo;i.alt='';go.append(i)}});b.onclick=()=>open(i);l.append(b);u.append(l)});s.append(h,u);$('#blocks').append(s)});
if(!WALL.length)$('#wl').textContent='Everyone who joins goes up here, name by name.';
$('#is').innerHTML='<i></i>'.repeat(72);WALL.forEach((n,i)=>{const e=$('#is').children[i];e.className='in';e.append(el('span','',n))});
// profile
const dl=$('#dl');let at=0;
const fill=i=>{at=(i+PEOPLE.length)%PEOPLE.length;const p=PEOPLE[at],t=team(p),ok=p.published;photo($('#dp'),p);$('#dt').textContent=`${t.name}, ${TERM}`;$('#dn').textContent=ok?nm(p):p.role;$('#dr').textContent=ok?p.role:nm(p);
 const f=$('#df');f.replaceChildren();[['What lands on their desk',p.does],['At 2:07 AM they were',ok&&p.late],['Ask them about',ok&&p.ask],['Find them',ok&&p.links]].forEach(([k,v])=>{if(!v||!v.length)return;const d=el('dd');
  if(Array.isArray(v))v.forEach(([a,u])=>{if(!/^https:\/\//.test(u))return;const x=el('a','',a);x.href=u;d.append(x,' ')});else d.textContent=v;f.append(el('dt','',k),d)})};
const open=i=>{fill(i);dl.showModal()};
window.crew?.then(()=>{live.forEach(f=>f());if(dl.open)fill(at);window.ScrollTrigger?.refresh()});
document.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>open(+b.dataset.p));
$('#dv').onclick=()=>fill(at-1);$('#dx').onclick=()=>fill(at+1);$('#dc').onclick=()=>dl.close();dl.onclick=e=>{if(e.target==dl)dl.close()};
// menu colour follows the section under it
const secs=[...document.querySelectorAll('main section,footer')];
const nav=()=>{const s=secs.filter(e=>e.getBoundingClientRect().top<40).pop();document.documentElement.style.setProperty('--nc',s&&(s.classList.contains('ink')||s.classList.contains('bk')&&s.id!='pr')?'#fff':'#09090b');if(s)document.documentElement.style.setProperty('--nb',getComputedStyle(s).backgroundColor)};
addEventListener('scroll',nav,{passive:true});nav();
if(window.gsap&&!matchMedia('(prefers-reduced-motion:reduce)').matches){gsap.registerPlugin(ScrollTrigger);
 gsap.from('.orb circle',{strokeDasharray:'0 1',duration:1.4,ease:'expo.out'});
 gsap.from('.orb .st',{left:'50%',top:'50%',scale:0,duration:1.1,stagger:.06,ease:'expo.out',delay:.15,clearProps:'transform,scale'});
 document.querySelectorAll('.nmx').forEach(e=>gsap.fromTo(e,{'--w':50},{'--w':innerWidth<761?88:112,ease:'none',scrollTrigger:{trigger:e,start:'top 95%',end:'top 15%',scrub:.4}}));
 document.fonts.ready.then(()=>ScrollTrigger.refresh())}
}
