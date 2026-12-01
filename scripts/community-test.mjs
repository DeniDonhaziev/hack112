import {test} from 'node:test';import assert from 'node:assert/strict';import worker from '../dist/server/index.js';
const map=new Map(),env={BUCKET:{get:async k=>map.has(k)?{json:async()=>JSON.parse(map.get(k))}:null,put:async(k,v)=>map.set(k,v),list:async({prefix})=>({objects:[...map.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),truncated:false})}};
async function call(path,uid,body){const r=await worker.fetch(new Request('https://campus.test/api/'+path,{method:body?'POST':'GET',headers:{...(uid?{'oai-authenticated-user-id':uid}:{}),...(body?{'content-type':'application/json',origin:'https://campus.test'}:{})},body:body?JSON.stringify(body):undefined}),env);return {status:r.status,...await r.json()}}
const profile=name=>({name,university:'ИТМО',year:2});
test('group lifecycle, teacher permissions, server scoring, isolation, replay and ranking',async()=>{
for(const uid of ['owner','student','outsider'])assert.equal((await call('profile',uid,profile(uid))).status,200);
const created=await call('groups','owner',{name:'Команда аналитиков',area:'Аналитика'});assert.equal(created.status,201);const id=created.group.id;
assert.equal((await call('groups/'+id,'outsider')).status,403);
assert.equal((await call('groups/join','student',{code:id})).status,200);
const task={title:'Проверка знаний',questions:[{text:'Сколько будет два плюс два?',options:['1','2','3','4'],answer:3,explanation:'Дважды два равно четырём.'},{text:'Сколько будет два плюс один?',options:['1','2','3','4'],answer:2}]};
assert.equal((await call('groups/'+id+'/tasks','student',task)).status,403);
const posted=await call('groups/'+id+'/tasks','owner',task);assert.equal(posted.status,201);
const detail=await call('groups/'+id,'student');assert.equal(detail.tasks.length,1);assert.equal(detail.tasks[0].questions[0].answer,undefined);assert.equal(detail.tasks[0].questions[0].explanation,undefined);assert.equal(detail.tasks[0].author,undefined);
assert.equal((await call('groups/'+id+'/submit','outsider',{task:posted.id,answers:[3,2]})).status,403);
assert.equal((await call('groups/'+id+'/submit','owner',{task:posted.id,answers:[3,2]})).status,403);
assert.equal((await call('groups/'+id+'/submit','student',{task:posted.id,answers:[3]})).status,400);
const first=await call('groups/'+id+'/submit','student',{task:posted.id,answers:[3,0]});assert.equal(first.added,25);assert.equal(first.correct,1);
const second=await call('groups/'+id+'/submit','student',{task:posted.id,answers:[3,2]});assert.equal(second.added,25);
await Promise.all(Array.from({length:5},()=>call('groups/'+id+'/submit','student',{task:posted.id,answers:[3,2]})));
const after=await call('groups/'+id,'student');assert.equal(after.leaderboard[0].xp,50);assert.equal(after.leaderboard[0].me,true);assert.equal(after.tasks[0].completed,2);
assert.equal((await call('game','student')).xp,50);assert.equal((await call('game','outsider')).xp,0);
const mid=after.memberId;assert.equal((await call('groups/'+id+'/teacher','student',{memberId:mid})).status,403);assert.equal((await call('groups/'+id+'/teacher','owner',{memberId:mid})).status,200);assert.equal((await call('groups/'+id+'/tasks','student',task)).status,201);
assert.equal((await call('groups/join','student',{code:id})).status,200);assert.equal((await call('groups/'+id,'student')).teacher,true);
});
test('unauthenticated requests cannot access groups or gamification',async()=>{assert.equal((await call('groups',null)).status,401);assert.equal((await call('game',null)).status,401)});
