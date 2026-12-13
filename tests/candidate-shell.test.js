import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {candidateManifest,candidateHtml} from '../scripts/prepare-v2-shell.mjs';
import {validateManifest} from '../src/updates.js';
test('candidata Android identifica sincronización y conserva id, alcance, iconos y fuente DEMO',async()=>{
  const original=JSON.parse(await readFile('public/manifest.webmanifest','utf8'));
  const snapshot=structuredClone(original),candidate=candidateManifest(original);
  assert.equal(candidate.name,'CAPO Auditorías 2.0 · Aceptación');
  for(const key of ['id','scope','start_url','icons','display','theme_color'])assert.deepEqual(candidate[key],original[key]);
  assert.deepEqual(original,snapshot);
  assert.doesNotMatch(candidate.description,/sin sincronización/i);
  validateManifest(candidate,'http://127.0.0.1:4174/manifest.webmanifest');
  const html=await readFile('index.html','utf8');
  const rewritten=candidateHtml(html);
  assert.match(rewritten,/<title>CAPO · Auditorías 2\.0 · Aceptación<\/title>/);
  assert.equal((rewritten.match(/rel="manifest"/g)||[]).length,1);
  assert.match(html,/<title>CAPO · Auditorías DEMO<\/title>/);
});
