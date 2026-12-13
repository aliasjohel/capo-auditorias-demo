// Isolated Chrome preflight; no personal profile, login or remote writes.
import {chromium,expect} from '@playwright/test';
import {writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';
const origin='http://127.0.0.1:4174';
const work=path.resolve('_work');await mkdir(work,{recursive:true});
const profile=await mkdtemp(path.join(work,'install-profile-'));
const context=await chromium.launchPersistentContext(profile,{channel:'chrome',headless:true});
let stage='candidate_title';
try {
  await context.route('https://**/*',route=>route.abort());
  const page=await context.newPage();page.setDefaultTimeout(20000);await page.goto(origin+'/');
  await expect(page).toHaveTitle('CAPO · Auditorías 2.0 · Aceptación');
  stage='service_worker';
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const manifest=await page.evaluate(async()=>{
    const url=document.querySelector('link[rel=manifest]').href;
    return await(await fetch(url,{cache:'no-store'})).json();
  });
  stage='manifest';expect(manifest.name).toBe('CAPO Auditorías 2.0 · Aceptación');
  expect(manifest.id).toBe('/capo-auditorias-candidata/');
  const cdp=await context.newCDPSession(page);await cdp.send('Page.enable');
  stage='installability';await expect.poll(async()=>{
    const errors=(await cdp.send('Page.getInstallabilityErrors')).installabilityErrors;
    if(errors.length)console.log(JSON.stringify({installability_errors:errors.map(error=>error.errorId)}));
    return errors;
  }).toEqual([]);
  const {appId}=await cdp.send('Page.getAppId');
  stage='app_id';expect(new URL(appId).pathname).toBe(manifest.id);
  stage='icon_routes';
  for(const icon of manifest.icons)expect((await context.request.get(new URL(icon.src,origin+'/').href)).ok()).toBe(true);
  stage='offline_login';await context.setOffline(true);await page.reload();
  await expect(page.getByLabel('Correo electrónico')).toBeVisible();
  expect(await page.evaluate(()=>window.isSecureContext)).toBe(true);
  const result={candidate:'CAPO 2.0 acceptance',passed:6,cases:['candidate title and metadata','stable installed identity','Chrome installability checks','definitive icon routes','offline login shell reload','secure local context'],physical_android:false,remote_requests:false};
  await mkdir('_work',{recursive:true});await writeFile('_work/candidate-install-results.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
}catch(error){console.error('Candidate install preflight failed: '+stage+' '+error.name);process.exitCode=1;}
finally{
  await context.close();
  if(path.dirname(profile)!==work || !path.basename(profile).startsWith('install-profile-'))throw Error('Unexpected fixture path');
  await rm(profile,{recursive:true,force:true});
}
