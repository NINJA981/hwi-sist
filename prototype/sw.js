// The crew app's helper for bad signal. It keeps one "You're offline" page and its font, and nothing else:
// club data (names, phone numbers, applications) is never stored on anyone's device.
const KEEP = 'hwi-offline-1', PAGE = '/offline.html', FONT = '/vendor/anybody.woff2'
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(KEEP), r = await fetch(PAGE, { cache: 'reload' }); if (!r.ok) throw new Error('No offline page')
  // the live host answers /offline.html with a redirect, and a browser refuses a redirected copy as a page
  await c.put(PAGE, new Response(await r.blob(), { headers: r.headers })); await c.add(FONT); await self.skipWaiting()
})()))
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('hwi-') && k != KEEP) await caches.delete(k)
  await self.registration.navigationPreload?.enable(); await self.clients.claim()
})()))
self.addEventListener('fetch', e => {
  if (e.request.mode == 'navigate') e.respondWith((async () => { try { return (await e.preloadResponse) || await fetch(e.request) } catch { return caches.match(PAGE) } })())
  else if (new URL(e.request.url).pathname == FONT) e.respondWith(caches.match(FONT).then(r => r || fetch(e.request)))
})
