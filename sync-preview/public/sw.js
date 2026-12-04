const CACHE='waterflowering-shell-v7';
const ASSETS=new Set(['/','/app.mjs','/sync.mjs','/photos.mjs']);
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll([...ASSETS])));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('waterflowering-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin||!ASSETS.has(url.pathname))return;
  event.respondWith(fetch(event.request).catch(()=>caches.open(CACHE).then(cache=>cache.match(url.pathname)).then(response=>response||Response.error())));
});
