import {courses} from './courses.js';
const universities=['МГУ','НИУ ВШЭ','ИТМО','МФТИ','СПбГУ','МГТУ им. Баумана','ГГНТУ','ЧГУ','ЧГПУ','Другой вуз'];
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
/*COMMUNITY*/
/*ROOMS*/
/*SERVICES*/
/*PASSWORD_AUTH*/
/*ACADEMY*/
export default {async fetch(request,env,ctx){
const url=new URL(request.url),path=url.pathname;
try {
if(path==='/api/config')return json({passwordAuth:true,ai:!!env.OPENROUTER_API_KEY});
if(path.startsWith('/api/auth/'))return await passwordAuth(request,env,path);
if(path==='/api/courses')return json((await courseCatalog(env)).map(c=>({...c,lessons:c.lessons.map(({answer,explanation,...l})=>l)})));
if(path.startsWith('/api/')){
const currentIdentity=await identity(request,env),uid=currentIdentity?.id;
if(!uid)return json({error:'Войдите в аккаунт, чтобы сохранить свой прогресс.'},401);
if(!env.BUCKET)return json({error:'Хранилище временно недоступно. Попробуйте позже.'},503);
const root='users/'+encodeURIComponent(uid)+'/';
const read=async key=>{const obj=await env.BUCKET.get(root+key);return obj?obj.json():null;};
if(path.startsWith('/api/academy/'))return await academy(request,env,uid,path,ctx);
if(request.method!=='GET'){
if(request.headers.get('origin')!==url.origin)return json({error:'Недопустимый источник запроса'},403);
if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'Ожидается JSON'},415);
if(Number(request.headers.get('content-length')||0)>(path.endsWith('/slides')?180000:32000))return json({error:'Запрос слишком большой'},413);
}
if(path==='/api/tutor')return await tutor(request,env,uid);
if(path==='/api/rooms/join'||path==='/api/rooms/generate'||/^\/api\/groups\/[a-f0-9]{16}\/rooms/.test(path))return await rooms(request,env,uid,path,await read('profile'));
if(path.startsWith('/api/groups')||path==='/api/game')return await community(request,env,uid,path,await read('profile'));
if(path==='/api/me'&&request.method==='GET'){
const profile=await read('profile');const attempts={};
await Promise.all((await courseCatalog(env)).map(async c=>{attempts[c.id]=await Promise.all(c.lessons.map(async(_,i)=>{const a=await read('progress/'+c.id+'/'+i),win=await read('wins/'+c.id+'/'+i);return win?{...a,completed:true}:a}));}));
return json({profile,attempts,email:currentIdentity.email,provider:currentIdentity.provider,isAdmin:(env.ADMIN_LOGINS||'').split(',').includes(currentIdentity.login)});
}
if(path==='/api/profile'&&request.method==='POST'){
const b=await request.json();const name=typeof b.name==='string'?b.name.trim():'';
if(name.length<2||name.length>60||!universities.includes(b.university)||![1,2,3,4,5,6].includes(b.year))return json({error:'Укажите имя (2–60 символов), вуз и курс.'},400);
const oldProfile=await read('profile');const profile={...oldProfile,name,university:b.university,year:b.year};await env.BUCKET.put(root+'profile',JSON.stringify(profile));return json({profile});
}
if(path==='/api/answer'&&request.method==='POST'){
if(!await read('profile'))return json({error:'Сначала создайте профиль студента.'},409);
const b=await request.json(),c=(await courseCatalog(env)).find(c=>c.id===b.course),l=c?.lessons[b.lesson];
if(!Number.isInteger(b.lesson)||!l||!Number.isInteger(b.answer)||b.answer<0||b.answer>=l.options.length)return json({error:'Некорректное задание'},400);
const key='progress/'+c.id+'/'+b.lesson,prev=await read(key),correct=b.answer===l.answer;
const record={completed:correct||!!prev?.completed,lastCorrect:correct,answer:b.answer,updatedAt:new Date().toISOString()};
if(correct&&!await read('wins/'+c.id+'/'+b.lesson)){await env.BUCKET.put(root+'wins/'+c.id+'/'+b.lesson,JSON.stringify({date:new Date().toISOString()}));}
const attempt={course:c.id,topic:c.title,correct:correct?1:0,total:1,question:l.question,chosen:l.options[b.answer],date:new Date().toISOString()};await env.BUCKET.put(root+'attempts/'+crypto.randomUUID(),JSON.stringify(attempt));
await env.BUCKET.put(root+key,JSON.stringify(record));return json({correct,explanation:l.explanation,record});
}
return json({error:'Не найдено'},404);
}
return json({error:'Не найдено'},404);
}catch(e){return json({error:'Не удалось выполнить запрос. Попробуйте ещё раз.'},500);}
}};
