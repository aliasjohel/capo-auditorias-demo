// Candidate metadata only. Public DEMO sources, icon bytes and installed id stay unchanged.
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {CANDIDATE_RELEASE} from '../src/multiuser/release.js';
export function candidateManifest(original) {
  return {...original,id:'/capo-auditorias-candidata/',name:'CAPO Auditorías 2.0 · Aceptación',short_name:'CAPO 2.0',
    description:'Candidata multiusuario de aceptación. Sincronización con CAPO y datos sintéticos de prueba.'};
}
export function candidateHtml(html) {
  return html.replace('<title>CAPO · Auditorías DEMO</title>','<title>CAPO · Auditorías 2.0 · Aceptación</title>')
    .replace('CAPO Auditorías DEMO · Datos locales y checklist ficticio','CAPO Auditorías 2.0 · Candidata de aceptación con sincronización autorizada');
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const manifest=JSON.parse(await readFile('dist-v2/manifest.webmanifest','utf8'));
  await writeFile('dist-v2/manifest.webmanifest',JSON.stringify(candidateManifest(manifest),null,2)+'\n');
  await writeFile('dist-v2/index.html',candidateHtml(await readFile('dist-v2/index.html','utf8')));
  await writeFile('dist-v2/candidate-release.json',JSON.stringify({version:CANDIDATE_RELEASE,definitive:false})+'\n');
  console.log('Metadatos de aceptación 2.0 preparados; identidad/iconos conservados.');
}
