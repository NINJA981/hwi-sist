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
$('#track').innerHTML=crew.map((c,i)=>`<article class="pn" style="background:var(--c${i})${i==4?';color:#09090b':''}"><div><h3>${c[0]}</h3><h2>${c[1]}</h2><p>${c[2]}</p><p class="rl">${c[3]}</p></div>${c[4]}</article>`).join('');
$('#idea').innerHTML='wat if we just bilt it'.split(' ').map(w=>'<span style="opacity:1;display:inline-block">'+[...w].map(c=>`<span>${c}</span>`).join('')+'</span>').join(' ');
$('#fh').innerHTML='What if we just built it?'.split(' ').map(w=>`<span>${w}</span>`).join('');
const doubts=['I can’t code','I don’t have a team','I’m only in first year','Someone already made it','I have an exam','I’ll just watch this one','What if it’s bad','I’m not the type'];
$('#tapes').innerHTML=doubts.map(d=>`<div>${`<span>${d}</span>`.repeat(8)}</div>`).join('');
$('#mont').innerHTML=['Move it.','Fix it.','Break it.','Fix it.','Again.'].map(w=>`<span>${w}</span>`).join('');
$('#fl').innerHTML=['First hackathon','First workshop','First winning team','First project','First photo','First bug'].map((f,i)=>`<li>${f}<span>${i==5?'Probably today':'Still open'}</span></li>`).join('');
$('#do').innerHTML=[['Hackathons','A deadline, a team, and something that didn’t exist when you walked in. You leave having shown it to a room.'],['Ideathons and challenges','For ideas that need arguing with before anyone builds them. No code required to win an argument.'],['Workshops and bootcamps','Hands on the keyboard, not eyes on the slides. You go home with a thing, not notes about a thing.'],['Showcases','Stand up, plug in, show it. Half-working counts, and is usually the better story.'],['Helping each other','Resources, peer mentoring and somebody to ask who was stuck on the same thing last week.']].map((d,i)=>`<details${i?'':' open'}><summary>${d[0]}</summary><p>${d[1]}</p></details>`).join('');
$('#faq').innerHTML=[['Do I need to know how to code?','No. The club needs designers, writers, organisers and people who can talk to other people. If you want to learn to code, that works too.'],['I don’t have a team. Is that a problem?','No. Finding your people is a big part of why a club like this exists.'],['When is the first event?','It hasn’t been announced yet. When it is, its page on this site will start filling in.'],['Is recruitment open?','Not at the moment. When a new round opens, the button on this site changes and so does this answer.'],['Is this part of HackWithIndia?','Yes. HWI SIST is its student chapter at Sathyabama, and the chapter is run by students.'],['It’s 1 AM. Should I go to sleep?','Yes. The page will still be unfinished in the morning.']].map(d=>`<details><summary>${d[0]}</summary><p>${d[1]}</p></details>`).join('');
$('#rings').innerHTML=['Amity Gurugram','Amity Punjab','BNCET','BVUDET','CGC Landran','CU','DDUC','GBU','GCET','GD Goenka','SIST'].map((r,i)=>`<div class="${i==10?'us':''}"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" pathLength="1"/></svg><span style="position:relative">${r}</span></div>`).join('');
// ---------- event card ----------
const L=[['Announced. A name and an outline, nothing else.','To be decided','To be decided','To be decided','Watch this space','#fff','#09090b',50],['Taking shape. Details land as the crew confirms them.','A Friday, 6 PM','To be decided','2 to 4 people','Registration opens soon','#fff','#09090b',75],['Open. Colour floods in and you can register.','A Friday, 6 PM','Main auditorium','2 to 4 people','Register your team','#fac800','#09090b',105],['Live. Your ticket checks you in and the clock is running.','Right now','Main auditorium','2 to 4 people','11 hours 42 minutes left','#09090b','#fac800',135],['Finished. Projects, photos and names stay here for good.','That one Friday','Main auditorium','Everyone who stayed','See what got built','#007d52','#fff',150]];
const life=()=>{const l=L[$('#life').value],t=$('#tick');$('#lifet').textContent=l[0];t.querySelectorAll('dd').forEach((d,i)=>d.textContent=l[i+1]);t.querySelector('.tb').textContent=l[4];t.style.background=l[5];t.style.color=l[6];t.style.borderStyle=$('#life').value=='0'?'dashed':'solid';t.style.setProperty('--w',l[7])};
$('#life').oninput=life;life();
// ---------- finale ----------
const setName=n=>{const m=$('#me');m.style.setProperty('--c','#09090b');m.innerHTML=`<div class="w">${arrow}<span class="nm"></span></div>`;m.querySelector('.nm').textContent=n;
 if(matchMedia('(pointer:fine)').matches){m.hidden=false;addEventListener('pointermove',e=>m.style.transform=`translate(${e.clientX+6}px,${e.clientY+8}px)`)}};
