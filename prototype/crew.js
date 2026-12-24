// The page shows the crew at once from team-data.js. This adds what each person has published themselves:
// photo, words, answers and link. If the club app can't answer, the page simply stays as it was.
window.crew=fetch('/api/public/crew',{cache:'no-cache'}).then(r=>r.ok?r.json():[]).catch(()=>[]).then(l=>{for(const u of l){
 const p=PEOPLE.find(p=>p.role===u.title&&(p.team||null)===u.team);
 if(p)Object.assign(p,{name:u.name,published:true,words:u.bio,late:u.late,ask:u.ask,photo:u.photo,links:[...[['linkedin','LinkedIn'],['github','GitHub'],['instagram','Instagram']].filter(([k])=>u.socials&&u.socials[k]).map(([k,n])=>[n,u.socials[k]]),...(u.link?[[new URL(u.link).hostname.replace(/^www\./,''),u.link]]:[])]})}});
