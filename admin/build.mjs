import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { prepare } from '../catalog.js';

const text = path => readFileSync(path, 'utf8');
const asset = path => readFileSync(path).toString('base64');
const out = await build({ entryPoints:['app.js'], bundle:true, platform:'browser',
  write:false, minify:true, legalComments:'inline', target:'es2022' });
const code = out.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const hash = createHash('sha256').update(code).digest('base64');
const demo = JSON.parse(text('../data.json')).activities
  .filter(a => !['WL-079','WL-080'].includes(a.ref))
  .map(a => ({...a, topic:prepare(a).topic, readiness:'unknown', trial_status:'unknown', visibility:'draft'}));
const media = Object.fromEntries(demo.map(a=>[a.images[0],asset('../images/'+a.images[0])]));
const html = text('page.html')
  .replace('SCRIPT_HASH',hash)
  .replace('MARK',asset('../images/mark.svg'))
  .replace('LYNX',asset('../images/lynx.webp'))
  .replace('STYLE',()=>text('style.css').replace('FONT',asset('../fonts/nunito.woff2'))+'\n/* '+text('../fonts/OFL.txt')+' */')
  .replace('EXAMPLES',()=>JSON.stringify({demo,media}).replaceAll('<','\\u003c'))
  .replace('APP_JS',()=>code);
writeFileSync(process.argv[2] || 'WonderLynx2-Admin.html',html);
