// Runs before anything is drawn, so nobody sees one page flash up and turn into another.
{const root=document.documentElement;let back=false;
// New visitors get the story. Anyone who has finished or skipped it goes to the home page. "/?story" always plays it.
try{back=!!localStorage.getItem('hwi-seen')&&!location.search&&!location.hash}catch{}
if(back){root.style.cssText='background:#fac800';const s=document.createElement('style');s.textContent='body{display:none}';document.head.append(s);location.replace('/home')}
// The written version is for browsers that can't play the story. Everyone else starts on the story's own blank page.
else if(!matchMedia('(prefers-reduced-motion:reduce)').matches){root.classList.replace('still','raw-on');
 addEventListener('load',()=>{if(!window.__go)root.classList.replace('raw-on','still')})}}
