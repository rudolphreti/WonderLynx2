import { dirname, join } from 'node:path';
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { apps, examples as projects } from './edition.mjs';

const text = path => readFileSync(path, 'utf8');
const asset = path => readFileSync(path).toString('base64');
const hosted = process.argv[2] === '--pages';
const target = hosted ? process.argv[3] : process.argv[2] || 'WonderLynx2-Admin.html';
if (!target) throw new Error('Provide the target index.html for --pages');
const worker = await build({entryPoints:['pdf.js'],bundle:true,platform:'browser',write:false,
  target:'es2022',minify:true,legalComments:'inline',logOverride:{'empty-import-meta':'silent'}});
const pdf = worker.outputFiles[0].text + '\n/*\n' +
  ['node_modules/unpdf/LICENSE','node_modules/unpdf/dist/licenses/LICENSE_PDFJS'].map(text).join('\n') + '\n*/';
if (hosted) writeFileSync(join(dirname(target),'pdf.js'),pdf);
const out = await build({ define:{PDF_EMBEDDED:JSON.stringify(hosted ? null : pdf)}, entryPoints:['app.js'], bundle:true, platform:'browser',
  write:false, minify:true, legalComments:'inline', target:'es2022' });
const code = out.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const hash = createHash('sha256').update(code).digest('base64');
function examples() {
  const demo = projects();
  const media = Object.fromEntries(demo.map(a=>[a.images[0],asset('../images/'+a.images[0])]));
  return JSON.stringify({demo,media,apps}).replaceAll('<','\\u003c');
}
const html = text('page.html')
  .replace(/<!--LOCAL-->([\s\S]*?)<!--ENDLOCAL-->/g, hosted ? '' : '$1')
  .replace('<!--CATALOG-->', hosted ? '<a href="../">← Wróć do katalogu</a>' : '')
  .replace('<!--PUBLIC_LINK-->', hosted ? '<a href="../" target="_blank" rel="noopener">Otwórz katalog ↗</a>' : '')
  .replace('SCRIPT_HASH',hash)
  .replace('WORKER_SRC',hosted ? "'self'" : 'blob:')
  .replace('MARK',asset('../images/mark.svg'))
  .replace('LYNX',asset('../images/lynx.webp'))
  .replace('STYLE',()=>text('style.css').replace('FONT',asset('../fonts/nunito.woff2'))+'\n/* '+text('../fonts/OFL.txt')+' */')
  .replace('EXAMPLES',examples)
  .replace('APP_JS',()=>code);
writeFileSync(target,html);
