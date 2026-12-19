const CACHE='rijal-fajr-v15';
const ASSETS=['./','./index.html','./style.css','./app.js','./manifest.webmanifest','./version.json','./app-icon-192.png','./app-icon-512.png','./andalusian-garden.png','./purple-crown.jpg','./green.jpg','./blue-gradient.jpg','./blue-sky.jpg','./copper.jpg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>{if(CACHE==='rijal-fajr-v15')return self.skipWaiting()})));
self.addEventListener('message',e=>{if(e.data&&e.data.type==='SKIP_WAITING')self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{const url=new URL(e.request.url);if(url.pathname.includes('/api/')||url.pathname.endsWith('/version.json'))return;e.respondWith(fetch(e.request).then(r=>{const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));return r}).catch(()=>caches.match(e.request)))});
