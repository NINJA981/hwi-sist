/** Take the opening screen (index.html) away once there is something to show. The logo gets to finish the first time the app is opened; a reload never waits for it. */
let done = false
// the phone's status bar is yellow with the opening screen, then white like the app's own top bar
const bar = () => document.querySelector('meta[name=theme-color]')?.setAttribute('content', '#ffffff')
export async function opened() {
  const s = document.getElementById('splash'); if (done || !s) return
  done = true; if (getComputedStyle(s).display == 'none') return bar(), s.remove()
  let seen = false; try { seen = !!sessionStorage.getItem('opened'); sessionStorage.setItem('opened', '1') } catch { /* private window: just play it */ }
  // a hidden page may never finish an animation, so there's a limit on the wait
  if (!seen) await Promise.race([Promise.allSettled((s.querySelector('.i')?.getAnimations() ?? []).map(a => a.finished)), new Promise(r => setTimeout(r, 1600))])
  bar()
  s.classList.add('go'); setTimeout(() => s.remove(), 500)
}
