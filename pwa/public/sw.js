const CACHE='mecanica-shell-v1';
self.addEventListener('install',e=>{
 e.waitUntil(caches.open(CACHE).then(c=>c.addAll(
  ['./','./icon.svg','./manifest.webmanifest','./icon-192.png','./icon-512.png']
   .map(path=>new Request(path,{cache:'reload'}))
 )).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>e.waitUntil(
 caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('mecanica-shell-')&&k!==CACHE).map(k=>caches.delete(k))))
 .then(()=>self.clients.claim())
));
self.addEventListener('fetch',e=>{
 let u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
 if(e.request.mode==='navigate'){
  e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>caches.open(CACHE).then(c=>c.match('./'))));
  return;
 }
 if(u.search||u.hash||(!u.pathname.includes('/assets/')&&!/\/(icon(-192|-512)?\.(png|svg)|manifest\.webmanifest)$/.test(u.pathname)))return;
 e.respondWith(fetch(e.request).then(r=>{
  if(r.ok){let copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}
  return r;
 }).catch(()=>caches.open(CACHE).then(c=>c.match(e.request))));
});
