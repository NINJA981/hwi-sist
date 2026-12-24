{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
// ---------- who's in each team, from team-data.js ----------
const lead=$('#lead').textContent,names=()=>{const named=PEOPLE.filter(p=>p.published&&p.name);
 $$('.band').forEach(b=>{b.querySelector('small').textContent=named.filter(p=>p.team==b.dataset.team).map(p=>p.name).join(', ')});
 const top=named.filter(p=>!p.team).map(p=>`${p.name} is ${p.role}.`).join(' ');if(top)$('#lead').textContent=lead+' '+top};
if(typeof PEOPLE!='undefined'){names();window.crew?.then(names)}
// ---------- what is really happening ----------
// Asks the club app. If it can't answer, the page's own words and links still hold.
const at=d=>new Date(d).toLocaleString('en-IN',{weekday:'long',day:'numeric',month:'long',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'});
const btn=(e,href,label)=>{e.href=href;e.textContent=label};
const line=(p,before,href,label,after='')=>{const a=document.createElement('a');btn(a,href,label);p.replaceChildren(before,a,after)};
fetch('/api/public/now').then(r=>r.ok?r.json():Promise.reject()).then(({recruiting,event:e,now})=>{
 if(recruiting){line($('#qr'),'Yes. ','/apply','Apply here','. It takes a few minutes.');$('#jp').textContent='We’re taking applications. You don’t have to code. You do have to turn up.';btn($('#ja'),'/apply','Join the crew');btn($('#cta'),'/apply','Join the crew')}
 else{line($('#qr'),'Not at the moment. When a new round opens, the ','/apply','join page',' will say so.');$('#jp').textContent='We’re not taking applications right now. You don’t need to be in the crew to come to our events.';btn($('#ja'),'/e','See events')}
 if(!e)return;
 const url='/e/'+e.slug,t=new Date(now),live=e.status=='live',soon=e.opens_at&&t<new Date(e.opens_at),over=e.closes_at&&t>new Date(e.closes_at),full=e.seats_left<1;
 const go=live?'See what’s on':soon||over?'See the details':full?'Join the waiting list':'Save your seat';
 const n=$('#now'),h=$('#nh');n.classList.add('real');n.classList.toggle('live',live);h.textContent=e.title;h.style.setProperty('--s',Math.max(.5,Math.min(1,Math.sqrt(22/e.title.length),8.5/Math.max(...e.title.split(/\s+/).map(w=>w.length)))));
 const say=live?'Happening right now.':soon?`Registration opens ${at(e.opens_at)}.`:over?'Registration has closed.':full?'Every seat is taken for now.':e.seats_left==1?'1 seat left.':`${e.seats_left} seats left.`;
 $('#np').replaceChildren(live?e.place:at(e.starts_at),document.createElement('br'),say);btn($('#na'),url,go);$('#na').className='btn';
 line($('#qe'),e.title+', '+at(e.starts_at)+'. ',url,go,'.');
}).catch(()=>{});
// ---------- one bright row at a time ----------
const io=new IntersectionObserver(l=>l.forEach(x=>x.target.classList.toggle('now',x.isIntersecting)),{rootMargin:'-55% 0px -38% 0px'});
$$('#fl li').forEach(e=>io.observe(e));
}
