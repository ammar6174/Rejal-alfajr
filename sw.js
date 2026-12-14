const CACHE='rijal-fajr-v11';
const ASSETS=['./','./index.html','./style.css','./app.js','./manifest.webmanifest','./app-icon-192.png','./app-icon-512.png','./andalusian-garden.png','./purple-crown.jpg','./green.jpg','./blue-gradient.jpg','./blue-sky.jpg','./copper.jpg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{if(new URL(e.request.url).pathname.includes('/api/'))return;e.respondWith(fetch(e.request).then(r=>{const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));return r}).catch(()=>caches.match(e.request)))});