$('#f').onsubmit=e=>{e.preventDefault();const n=$('#nm').value.trim();if(!n){$('#er').textContent='Type a name first, then the circle can close.';return $('#nm').focus()}
 $('#er').textContent='';$('.hold').style.setProperty('--a',1);$('#you').classList.add('done');$('.fld').hidden=true;$('.end').hidden=false;
 $('#yh').textContent=`Finished by ${n}.`;$('#yp').textContent='For today. Tomorrow there’s a new blank page, and the next one’s yours.';setName(n);$('#yh').tabIndex=-1;$('#yh').focus({preventScroll:true})};
$('#again').onclick=()=>scrollTo({top:0,behavior:'smooth'});
let presses=0;$('.a2').onclick=e=>e.currentTarget.classList.toggle('on');
// ---------- story ----------
if(window.gsap&&window.ScrollTrigger&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
root.classList.remove('still');gsap.registerPlugin(ScrollTrigger);ScrollTrigger.config({ignoreMobileResize:true});
const END=24,stage=$('.stage'),circ=$('#ring circle');
let W,H,R,G,C,ptr={x:.5,y:.45,on:0},tor={x:.5,y:.45},tl;
const size=()=>{W=stage.clientWidth;H=stage.clientHeight};size();addEventListener('resize',size);
addEventListener('pointermove',e=>{ptr.x=e.clientX/W;ptr.y=e.clientY/H;ptr.on=1});
$('#cs').innerHTML=N.map((n,i)=>`<div class="cu" style="--c:var(--c${i})${i==4?';--t:#09090b':''}"><div class="w" style="animation-delay:-${i*.7}s">${arrow}<span class="nm">${n}</span></div></div>`).join('');
const cu=$$('#cs .cu');
$('#press').onclick=()=>{presses++;gsap.fromTo('#hwi u',{yPercent:0},{yPercent:-34,duration:.22,ease:'power2.out',yoyo:true,repeat:1,stagger:.07});$('.fs.b').textContent=presses<3?'It works!':presses<8?`Still works. That’s ${presses}.`:'OK, it works. Go on, scroll.'};
// clock: story position -> minutes since midnight
const K=[[0,972],[2,980],[5,1023],[6.6,1110],[8.4,1215],[9.8,1260],[14.8,1550],[15.5,1567],[17,1591],[18.8,1660],[21,1795],[22,1800],[24,1824]];
// menu and clock colour by position
const NC=[[0,'#09090b'],[9.95,'#fff'],[13.9,'#09090b'],[15.45,'#fff'],[18.7,'#09090b'],[20.95,'#fff'],[22,'#09090b'],[23.97,'#fff']];
let lastT='',lastC='',warm=0;
const render=()=>{if(!tl)return;const t=tl.time(),vm=Math.min(W,H),diag=Math.hypot(W,H);
 tor.x+=((ptr.on?ptr.x:.5)-tor.x)*.12;tor.y+=((ptr.on?ptr.y:.45)-tor.y)*.12;
 const inT=t>17.2&&t<18.95,x=(inT?tor.x:R.x)*W,y=(inT?tor.y:R.y)*H;
 let r=R.r*vm;if(t>4.2&&t<5.05)r=G.hole*diag;if(t>6.7&&t<8.35)r=G.flood*diag;if(inT)r=G.torch*diag;
 circ.setAttribute('cx',x);circ.setAttribute('cy',y);circ.setAttribute('r',Math.max(r,0));circ.style.strokeWidth=R.w*vm;circ.style.stroke=R.c;circ.style.opacity=R.o;
 circ.style.strokeDasharray=G.crack>0?`${.11-.05*G.crack} ${.015+.05*G.crack}`:`${R.a} 1`;circ.style.transform=`rotate(${R.rot}deg)`;circ.style.transformOrigin=`${x}px ${y}px`;
 $('.flood').style.clipPath=G.flood>=1?'none':`circle(${G.flood*diag}px at ${G.fx*W}px ${G.fy*H}px)`;
 $('.gd').style.clipPath=G.hole>=.56?'none':`circle(${G.hole*diag}px at 50% 50%)`;
 $('.torch').style.clipPath=G.torch>=1?'none':`circle(${G.torch*diag}px at ${x}px ${y}px)`;
 cu.forEach((e,i)=>{const c=C[i];e.style.transform=`translate(${c.x*W}px,${c.y*H}px) rotate(${c.r}deg)`;e.style.opacity=c.o;e.classList.toggle('l',c.x>(W<761?.5:.62))});
 if(warm)return;let k=0;while(k<K.length-2&&t>K[k+1][0])k++;const q=Math.min(1,(t-K[k][0])/(K[k+1][0]-K[k][0])),mn=Math.floor(K[k][1]+q*(K[k+1][1]-K[k][1])),h=Math.floor(mn/60)%24,s=`${h%12||12}:${String(mn%60).padStart(2,'0')} ${h<12?'AM':'PM'}`;
 if(s!=lastT){lastT=s;$('#time').textContent=s;const d=1800-mn;$('#left').textContent=d<=0?'Made it':d>=120?`${Math.floor(d/60)} hours to go`:d>60?'1 hour to go':`${d} minutes to go`}
 const past=stage.getBoundingClientRect().bottom<H-4;let c=NC.filter(n=>t>=n[0]).pop()[1];if(past)c=navBelow();if(c!=lastC){lastC=c;root.style.setProperty('--nc',c)}
 root.classList.toggle('raw-on',!past&&t<7.35);root.classList.toggle('past',past)};
const navBelow=()=>{const s=$$('main>section,footer').filter(e=>e.getBoundingClientRect().top<40).pop();return s&&s.classList.contains('ink')?'#fff':'#09090b'};
const build=ph=>{
 const d=(a,b)=>ph?b:a;
 R={x:.5,y:d(.62,.6),r:.05,w:.012,a:.72,rot:0,o:1,c:'#09090b'};G={hole:0,flood:0,torch:0,crack:0,fx:d(.8,.68),fy:d(.5,.6)};
 C=N.map((_,i)=>({x:i%2?1.15:-.9,y:.2+i*.14,r:0,o:1}));
 $$('.say').forEach(e=>e.remove());
 tl=gsap.timeline({defaults:{ease:'none'},scrollTrigger:{trigger:'#story',start:'top top',end:'bottom bottom',scrub:.7}});
 const to=(a,v,at,du=.5,e='power2.inOut')=>tl.to(a,{...v,duration:du,ease:e},at);
 const mv=(i,x,y,at,du=.5,v={})=>to(C[i],{x,y,...v},at,du);
 const say=(i,txt,at,len=.75)=>{const b=document.createElement('span');b.className='say';b.textContent=txt;cu[i].firstChild.append(b);tl.fromTo(b,{opacity:0,scale:.6,transformOrigin:'0 0'},{opacity:1,scale:1,duration:.1,ease:'back.out(2)'},at).to(b,{opacity:0,duration:.08},at+len)};
 // 1 blank + bad idea
 to(R,{rot:360},0,.7,'none');tl.to('.r0',{opacity:0,duration:.15},.35);
 to(R,{x:d(.93,.88),y:d(.68,.7),r:.04},.5,.5);to(R,{rot:900},.7,2);
 tl.to('#idea span span',{opacity:1,duration:.02,stagger:.06},.6);
 // 2 doubts pile up
 const tapes=gsap.utils.toArray('#tapes div');tapes.forEach((e,i)=>{const dir=i%2?1:-1,at=2.15+i*.2;gsap.set(e,{top:[2,72,30,55,84,15,44,-8][i]+'%',rotation:[-4,3,5,-6,-3,4,-2,2][i]});
  tl.fromTo(e,{autoAlpha:0},{autoAlpha:1,duration:.01},at).fromTo(e,{xPercent:dir*105},{xPercent:dir*12,duration:.35,ease:'power3.out'},at).to(e,{xPercent:-dir*10,duration:4.75-at-.3},at+.35)});
 tl.set('#idea',{opacity:0},4.1);
 to(R,{x:.5,y:.5,a:1,w:.03,c:'#fac800'},3.9,.3);to(G,{hole:.56},4.2,.8,'power2.in');tl.set('.tapes',{autoAlpha:0},5.02);
 // 3 content rewrites
 tl.set(R,{o:0},5.05).to('.gd',{autoAlpha:0,duration:.12},5.5).fromTo('.fix',{opacity:0},{opacity:1,duration:.1},5.58);
 mv(0,d(.3,.2),d(.44,.42),5.3,.4);say(0,'who typed this',5.65,.45);
 tl.to('.fix s',{textDecorationColor:'#2747f5',opacity:.35,duration:.12,stagger:.2},5.75).to('.fix s',{marginRight:'.18em',duration:.1},5.75).to('.fix ins',{maxWidth:'3em',opacity:1,duration:.2,stagger:.17},5.85).to('.fix s',{maxWidth:0,marginRight:0,opacity:0,duration:.2},6.38);
 mv(0,d(.62,.5),d(.58,.62),5.95,.4);say(0,'built. with a u.',6.25,.5);
 // 4 design floods
 mv(1,G.fx-.008,G.fy-.01,6.35,.4);say(1,'why is this in Times New Roman',6.72,.45);
 tl.set(R,{x:G.fx,y:G.fy,w:.02,c:'#09090b',a:1,o:1},6.72);to(G,{flood:1.02},6.8,1.5,'power1.in');tl.set(R,{o:0},8.3);
 tl.fromTo('#fh',{fontVariationSettings:'"wght" 200, "wdth" 50'},{fontVariationSettings:d('"wght" 850, "wdth" 125','"wght" 850, "wdth" 108'),duration:1.3,ease:'power2.out'},7.15);
 tl.fromTo('.fs.a',{opacity:0},{opacity:1,duration:.1},7.8).to('.fs.a',{opacity:0,duration:.1},8.5);
 say(1,'better.',7.9,.5);say(0,'ok that’s better',8.1,.4);
 // 5 technical
 tl.fromTo('#hwi b',{y:()=>H*.7},{y:0,duration:.6,stagger:.12,ease:'back.out(1.3)'},8.3).fromTo('#press',{scale:0},{scale:1,duration:.3,ease:'back.out(2.4)'},8.65).fromTo('.fs.b',{opacity:0},{opacity:1,duration:.1},8.75);
 mv(2,d(.19,.44),d(.68,.56),8.35,.4);say(2,'works on my machine',8.8,.7);
 mv(1,d(.9,.93),d(.36,.27),8.4,.4);say(1,'the I is 2px off',9,.5);mv(0,d(.7,.06),d(.16,.72),8.5,.4);
 // 6 crew, sideways
 mv(1,1.25,.5,9.6,.3);mv(2,-.9,.6,9.6,.3);gsap.set('.crew',{x:0,xPercent:100});tl.fromTo('.crew',{xPercent:100},{xPercent:0,duration:.5,ease:'power2.inOut'},9.7);
 for(let i=1;i<5;i++)to('#track',{xPercent:-20*i},9.9+i*.92,.48);
 tl.to('.crew',{xPercent:-100,duration:.45,ease:'power2.inOut'},14.45);
 tl.fromTo('.a0 svg',{rotation:0},{rotation:300,duration:2},9.7).fromTo('.a1',{rotation:-120},{rotation:400,duration:2.2},10.4).fromTo('.a3 i:nth-child(1)',{rotation:0},{rotation:1800,duration:2.4},12.2).fromTo('.a3 i:nth-child(2)',{rotation:240},{rotation:390,duration:2.4},12.2);
 const q=['read it out loud first','no more logos please','have you tried turning it off','doors open in six hours','I told them it’s done'];
 N.forEach((_,i)=>{const at=10.05+i*.92;mv(i,d(.52,.6),d(.7,.24),at-.22,.3);say(i,q[i],at+.05,.42);if(i<4)mv(i,-.9,.6,at+.62,.3);else mv(4,d(.8,.5),d(.3,.4),at+.6,.3)});
 // 7 it breaks
 [[.12,.5],[.74,.46],[.34,.62],[.5,.8]].forEach((p,i)=>mv(i,d(p[0],[.05,.55,.3,.45][i]),d(p[1],[.44,.5,.68,.74][i]),14.6,.4));
 tl.set(R,{x:d(.84,.72),y:d(.3,.2),r:d(.1,.1),w:.018,a:1,o:1},14.9);say(2,'one small change',14.95,.42);
 to('.flood',{backgroundColor:'#09090b'},15.4,.12);tl.set(R,{c:'#fff'},15.45);to(G,{crack:1},15.42,.5,'power2.out');to(R,{rot:1100,y:.86},15.5,.9,'bounce.out');
 tl.set('.fs.b',{opacity:0},15.42).to('#fh',{color:'#fff',duration:.05},15.42);
 [[-9,d(240,170)],[14,d(300,200)],[-22,d(330,230)],[31,d(250,260)],[-12,d(300,210)],[40,d(280,280)]].forEach((v,i)=>tl.to($$('#fh span')[i],{rotation:v[0],yPercent:v[1],duration:.95,ease:'bounce.out'},15.42+i*.06));
 [[-24,10],[19,22],[72,-4]].forEach((v,i)=>tl.to($$('#hwi b')[i],{rotation:v[0],yPercent:v[1],color:['#dc2a12','#fac800','#ff7ab8'][i],duration:.8,ease:'bounce.out'},15.45+i*.08));
 tl.to('#press',{rotation:-28,y:()=>H*.16,backgroundColor:'#fff',color:'#09090b',duration:.8,ease:'bounce.out'},15.5);
 tl.set('.log',{textContent:'2:07 AM.\nIt breaks.\nThis happens every time.'},0).fromTo('.log',{opacity:0},{opacity:1,duration:.05},15.6);
 say(3,'doors open in FOUR hours',15.95,.55);say(4,'I already told them it’s done',16.1,.55);say(1,'nobody touch anything',16.2,.5);say(0,'“undefined”. nice.',16.4,.4);
 // 8 the low point, then the torch
 tl.to('.flood>*',{opacity:0,duration:.35},16.85);to(R,{o:0},16.8,.3);
 C.forEach((c,i)=>to(c,{o:0,y:c.y},16.85+i*.05,.15));
 tl.fromTo('.l1',{opacity:0},{opacity:1,duration:.2},17.1).to('.l1',{opacity:0,duration:.1},18.5);
 tl.set(G,{crack:0},17.15).set(R,{a:1,w:.012,c:'#fff',rot:0},17.18).to(R,{o:1,duration:.08},17.25);
 to(G,{torch:d(.1,.12)},17.25,.35,'power2.out');to(G,{torch:.16},17.6,.6);to(G,{torch:1.05},18.2,.7,'power2.in');tl.set(R,{o:0},18.9);
 // 9 rebuild
 tl.to('.l2',{opacity:0,scale:1.25,duration:.15},18.9);
 $$('#mont span').forEach((e,i)=>{const at=19+i*.2;tl.fromTo(e,{opacity:0,fontVariationSettings:'"wdth" 50',rotation:i%2?4:-4},{opacity:1,fontVariationSettings:d('"wdth" 140','"wdth" 75'),rotation:0,duration:.13,ease:'power3.out'},at).set(e,{opacity:0},at+.2)});
 const fr=[[-120,-60,-90],[10,170,60],[130,-90,120]],ls=$$('.hwi.vast b');ls.forEach((e,i)=>tl.fromTo(e,{xPercent:fr[i][0]*1.6,yPercent:fr[i][1]*2,rotation:fr[i][2]},{xPercent:0,yPercent:0,rotation:0,duration:.55,ease:'back.out(1.2)'},19.95+i*.1));
 tl.fromTo('.fh2',{yPercent:-190},{yPercent:0,duration:.45,ease:'back.out(1.2)'},20.1);
 [[.3,.46],[.12,.72],[.46,.6],[.66,.76],[.84,.42]].forEach((p,i)=>{tl.set(C[i],{x:i%2?1.1:-.2,y:p[1],o:1},19.6);mv(i,d(p[0],[.3,.06,.46,.6,.7][i]),d(p[1],[.4,.6,.5,.78,.46][i]),19.8+i*.05,.45)});
 say(2,'who fixed it',20.35,.4);say(1,'we all did',20.5,.35);say(3,'eight minutes!',20.6,.3);
 // 10 countdown
 tl.set('.count',{autoAlpha:1},20.95).set(R,{x:.5,y:.5,r:.42,w:.03,a:1,rot:-90,c:'#fac800',o:1},20.95).to(C,{o:0,duration:.05},20.93);
 $$('.dg').forEach((e,i)=>{const at=20.95+i*.22;tl.fromTo(e,{opacity:0,scale:1.5},{opacity:1,scale:1,duration:.08},at).set(e,{opacity:0},at+.22)});
 to(R,{a:.001},20.97,.63,'none');tl.set(R,{o:0},21.6).fromTo('.ship',{opacity:0,scale:.5},{opacity:1,scale:1,duration:.15,ease:'back.out(2)'},21.6);
 // 11 dawn
 tl.set('.dawn',{autoAlpha:1},22).fromTo('.dawn',{yPercent:100},{yPercent:0,duration:.45,ease:'power2.out'},22);
 const sun={v:0};tl.to('.sun',{top:d('74%','66%'),duration:1,ease:'power2.out'},22.3);tl.set(R,{x:.5,y:1.1,r:.31,w:.014,a:.86,rot:5,c:'#09090b'},22.25).to(R,{o:1,duration:.1},22.3);to(R,{y:d(.74,.66)},22.3,1,'power2.out');
 tl.fromTo('.d1',{opacity:0},{opacity:1,duration:.2},22.5);
 [[.12,.6],[.8,.5],[.2,.8],[.6,.64],[.44,.76]].forEach((p,i)=>{tl.set(C[i],{x:p[0],y:1.1},22.2);to(C[i],{x:d(p[0],[.04,.8,.06,.46,.14][i]),y:d(p[1],[.46,.44,.82,.8,.6][i]),o:1},22.6+i*.06,.4)});
 say(0,'go to sleep',23,.45);say(4,'told you it was done',23.1,.45);say(3,'someone’s missing',23.2,.4);
 to('.ground',{yPercent:-100},23.45,.55,'none');to(R,{o:0},23.6,.15);C.forEach(c=>to(c,{o:0},23.55,.12));
 tl.set({},{},END);
};
const mm=gsap.matchMedia();mm.add({ph:'(max-width:760px)',de:'(min-width:761px)'},c=>{size();build(c.conditions.ph);return()=>{tl=null}});
gsap.ticker.add(render);
// opening line types itself
const r0='This page isn’t finished. Neither is the club.';let n=0;const ty=setInterval(()=>{n++;$$('.rt').forEach(e=>e.textContent=r0.slice(0,n));if(n>=r0.length)clearInterval(ty)},38);
// sections after the story
$$('#fl li').forEach(e=>gsap.fromTo(e,{'--w':50},{'--w':innerWidth<760?86:128,ease:'none',scrollTrigger:{trigger:e,start:'top 100%',end:'top 45%',scrub:.4}}));
$$('.rings div').forEach((e,i)=>gsap.fromTo(e,{'--a':0},{'--a':i==10?.82:1,ease:'none',scrollTrigger:{trigger:'#rings',start:`top ${95-i*3}%`,end:`top ${55-i*3}%`,scrub:.5}}));
gsap.fromTo('.hold>svg',{rotation:-260,scale:.5},{rotation:-20,scale:1,ease:'none',scrollTrigger:{trigger:'#you',start:'top 80%',end:'top top',scrub:.5}});
// draw each scene once behind the opening line, so the first scroll doesn't stutter
document.fonts.ready.then(async()=>{ScrollTrigger.refresh();const fr=()=>new Promise(r=>requestAnimationFrame(r)),top=()=>scrollY<4&&!document.hidden;
 if(top()&&tl){warm=1;for(const t of [4.4,4.8,5.6,5.9,6.05,6.3,7.4,7.8,8.7,9.4,10.4,11.3,12.2,13.1,14,15.6,16.4,18.4,19.1,19.3,20.5,21.1,21.7,22.7,23.6]){if(!top()||!tl)break;tl.time(t);await fr();await fr()}
  if(tl)tl.progress(tl.scrollTrigger.progress);warm=0}
 $('.cover').remove()});
window.__go=t=>{const s=$('#story');scrollTo(0,t/END*(s.offsetHeight-innerHeight))};
}
}
