import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
async function files(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...(await files(p)));
    else if (e.name !== "sw.js") out.push(p);
  }
  return out;
}
const paths = await files("dist");
const hash = createHash("sha256");
for (const p of paths) hash.update(await readFile(p));
const cache = `capo-shell-${hash.digest("hex").slice(0, 12)}`;
const urls = paths.map((p) => p.slice(5));
await writeFile(
  "dist/sw.js",
  `const PREFIX='capo-demo-shell-'+encodeURIComponent(self.registration.scope)+'-';
const CACHE=PREFIX+${JSON.stringify(cache)};const ASSETS=${JSON.stringify(urls)}.map(p=>new URL(p,self.registration.scope).href);
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));
self.addEventListener('message',e=>{if(e.data==='ACTIVATE')e.waitUntil(self.skipWaiting())});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
if(!e.request.url.startsWith(self.registration.scope))return;
e.respondWith(caches.open(CACHE).then(c=>c.match(e.request.mode==='navigate'?new URL('index.html',self.registration.scope).href:e.request,{ignoreVary:true})).then(hit=>hit||fetch(e.request)));});`,
);
await writeFile('dist/.nojekyll','');
