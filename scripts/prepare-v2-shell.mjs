// Public product name is independent of the internal release/channel identity.
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {CANDIDATE_RELEASE} from '../src/multiuser/release.js';
import {APP_NAME,APP_DESCRIPTION} from '../src/branding.js';
export function candidateManifest(original) {
  return {...original,id:'/capo-auditorias-candidata/',name:APP_NAME,short_name:APP_NAME,
    description:APP_DESCRIPTION};
}
export function candidateHtml(html) {
  return html.replace(/<title>[^<]*<\/title>/,`<title>${APP_NAME}</title>`)
    .replace(/(<meta\s+name="description"\s+content=")[^"]*(")/,`$1${APP_DESCRIPTION}$2`);
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const manifest=JSON.parse(await readFile('dist-v2/manifest.webmanifest','utf8'));
  await writeFile('dist-v2/manifest.webmanifest',JSON.stringify(candidateManifest(manifest),null,2)+'\n');
  await writeFile('dist-v2/index.html',candidateHtml(await readFile('dist-v2/index.html','utf8')));
  await writeFile('dist-v2/candidate-release.json',JSON.stringify({version:CANDIDATE_RELEASE,definitive:false})+'\n');
  console.log('Metadatos de aceptación 2.0 preparados; identidad/iconos conservados.');
}
