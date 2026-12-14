import {test,expect,chromium} from '@playwright/test';
test.use({channel:'chrome'});
for(const mobile of [false,true]) {
  test.describe(mobile?'Android emulado':'Windows',()=>{
  if(mobile) test.use({isMobile:true,hasTouch:true,viewport:{width:393,height:852},userAgent:'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'});
  test(`Chrome ${mobile?'Android emulado':'Windows'}: manifiesto, instalación y perfil limpio`,async ({},info)=>{
    const context=await chromium.launchPersistentContext(info.outputPath('perfil-temporal'),{channel:'chrome',headless:true,...(mobile?{isMobile:true,hasTouch:true,viewport:{width:393,height:852},userAgent:'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'}:{viewport:{width:1440,height:1000}})});
    try {
    const page=context.pages()[0];
    await page.goto('http://127.0.0.1:4173/');
    await expect(page.locator('.demo-banner')).toContainText('ENTORNO DE PRUEBA');
    await page.evaluate(()=>navigator.serviceWorker.ready);
    const manifest=await page.evaluate(async()=>{
      const u=new URL(document.querySelector('link[rel=manifest]').href);
      const m=await (await fetch(u)).json();
      return {m,url:u.href};
    });
    expect(manifest.m.name).toBe('CAPO Auditorías');
    expect(manifest.m.short_name).toBe('CAPO Auditorías');
    await expect(page).toHaveTitle('CAPO Auditorías');
    expect(manifest.m.display).toBe('standalone');
    for(const icon of manifest.m.icons) expect((await context.request.get(new URL(icon.src,manifest.url).href)).ok()).toBe(true);
    const session=await context.newCDPSession(page);
    expect(new URL((await session.send('Page.getAppId')).appId).pathname).toBe('/capo-auditorias-demo/');
    await session.send('Page.enable');
    await expect.poll(async()=>(await session.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
    const data=await page.evaluate(()=>new Promise(resolve=>{
      const r=indexedDB.open('capo-auditorias-demo',1);
      r.onsuccess=()=>{const db=r.result,q=db.transaction('state').objectStore('state').get('main');q.onsuccess=()=>{resolve(q.result);db.close()}};
    }));
    expect(data.branches).toEqual([]);expect(data.audits).toEqual([]);
    expect(data.controls).toHaveLength(51);
    expect(data.controls.every(c=>c.name.startsWith('DEMO · Ejercicio'))).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath(mobile?'demo-movil.png':'demo-windows.png'),fullPage:true});
    } finally {await context.close();}
  });
  });
}
