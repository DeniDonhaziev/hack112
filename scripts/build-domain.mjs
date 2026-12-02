import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {build} from 'esbuild';
let source=await readFile('src/worker.js','utf8');
source=source.replace("import {courses} from './courses.js';",()=> '/*COURSES*/');
for(const [marker,file] of Object.entries({COURSES:'courses',COMMUNITY:'community',ROOMS:'rooms',SERVICES:'services',PASSWORD_AUTH:'password-auth',ACADEMY:'academy'})){
  const module=await readFile('src/'+file+'.js','utf8');
  source=source.replace('/*'+marker+'*/',()=>module);
}
await mkdir('work',{recursive:true});
await writeFile('work/domain.mjs',source);
await build({entryPoints:['work/domain.mjs'],bundle:true,format:'esm',platform:'node',outfile:'dist/server/index.js'});
