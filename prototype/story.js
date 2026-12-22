{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],root=document.documentElement;
const N=['Content','Design','Technical','Events','Sponsorship & PR'];
const arrow='<svg viewBox="0 0 17 21"><path d="M2 1V17L6.5 13 9.5 20 12.5 18.7 9.6 12H15.5Z" fill="var(--c)" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
// ---------- content ----------
const crew=[
['Social Media & Content','Makes it make sense.','Posts, reels, captions, blogs and newsletters. The people who turn “wat if we just bilt it” into something you’d send to a friend.','Social Media Manager, Content Manager, writers, creators','<div class="art a0"><svg viewBox="0 0 400 400"><path id="cp" d="M200 34a166 166 0 1 1-.1 0" fill="none"/><text textLength="1020"><textPath href="#cp">Say it. Cut it. Say it better. Say it. Cut it. Say it better. </textPath></text></svg><q>“</q></div>'],
['Design & Editing','Makes it look meant.','Posters, certificates, event graphics and the final edit. If it looks obvious, someone moved it forty times.','Designer Lead, Editor Lead, graphic designers','<div class="art a1"></div>'],
['Technical','Makes it run.','Tools, sound, screens, workshops, tutorials and mentoring. Also the person who knows which cable it is.','Event Technical Lead, Resource Coordinator, support crew','<button class="art a2" tabindex="-1"><svg viewBox="0 0 100 100"><path d="M34 21A34 34 0 1 0 66 21M50 9V46"/></svg></button>'],
['Event Management','Makes it happen on time.','Registration, rooms, schedules, volunteers and the whole of event day. Nothing starts until they say so.','Event Coordinator, volunteers, publicity assistants','<div class="art a3"><i></i><i></i></div>'],
['Sponsorship & PR','Makes people care.','Finds partners, writes proposals and tells the world. They announced this page before it existed.','Sponsorships Lead, PR Manager, outreach assistants','<div class="art a4"><i></i><i></i><i></i></div>']];
$('#track').innerHTML=crew.map((c,i)=>`<article class="pn" style="position:absolute;background:var(--c${i})${i==4?';color:#09090b':''}"><div><h3>${c[0]}</h3><h2>${c[1]}</h2><p>${c[2]}</p></div>${c[4]}</article>`).join('');
$('#idea').innerHTML='wat if we just bilt it'.split(' ').map(w=>'<span style="opacity:1;display:inline-block">'+[...w].map(c=>`<span>${c}</span>`).join('')+'</span>').join(' ');
$('#fh').innerHTML='What if we just built it?'.split(' ').map(w=>`<span>${w}</span>`).join('');
const doubts=['I can’t code','I don’t have a team','I’m only in first year','Someone already made it','I have an exam','I’ll just watch this one','What if it’s bad','I’m not the type'];
$('#tapes').innerHTML=doubts.map(d=>`<div>${`<span>${d}</span>`.repeat(8)}</div>`).join('');
// the visitor's doubt comes back at sunrise
const back={'I can’t code':'Nobody asked you to. Somebody had to fix the words.','I don’t have a team':'There are five names on your screen.','I’m only in first year':'Good. You get the most tries.','Someone already made it':'Not here. Not by you.','I have an exam':'Fair. Go and sleep. We’ll keep your place.','I’ll just watch this one':'It’s 6 AM. You’re still here.','What if it’s bad':'It was. Then it got rebuilt.','I’m not the type':'There’s no type. There’s only a deadline.'};
const pick=d=>{$('#d2').textContent=`At 4 PM you said “${d}”.`;$('#d3').textContent=back[d]};pick('I’ll just watch this one');
$$('#tapes div').forEach((e,i)=>e.onclick=()=>{$$('#tapes div').forEach(x=>x.classList.toggle('pick',x==e));pick(doubts[i]);$('#ask').textContent='Noted. Keep scrolling.'});
$('#mont').innerHTML=['Move it.','Fix it.','Break it.','Fix it.','Again.'].map(w=>`<span>${w}</span>`).join('');
// ---------- event card ----------
const L=[['Announced. A name and an outline, nothing else.','To be decided','To be decided','To be decided','Watch this space','#fff','#09090b',50],['Taking shape. Details land as the crew confirms them.','A Friday, 6 PM','To be decided','2 to 4 people','Registration opens soon','#fff','#09090b',75],['Open. Colour floods in and you can register.','A Friday, 6 PM','Main auditorium','2 to 4 people','Register your team','#fac800','#09090b',105],['Live. Your ticket checks you in and the clock is running.','Right now','Main auditorium','2 to 4 people','11 hours 42 minutes left','#09090b','#fac800',135],['Finished. Projects, photos and names stay here for good.','That one Friday','Main auditorium','Everyone who stayed','See what got built','#007d52','#fff',150]];
const life=()=>{const l=L[$('#life').value],t=$('#tick');$('#lifet').textContent=l[0];t.querySelectorAll('dd').forEach((d,i)=>d.textContent=l[i+1]);t.querySelector('.tb').textContent=l[4];t.style.background=l[5];t.style.color=l[6];t.style.borderStyle=$('#life').value=='0'?'dashed':'solid';t.style.setProperty('--w',l[7])};
$('#life').oninput=life;life();
// ---------- what is really happening ----------
// Asks the club app. If it can't answer, the page keeps the sample and its links still work.
const line=(p,before,href,label,after='')=>{const a=document.createElement('a');a.href=href;a.textContent=label;p.replaceChildren(before,a,after)};
const at=d=>new Date(d).toLocaleString('en-IN',{weekday:'long',day:'numeric',month:'long',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'});
const btn=(e,href,label)=>{e.href=href;e.textContent=label};
fetch('/api/public/now').then(r=>r.ok?r.json():Promise.reject()).then(({recruiting,event:e,now})=>{
 if(recruiting)line($('#qr'),'Yes. ','/apply','Apply here','. It takes a few minutes.');
 else line($('#qr'),'Not at the moment. When a new round opens, the ','/apply','join page',' will say so.');
 if(!e){if(!recruiting){btn($('#n1'),'team.html','Meet the crew');$('#n2').hidden=true}return}
 const url='/e/'+e.slug,live=e.status=='live',soon=e.opens_at&&new Date(now)<new Date(e.opens_at),over=e.closes_at&&new Date(now)>new Date(e.closes_at),full=e.seats_left<1;
 const go=live?'See what’s on':soon?'See the details':over?'See the details':full?'Join the waiting list':'Save your seat';
 $('#eh').textContent=live?'It’s happening right now.':'This one’s real.';$('#el').textContent=e.summary;
 $('#slide').hidden=$('#es').hidden=true;$('#more').hidden=false;
 const c=$('#tick'),dd=c.querySelectorAll('dd'),n=[e.team_min,e.team_max];c.classList.add('real');c.classList.toggle('live',live);
 c.querySelector('.tn').textContent=e.title;dd[0].textContent=at(e.starts_at);dd[1].textContent=e.place;dd[2].textContent=n[1]==1?'Come on your own':n[0]==n[1]?`${n[1]} people`:`${n[0]} to ${n[1]} people`;
 c.style.cssText=live?'--w:120;background:#09090b;color:#fac800':'--w:100;background:#fac800;color:#09090b';
 const a=document.createElement('a');a.className='btn';btn(a,url,go);
 const s=document.createElement('p');s.textContent=live?'Already running.':soon?`Registration opens ${at(e.opens_at)}.`:over?'Registration has closed.':full?'Every seat is taken for now.':e.seats_left==1?'1 seat left.':`${e.seats_left} seats left.`;c.querySelector('.tb').replaceChildren(s,a);
 line($('#qe'),e.title+', '+at(e.starts_at)+'. ',url,go,'.');
 btn($('#n1'),url,go);if(recruiting)btn($('#n2'),'/apply','Join the crew');
}).catch(()=>{});
// ---------- finale ----------
const setName=n=>{const m=$('#me');m.style.setProperty('--c','#09090b');m.innerHTML=`<div class="w">${arrow}<span class="nm"></span></div>`;m.querySelector('.nm').textContent=n;
 if(matchMedia('(pointer:fine)').matches){addEventListener('pointermove',e=>{m.hidden=false;m.style.transform=`translate(${e.clientX+6}px,${e.clientY+8}px)`})}};
$('#f').onsubmit=e=>{e.preventDefault();const n=$('#nm').value.trim();if(!n){$('#er').textContent='Type a name first. The I needs one.';return $('#nm').focus()}
 $('#er').textContent='';$('#in').textContent=n;$('#you').classList.add('done');$('.fld').hidden=true;$('.end').hidden=$('#again').hidden=false;setTimeout(()=>dispatchEvent(new Event('hwi:nav')),650);
 $('#yh').textContent='HWI is on.';$('#yp').textContent=`Switched on by ${n}. Tomorrow there’s a new blank page, and the next one’s yours.`;setName(n);$('#yh').tabIndex=-1;$('#yh').focus({preventScroll:true})};
$('#again').onclick=()=>scrollTo({top:0,behavior:'smooth'});
let presses=0;$('.a2').onclick=e=>e.currentTarget.classList.toggle('on');
// ---------- story ----------
if(window.gsap&&window.ScrollTrigger&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
root.classList.remove('still');gsap.registerPlugin(ScrollTrigger);ScrollTrigger.config({ignoreMobileResize:true});
const END=26,stage=$('.stage'),circ=$('#ring circle');
let W,H,R,G,C,ptr={x:.5,y:.45,on:0},tor={x:.5,y:.45},tl;
const size=()=>{W=stage.clientWidth;H=stage.clientHeight};size();addEventListener('resize',size);
addEventListener('pointermove',e=>{ptr.x=e.clientX/W;ptr.y=e.clientY/H;ptr.on=1});
$('#cs').innerHTML=N.map((n,i)=>`<div class="cu" style="--c:var(--c${i})${i==4?';--t:#09090b':''}"><div class="w">${arrow}<span class="nm">${n}</span></div></div>`).join('');
const cu=$$('#cs .cu'),pn=$$('.pn');
$('#press').onclick=()=>{presses++;gsap.fromTo('#hwi u',{yPercent:0},{yPercent:-34,duration:.22,ease:'power2.out',yoyo:true,repeat:1,stagger:.07});$('.fs.b').textContent=presses<3?'It works!':presses<8?`Still works. That’s ${presses}.`:'OK, it works. Go on, scroll.'};
// clock: story position -> minutes since midnight
const K=[[0,972],[2,980],[5,1023],[6.6,1110],[8.4,1215],[9.8,1260],[14.8,1550],[15.5,1567],[17,1591],[18.8,1660],[21,1795],[22,1800],[26,1824]];
// menu and clock colour by position
const NC=[[0,'#09090b'],[10,'#fff'],[13.75,'#09090b'],[15.45,'#fff'],[18.7,'#09090b'],[20.95,'#fff'],[22,'#09090b'],[25.97,'#fff']];
let lastT='',lastC='',warm=0,seen='',storyEnd=0,lastY=-1;
const E={flood:$('.flood'),gd:$('.gd'),crew:$('.crew'),torch:$('.torch')};
// touch the page only when a value really changed
const memo=new WeakMap(),put=(e,k,v)=>{let m=memo.get(e);if(!m)memo.set(e,m={});if(m[k]!==v){m[k]=v;e.style[k]=v}};
const clip=(e,r,x,y)=>{put(e,'visibility',r>0?'visible':'hidden');put(e,'clipPath',r<=0?'circle(0px)':`circle(${r.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`)};
const measure=()=>{const s=$('#story');storyEnd=s.offsetTop+s.offsetHeight-H+4;lastY=-1};
const render=()=>{if(!tl)return;const t=tl.time(),Y=scrollY,moving=t>17.2&&t<18.95,key=`${t} ${W} ${H}`;
 if(key===seen&&!moving&&Y===lastY&&!warm)return;
 if(key!==seen||moving||warm){seen=key;draw(t)}
 if(warm)return;lastY=Y;
 const past=Y>storyEnd;let c=past?navBelow():NC.filter(n=>t>=n[0]).pop()[1];if(c!=lastC){lastC=c;root.style.setProperty('--nc',c)}
 root.classList.toggle('raw-on',!past&&t<7.35);root.classList.toggle('past',past)};
const draw=t=>{const vm=Math.min(W,H),diag=Math.hypot(W,H);
 tor.x+=((ptr.on?ptr.x:.5)-tor.x)*.12;tor.y+=((ptr.on?ptr.y:.45)-tor.y)*.12;
 const inT=t>17.2&&t<18.95,x=(inT?tor.x:R.x)*W,y=(inT?tor.y:R.y)*H;
 let r=R.r*vm;if(t>4.2&&t<5.05)r=G.hole*diag;if(t>6.7&&t<8.35)r=G.flood*diag;if(inT)r=G.torch*diag;if(t>9.6&&t<14.95)r=G.ir*diag;
 circ.setAttribute('cx',x);circ.setAttribute('cy',y);circ.setAttribute('r',Math.max(r,0));circ.style.strokeWidth=R.w*vm;circ.style.stroke=R.c;circ.style.opacity=R.o;
 circ.style.strokeDasharray=G.crack>0?`${.11-.05*G.crack} ${.015+.05*G.crack}`:`${R.a} 1`;circ.style.transform=`rotate(${R.rot}deg)`;circ.style.transformOrigin=`${x}px ${y}px`;
 if(G.flood>=1){put(E.flood,'visibility','visible');put(E.flood,'clipPath','none')}else clip(E.flood,G.flood*diag,G.fx*W,G.fy*H);
 put(E.gd,'clipPath',G.hole>=.56?'none':`circle(${G.hole*diag}px at 50% 50%)`);
 // a team hidden under the next one, or not opened yet, isn't drawn at all
 pn.forEach((e,i)=>{if(G.p[i]>=1&&!(G.p[i+1]>=1)){put(e,'visibility','visible');put(e,'clipPath','none')}else clip(e,G.p[i+1]>=1?0:G.p[i]*diag,G.ax*W,G.ay*H)});
 clip(E.crew,G.out*diag,G.ax*W,G.ay*H);
 if(G.torch>=1){put(E.torch,'visibility','visible');put(E.torch,'clipPath','none')}else clip(E.torch,G.torch*diag,x,y);
 cu.forEach((e,i)=>{const c=C[i];put(e,'visibility',c.o>0?'visible':'hidden');if(c.o<=0)return;put(e,'transform',`translate(${(c.x*W).toFixed(1)}px,${(c.y*H).toFixed(1)}px) rotate(${c.r}deg)`);put(e,'opacity',c.o);e.classList.toggle('l',c.x>(W<761?.5:.62))});
 if(warm)return;let k=0;while(k<K.length-2&&t>K[k+1][0])k++;const q=Math.min(1,(t-K[k][0])/(K[k+1][0]-K[k][0])),mn=Math.floor(K[k][1]+q*(K[k+1][1]-K[k][1])),h=Math.floor(mn/60)%24,s=`${h%12||12}:${String(mn%60).padStart(2,'0')} ${h<12?'AM':'PM'}`;
 if(s!=lastT){lastT=s;$('#time').textContent=s;const d=1800-mn;$('#left').textContent=d<=0?'Made it':d>=120?`${Math.floor(d/60)} hours to go`:d>60?'1 hour to go':`${d} minutes to go`}};
// after the story the menu sits on a solid strip of the section's own colour, so text never shows through it
const navBelow=()=>{const s=$$('main>section,footer').filter(e=>e.getBoundingClientRect().top<40).pop();root.style.setProperty('--nb',s?getComputedStyle(s).backgroundColor:'#fff');return s&&s.classList.contains('ink')?'#fff':'#09090b'};
const build=ph=>{seen='';
 const d=(a,b)=>ph?b:a;
 R={x:.5,y:d(.62,.6),r:.05,w:.012,a:.72,rot:0,o:1,c:'#09090b'};G={hole:0,flood:0,torch:0,crack:0,ir:0,out:0,p:[0,0,0,0,0],ax:d(.73,.5),ay:d(.5,.29),fx:d(.8,.68),fy:d(.5,.6)};
 C=N.map((_,i)=>({x:i%2?1.15:-.9,y:.2+i*.14,r:0,o:0}));
 $$('.say').forEach(e=>e.remove());
 tl=gsap.timeline({defaults:{ease:'none'},scrollTrigger:{trigger:'#story',start:'top top',end:'bottom bottom',scrub:.7}});
 const to=(a,v,at,du=.5,e='power2.inOut')=>tl.to(a,{...v,duration:du,ease:e},at);
 const mv=(i,x,y,at,du=.5,v={})=>to(C[i],{x,y,...v},at,du);
 const solo=(i,x,y,at,end)=>{tl.set(C[i],{x,y},at-.01);to(C[i],{o:1},at,.08);to(C[i],{o:0},end,.08)};
 const say=(i,txt,at,len=.75)=>{const b=document.createElement('span');b.className='say';b.textContent=txt;cu[i].firstChild.append(b);tl.fromTo(cu[i].querySelector('svg'),{scale:.72},{scale:1,duration:.12,immediateRender:false},at).fromTo(b,{opacity:0,scale:.6,transformOrigin:'0 0'},{opacity:1,scale:1,duration:.1,ease:'back.out(2)'},at).to(b,{opacity:0,duration:.08},at+len)};
 // 1 blank + bad idea
 to(R,{rot:360},0,.7,'none');tl.to('.r0',{opacity:0,duration:.15},.35);
 to(R,{x:d(.93,.88),y:d(.68,.7),r:.04},.5,.5);to(R,{rot:900},.7,2);
 tl.to('#idea span span',{opacity:1,duration:.02,stagger:.06},.6);
 to(R,{o:0},1.85,.12);tl.set(R,{o:1},3.88); // 2 doubts pile up

 const tapes=gsap.utils.toArray('#tapes div');tapes.forEach((e,i)=>{const dir=i%2?1:-1,at=1.95+i*.17;gsap.set(e,{top:[2,72,30,55,84,15,44,-8][i]+'%',rotation:[-4,3,5,-6,-3,4,-2,2][i]});
  tl.fromTo(e,{autoAlpha:0},{autoAlpha:1,duration:.01},at).fromTo(e,{xPercent:dir*105},{xPercent:dir*12,duration:.35,ease:'power3.out'},at).to(e,{xPercent:dir*6,duration:.6,ease:'power2.out'},at+.35).to(e.firstChild.parentNode.children,{opacity:.28,duration:.12},at+.3)});
 tl.set('#idea',{opacity:0},4.1);
 tl.fromTo('#ask',{opacity:0},{opacity:1,duration:.12},2.9).to('#ask',{opacity:0,duration:.1},4.12);
 to(R,{x:.5,y:.5,a:1,w:.03,c:'#fac800'},3.9,.3);to(G,{hole:.56},4.2,.8,'power2.in');tl.set('.tapes',{autoAlpha:0},5.02);
 // 3 content rewrites
 tl.set(R,{o:0},5.05).to('.gd',{autoAlpha:0,duration:.12},5.5).fromTo('.fix',{opacity:0},{opacity:1,duration:.1},5.58);
 tl.set(C[0],{x:d(.3,.2),y:d(.44,.42)},5.55);to(C[0],{o:1},5.56,.08);to(C[0],{o:0},6.66,.08);say(0,'who typed this',5.65,.45);
 tl.to('.fix s',{textDecorationColor:'#2747f5',opacity:.35,duration:.12,stagger:.2},5.75).to('.fix s',{marginRight:'.18em',duration:.1},5.75).to('.fix ins',{maxWidth:'3em',opacity:1,duration:.2,stagger:.17},5.85).to('.fix s',{maxWidth:0,marginRight:0,opacity:0,duration:.2},6.38);
 mv(0,d(.62,.5),d(.58,.62),5.95,.4);say(0,'built. with a u.',6.2,.42);
 // 4 design floods
 solo(1,G.fx-.008,G.fy-.01,6.72,8.25);say(1,'why is this in Times New Roman',6.76,.45);
 tl.set(R,{x:G.fx,y:G.fy,w:.02,c:'#09090b',a:1,o:1},6.72);to(G,{flood:1.02},6.8,1.5,'power1.in');tl.set(R,{o:0},8.3);
 tl.fromTo('#fh',{fontVariationSettings:'"wght" 200, "wdth" 50'},{fontVariationSettings:d('"wght" 850, "wdth" 125','"wght" 850, "wdth" 108'),duration:1.3,ease:'power2.out'},7.15);
 say(1,'better.',7.85,.35);
 // 5 technical
 tl.fromTo('#hwi b',{y:()=>H*.7},{y:0,duration:.6,stagger:.12,ease:'back.out(1.3)'},8.3).fromTo('#press',{scale:0},{scale:1,duration:.3,ease:'back.out(2.4)'},8.65).fromTo('.fs.b',{opacity:0},{opacity:1,duration:.1},8.75);
 solo(2,d(.185,.42),d(.67,.55),8.72,9.14);say(2,'works on my machine',8.76,.36);
 solo(1,d(.9,.88),d(.56,.66),9.2,9.56);say(1,'the I is 2px off',9.23,.32);
 // 6 crew, sideways
 // one ring, five jobs: each team opens like an iris from inside the last one
 tl.set(R,{x:G.ax,y:G.ay,w:.012,a:1,o:1,c:'#fff',rot:0},9.66).set(G,{out:1.1},9.68);
 const q=['read it out loud first','no more logos please','have you tried turning it off','doors open in six hours','I told them it’s done'];
 N.forEach((_,i)=>{const at=9.7+i*.95,g={v:0},put=()=>{G.p[i]=g.v;G.ir=g.v};
  tl.fromTo(g,{v:0},{v:1.05,duration:.5,ease:'power2.in',onUpdate:put},at);
  tl.fromTo(pn[i].querySelector('.art'),{scale:.35},{scale:1,duration:.55,ease:'power3.out'},at+.08);
  tl.fromTo([...pn[i].firstChild.children],{y:60,opacity:0},{y:0,opacity:1,duration:.25,stagger:.04,ease:'power3.out'},at+.3);
  tl.set(C[i],{x:d(.5,.62),y:d(.74,H<620?.17:.3),o:0},at+.36);to(C[i],{o:1},at+.38,.08);say(i,q[i],at+.42,.42);to(C[i],{o:0},at+.9,.06)});
 tl.set(G,{ir:1.1},14.44);to(G,{out:0,ir:0},14.45,.45,'power2.out');
 tl.fromTo('.a0 svg',{rotation:-90},{rotation:0,duration:.6,ease:'power3.out'},9.75).fromTo('.a1',{rotation:-160},{rotation:0,duration:.6,ease:'power3.out'},10.7).fromTo('.a3 i:nth-child(1)',{rotation:-360},{rotation:0,duration:.6,ease:'power3.out'},12.6).fromTo('.a3 i:nth-child(2)',{rotation:120},{rotation:180,duration:.6,ease:'power3.out'},12.6).fromTo('.a4 i',{scale:0},{scale:i=>[1,.66,.32][i],duration:.55,stagger:.05,ease:'power3.out'},13.6);
 // 7 it breaks
 solo(2,d(.185,.42),d(.67,.55),14.98,15.4);tl.set(R,{x:d(.84,.72),y:d(.3,.2),r:d(.1,.1),w:.018,a:1,o:0},14.9);say(2,'one small change',14.95,.42);
 to('.flood',{backgroundColor:'#09090b'},15.4,.12);tl.set(R,{c:'#fff'},15.45);to(G,{crack:1},15.42,.5,'power2.out');to(R,{rot:1100,y:.86},15.5,.9,'bounce.out');
 tl.set('.fs.b',{opacity:0},15.42).to('#fh',{color:'#fff',duration:.05},15.42);
 [[-9,d(330,290)],[14,d(390,320)],[-22,d(420,300)],[31,d(340,330)],[-12,d(350,300)],[40,d(330,340)]].forEach((v,i)=>tl.to($$('#fh span')[i],{rotation:v[0],yPercent:v[1],duration:.95,ease:'bounce.out'},15.42+i*.06));
 [[-24,10],[19,22],[100,0]].forEach((v,i)=>tl.to($$('#hwi b')[i],{rotation:v[0],yPercent:v[1],...(i==2?{y:()=>H*.8}:{}),color:['#dc2a12','#fac800','#ff7ab8'][i],duration:.8,ease:i==2?'power2.in':'bounce.out'},15.45+i*.08));
 tl.to('#press',{rotation:-28,y:()=>H*.16,backgroundColor:'#fff',color:'#09090b',duration:.8,ease:'bounce.out'},15.5);
 tl.set('.log',{textContent:'2:07 AM.\nIt breaks.\nThis happens every time.'},0).fromTo('.log',{opacity:0},{opacity:1,duration:.1},16.12);
 // the wreck goes quiet so the words can be read, then one question
 tl.to('#fh',{color:'#3a3a42',duration:.2},16.2).to('#hwi b',{color:'#3a3a42',duration:.2},16.2).to('#press',{opacity:.2,duration:.2},16.2);to(R,{o:0},16.15,.2);
 solo(1,d(.86,.8),d(.66,.62),16.4,16.86);say(1,'where did the I go',16.43,.4);
 // 8 the low point, then the torch
 tl.to('.flood>*',{opacity:0,duration:.35},16.85);to(R,{o:0},16.8,.3);
 tl.fromTo('.l1',{opacity:0},{opacity:1,duration:.2},17.1).to('.l1',{opacity:0,duration:.1},18.5);
 tl.set(G,{crack:0},17.15).set(R,{a:1,w:.012,c:'#fff',rot:0},17.18).to(R,{o:1,duration:.08},17.25);
 to(G,{torch:d(.1,.12)},17.25,.35,'power2.out');to(G,{torch:.16},17.6,.6);to(G,{torch:1.05},18.2,.7,'power2.in');tl.set(R,{o:0},18.9);
 // 9 rebuild
 tl.to('.l2',{opacity:0,scale:1.25,duration:.15},18.9);
 $$('#mont span').forEach((e,i)=>{const at=19+i*.2;tl.fromTo(e,{opacity:0,fontVariationSettings:'"wdth" 50',rotation:i%2?4:-4},{opacity:1,fontVariationSettings:d('"wdth" 140','"wdth" 75'),rotation:0,duration:.13,ease:'power3.out'},at).set(e,{opacity:0},at+.2)});
 const fr=[[-120,-60,-90],[10,170,60],[130,-90,120]],ls=$$('.hwi.vast b');tl.fromTo(ls[2],{opacity:0},{opacity:1,duration:.15},20.55);ls.slice(0,2).forEach((e,i)=>tl.fromTo(e,{xPercent:fr[i][0]*1.6,yPercent:fr[i][1]*2,rotation:fr[i][2]},{xPercent:0,yPercent:0,rotation:0,duration:.55,ease:'back.out(1.2)'},19.95+i*.1));
 tl.fromTo('.fh2',{yPercent:-190},{yPercent:0,duration:.45,ease:'back.out(1.2)'},20.1);
 solo(1,d(.86,.84),d(.6,.74),20.55,20.92);say(1,'no I. ship it anyway.',20.57,.33);
 // 10 countdown
 tl.set('.count',{autoAlpha:1},20.95).set(R,{x:.5,y:.5,r:.42,w:.03,a:1,rot:-90,c:'#fac800',o:1},20.95).to(C,{o:0,duration:.05},20.93);
 $$('.dg').forEach((e,i)=>{const at=20.95+i*.22;tl.fromTo(e,{opacity:0,scale:1.5},{opacity:1,scale:1,duration:.08},at).set(e,{opacity:0},at+.22)});
 to(R,{a:.001},20.97,.63,'none');tl.set(R,{o:0},21.6).fromTo('.ship',{opacity:0,scale:.5},{opacity:1,scale:1,duration:.15,ease:'back.out(2)'},21.6);
 // 11 dawn
 tl.set('.dawn',{autoAlpha:1},22).fromTo('.dawn',{yPercent:100},{yPercent:0,duration:.45,ease:'power2.out'},22);
 const sun={v:0};tl.to('.sun',{top:d('74%','66%'),duration:1,ease:'power2.out'},22.3);tl.set(R,{x:.5,y:1.1,r:.31,w:.014,a:.86,rot:-65,c:'#09090b'},22.25).to(R,{o:1,duration:.1},22.3);to(R,{y:d(.74,.66)},22.3,1,'power2.out');
 tl.fromTo('#d1',{opacity:0},{opacity:1,duration:.2},22.5);
 tl.to('#d1',{opacity:0,duration:.1},23.5).to('.d2',{opacity:1,duration:.12},23.62).to('.d2',{opacity:0,duration:.1},24.4).to('.d3',{opacity:1,duration:.12},24.52);
 solo(3,d(.5,.4),d(.42,.47),24.8,25.3);say(3,'someone’s missing',24.84,.42);
 to('.ground',{yPercent:-100},25.3,.65,'none');to(R,{o:0},25.45,.15);
 tl.set({},{},END);
};
const mm=gsap.matchMedia();mm.add({ph:'(max-width:760px) and (orientation:portrait),(max-width:760px) and (min-height:501px)',de:'(min-width:761px),(max-height:500px) and (orientation:landscape)'},c=>{size();build(c.conditions.ph);return()=>{tl=null}});
gsap.ticker.add(render);
// opening line types itself
const r0='This page isn’t finished. Neither is the club.';let n=0;const ty=setInterval(()=>{n++;$$('.rt').forEach(e=>e.textContent=r0.slice(0,n));if(n>=r0.length)clearInterval(ty)},38);
// one bright row at a time
$$('#fl li').forEach(e=>ScrollTrigger.create({trigger:e,start:'top 62%',end:'bottom 62%',toggleClass:'now'}));
// sections after the story
$$('#fl li').forEach(e=>gsap.fromTo(e,{'--w':50},{'--w':innerWidth<760?86:128,ease:'none',scrollTrigger:{trigger:e,start:'top 100%',end:'top 45%',scrub:.4}}));
$$('.rings div').forEach((e,i)=>gsap.fromTo(e,{'--a':0},{'--a':i==10?.82:1,ease:'none',scrollTrigger:{trigger:'#rings',start:`top ${95-i*3}%`,end:`top ${55-i*3}%`,scrub:.5}}));
const tr={v:-290};gsap.to(tr,{v:-65,ease:'none',onUpdate:()=>$('.hold circle').setAttribute('transform',`rotate(${tr.v} 200 200)`),scrollTrigger:{trigger:'#you',start:'top 80%',end:'top top',scrub:.5}});
// draw each scene once behind the opening line, so the first scroll doesn't stutter
document.fonts.ready.then(async()=>{ScrollTrigger.refresh();const fr=()=>new Promise(r=>requestAnimationFrame(r)),top=()=>scrollY<4&&!document.hidden;
 if(top()&&tl){warm=1;for(const t of [4.4,4.8,5.6,5.9,6.05,6.3,7.4,7.8,8.7,9.4,9.95,10.3,10.95,11.3,11.9,12.2,12.8,13.1,13.75,14.1,14.6,15.1,15.6,16.4,18.4,19.1,19.3,20.5,21.1,21.7,22.7,23.6]){if(!top()||!tl)break;tl.time(t);await fr();await fr()}
  if(tl)tl.progress(tl.scrollTrigger.progress);warm=0}
 $('.cover').remove()});
addEventListener('hwi:nav',()=>{lastY=-1});ScrollTrigger.addEventListener('refresh',measure);measure();
window.__go=t=>{const s=$('#story');scrollTo(0,t/END*(s.offsetHeight-innerHeight))};
}
}
