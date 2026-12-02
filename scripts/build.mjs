import fs from 'node:fs/promises';import {build} from 'esbuild';
await fs.mkdir('dist/server',{recursive:true});await fs.mkdir('work',{recursive:true});
let html;
// Function replacements avoid treating dollar sequences in source as replacement patterns.
html=await fs.readFile('src/index.html','utf8');for(const [marker,file] of [['COMMUNITY_CLIENT','community-client.js'],['SERVICES_CLIENT','services-client.js'],['ACADEMY_CLIENT','academy-client.js'],['COMMUNITY_CSS','community.css']]){const value=await fs.readFile('src/'+file,'utf8');html=html.replace('/*'+marker+'*/',()=>value)}
const client = await build({entryPoints:['src/catalog.jsx'], bundle:true, minify:true, write:false, define:{'process.env.NODE_ENV':'"production"'}});
html = html.replace('/*REACT_BUNDLE*/', () => client.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
let source=await fs.readFile('src/worker.js','utf8');source=source.replace("import {courses} from './courses.js';",()=> '/*COURSES*/');for(const [marker,file] of [['COURSES','courses.js'],['COMMUNITY','community.js'],['SERVICES','services.js'],['PASSWORD_AUTH','password-auth.js'],['ACADEMY','academy.js']]){const value=await fs.readFile('src/'+file,'utf8');source=source.replace('/*'+marker+'*/',()=>value)}source=source.replace('/*HTML*/',()=>JSON.stringify(html));const sourceZipBase64=(await fs.readFile('src/download-source.b64','utf8')).trim();source=source.replace('/*SOURCE_ZIP*/',()=>JSON.stringify(sourceZipBase64));await fs.writeFile('work/worker-entry.mjs',source);
await build({entryPoints:['work/worker-entry.mjs'],bundle:true,format:'esm',platform:'neutral',conditions:['workerd','browser','import'],mainFields:['module','main'],target:'es2022',external:['node:*'],outfile:'dist/server/index.js',minify:true});
