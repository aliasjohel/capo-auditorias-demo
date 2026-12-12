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
const dir = process.argv[2] || "dist";
const paths = (await files(dir)).sort();
const hash = createHash("sha256");
const assets = [];
for (const p of paths) {
  const bytes = await readFile(p);
  hash.update(p).update(bytes);
  assets.push({
    url: p.slice(dir.length + 1),
    integrity: "sha256-" + createHash("sha256").update(bytes).digest("base64"),
  });
}
const cache = `capo-shell-${hash.digest("hex").slice(0, 12)}`;
await writeFile(
  `${dir}/sw.js`,
  `const PREFIX='capo-demo-shell-'+encodeURIComponent(self.registration.scope)+'-';
const CACHE=PREFIX+${JSON.stringify(cache)};const ASSETS=${JSON.stringify(assets)};
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(a=>new Request(new URL(a.url,self.registration.scope),{integrity:a.integrity,cache:'reload'}))))));
self.addEventListener('message',e=>{if(e.data==='ACTIVATE')e.waitUntil(self.skipWaiting())});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
if(!e.request.url.startsWith(self.registration.scope))return;
if(new URL(e.request.url).pathname===new URL('manifest.webmanifest',self.registration.scope).pathname){
e.respondWith(fetch(new Request(e.request,{cache:'no-store'})).then(async response=>{
if(!response.ok)throw Error('manifest unavailable');
const headers=new Headers(response.headers);headers.delete('Content-Encoding');headers.delete('Content-Length');headers.set('X-CAPO-Manifest-Source','network');
return new Response(await response.blob(),{status:response.status,headers});
}).catch(async()=>{const hit=await caches.open(CACHE).then(c=>c.match(new URL('manifest.webmanifest',self.registration.scope).href));if(!hit)return Response.error();const headers=new Headers(hit.headers);headers.delete('Content-Encoding');headers.delete('Content-Length');headers.set('X-CAPO-Manifest-Source','cache');return new Response(await hit.blob(),{status:hit.status,headers})}));return;}
e.respondWith(caches.open(CACHE).then(c=>c.match(e.request.mode==='navigate'?new URL('index.html',self.registration.scope).href:e.request,{ignoreVary:true})).then(hit=>hit||fetch(e.request)));});`,
);
await writeFile(`${dir}/.nojekyll`, "");
