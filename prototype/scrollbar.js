// The scrollbar takes the colour of whatever section is on screen, so it looks like part of the page.
// The story paints its own scenes through hwiBar.paint; everywhere else hwiBar.follow reads the page.
window.hwiBar=(()=>{
 const root=document.documentElement;let was='';
 const paint=(track,thumb)=>{const k=track+thumb;if(k===was)return;was=k;root.style.setProperty('--sb',track);root.style.setProperty('--st',thumb)};
 const rgb=c=>(c.match(/[\d.]+/g)||[]).map(Number);
 const light=([r,g,b])=>{const f=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;return .2126*f(r)+.7152*f(g)+.0722*f(b)};
 const follow=()=>{
  let e=document.elementFromPoint(8,innerHeight/2);if(!e||e.closest('dialog'))return;
  let c;for(;e;e=e.parentElement){c=rgb(getComputedStyle(e).backgroundColor);if(c.length==3||c[3]>.9)break}
  if(!e)c=[255,255,255];const l=light(c);
  paint(`rgb(${c.slice(0,3)})`,l<.02?'#fac800':l>.3?'#09090b':'#fff')};
 const bar={paint,follow,busy:false};let due=0;
 const go=()=>{if(!due)due=requestAnimationFrame(()=>{due=0;if(!bar.busy)follow()})};
 addEventListener('scroll',go,{passive:true});addEventListener('resize',go);addEventListener('load',go);go();
 return bar})();
