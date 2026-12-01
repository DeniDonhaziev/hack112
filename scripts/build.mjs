import fs from 'node:fs/promises';
await fs.mkdir('dist/server',{recursive:true});
await fs.writeFile('dist/server/index.js',(await fs.readFile('src/worker.js','utf8')).replace("import {courses} from './courses.js';",await fs.readFile('src/courses.js','utf8')).replace('/*COMMUNITY*/',await fs.readFile('src/community.js','utf8')).replace('/*HTML*/',JSON.stringify((await fs.readFile('src/index.html','utf8')).replace('/*COMMUNITY_CLIENT*/',await fs.readFile('src/community-client.js','utf8')).replace('/*COMMUNITY_CSS*/',await fs.readFile('src/community.css','utf8')))));
