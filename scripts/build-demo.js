import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root = new URL('../',import.meta.url);
const path = f=>fileURLToPath(new URL(f,root));
await mkdir(path('dist/'), {recursive:true});
for(const file of ['styles.css','app.js','demo-api.js'])await copyFile(path('public/'+file),path('dist/'+file));
await copyFile(path('src/catalog.js'),path('dist/catalog.js'));
const html=(await readFile(path('public/index.html'),'utf8'))
  .replace('<meta charset="utf-8">','<meta charset="utf-8"><meta name="cloudops-mode" content="browser-demo">')
  .replace('Portfolio learning platform · Demo accounts and progress may reset.','Interactive portfolio demo · Profiles and progress are saved only in this browser.')
  .replace('Explore practical learning paths in AWS, DevOps and cloud-native engineering. Start with a course and track your progress as you go.','Explore practical learning paths in AWS, DevOps and cloud-native engineering. Try the interactive demo, with profiles and progress stored privately in this browser.');
await writeFile(path('dist/index.html'),html);
console.log('Built standalone CloudOps Academy browser demo in dist/');
