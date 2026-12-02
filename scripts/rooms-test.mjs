import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const data=new Map();
const env={BUCKET:{get:async k=>data.has(k)?{etag:'new',json:async()=>JSON.parse(data.get(k))}:null,put:async(k,v,o)=>{if(o?.onlyIf instanceof Headers&&data.has(k))return null;data.set(k,v);return {etag:'new'}},list:async({prefix,cursor})=>({objects:[...data.keys()].filter(k=>k.startsWith(prefix)&&(!cursor||k>cursor)).map(key=>({key})),truncated:false})}};
let call=async function(path,uid,body){const r=await worker.fetch(new Request('https://campus.test/api/'+path,{method:body===undefined?'GET':'POST',headers:{...(uid?{cookie:uid}:{}),...(body===undefined?{}:{'content-type':'application/json',origin:'https://campus.test'})},body:body===undefined?undefined:JSON.stringify(body)}),env);return {status:r.status,...await r.json()}}
test('teacher creates room, students join by code, answers stay private and replay is blocked',async()=>{
 const sessions={};for(const name of ['teacher','student','outsider']){const r=await worker.fetch(new Request('https://campus.test/api/auth/signup',{method:'POST',headers:{origin:'https://campus.test','content-type':'application/json'},body:JSON.stringify({login:name,name,password:'a-strong-password-123',university:'ИТМО',year:2})}),env);assert.equal(r.status,200);sessions[name]=r.headers.get('set-cookie').split(';')[0]}
 const oldCall=call;call=(path,name,body)=>oldCall(path,sessions[name],body);
 const group=(await call('groups','teacher',{name:'Группа',area:'Аналитика'})).group;
 const base=`groups/${group.id}/rooms`;
 assert.equal((await call(base,'outsider',{title:'Нет доступа',questions:[]})).status,403);
 const created=await call(base,'teacher',{title:'Проверка',topic:'Данные',questions:[{type:'quiz',text:'Что такое база данных?',options:['Хранилище','Принтер'],answer:0,points:10}]});
 assert.equal(created.status,201);const id=created.room.id;
 assert.equal((await call('rooms/join','student',{code:id})).status,404);
 assert.equal((await call(`${base}/${id}/start`,'teacher',{})).room.status,'waiting');
 assert.equal((await call('rooms/join','student',{code:id})).status,200);
 assert.equal((await call(`${base}/${id}`,'outsider')).status,403);
 let view=await call(`${base}/${id}`,'student');assert.equal(view.room.questions[0].answer,undefined);assert.equal(view.participants,undefined);
 assert.equal((await call(`${base}/${id}/answer`,'student',{answer:0})).status,409);
 assert.equal((await call(`${base}/${id}/start`,'teacher',{})).room.status,'live');
 assert.equal((await call(`${base}/${id}/answer`,'student',{answer:0})).points,10);
 assert.equal((await call(`${base}/${id}/answer`,'student',{answer:0})).status,409);
 view=await call(`${base}/${id}`,'teacher');assert.equal((await call(base,'teacher')).rooms.length,1);assert.equal(view.answers.length,1);assert.equal(view.participants.length,1);
 assert.equal((await call(`${base}/${id}/finish`,'student',{})).status,403);
 assert.equal((await call(`${base}/${id}/finish`,'teacher',{})).room.status,'finished');
 assert.equal((await call(`${base}/${id}`,'student')).room.questions[0].answer,0);
});
