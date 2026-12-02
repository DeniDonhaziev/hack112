const areas=['Программирование','Математика','Аналитика','Искусственный интеллект','Английский язык'];
const clean=(s,max=120)=>typeof s==='string'?s.trim().slice(0,max):'';
async function community(request,env,uid,path,profile){
const bucket=env.BUCKET;
const get=async k=>{const o=await bucket.get(k);return o?o.json():null;};
const put=(k,v)=>bucket.put(k,JSON.stringify(v));
const list=async prefix=>{let cursor,all=[];do{const r=await bucket.list({prefix,cursor});all.push(...r.objects);cursor=r.truncated?r.cursor:undefined;}while(cursor);return (await Promise.all(all.map(o=>get(o.key)))).filter(Boolean);};
const who=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(uid)))).map(b=>b.toString(16).padStart(2,'0')).join('');
const uroot='users/'+encodeURIComponent(uid)+'/';
const body=async()=>{const t=await request.text();if(t.length>32000)throw new Error('Слишком большое задание');return JSON.parse(t);};
const fail=(s,status=400)=>json({error:s},status);
const publicGroup=g=>({id:g.id,name:g.name,area:g.area,year:g.year||1,description:g.description,createdAt:g.createdAt});
if(path==='/api/game'&&request.method==='GET'){
const lessons=await list(uroot+'wins/');const completions=await Promise.all((await courseCatalog(env)).flatMap(c=>c.lessons.map(async(_,i)=>!!(await get(uroot+'wins/'+c.id+'/'+i))||!!(await get(uroot+'progress/'+c.id+'/'+i))?.completed)));const passed=completions.filter(Boolean).length;
const groupWins=await list(uroot+'groupwins/');const xp=passed*25+groupWins.reduce((s,x)=>s+x.points,0);
const dates=[...new Set([...lessons,...groupWins].map(x=>(x.date||x.updatedAt||'').slice(0,10)).filter(Boolean))].sort().reverse();
const today=new Date().toISOString().slice(0,10),yesterday=new Date(Date.now()-86400000).toISOString().slice(0,10);let streak=0;
if(dates[0]===today||dates[0]===yesterday){let last=new Date(dates[0]).getTime();for(const d of dates){if(new Date(d).getTime()!==last)break;streak++;last-=86400000;}}
return json({xp,level:Math.floor(xp/150)+1,next:150-xp%150,streak,passed,groupTests:new Set(groupWins.map(x=>x.task)).size,badges:[{name:'Первый шаг',icon:'✦',earned:passed+groupWins.length>0,desc:'Первый правильный ответ'},{name:'Разгон',icon:'ϟ',earned:xp>=150,desc:'Набери 150 XP'},{name:'Знаток',icon:'✺',earned:passed>=9,desc:'Пройди 9 уроков'},{name:'В команде',icon:'♜',earned:groupWins.length>0,desc:'Реши вопрос в группе'},{name:'В ритме',icon:'♨',earned:streak>=3,desc:'Учись 3 дня подряд'}]});
}
if(!profile)return fail('Сначала создайте профиль студента.',409);
if(path==='/api/groups'&&request.method==='GET'){
const links=await list(uroot+'groups/');const groups=(await Promise.all(links.map(async x=>(await get('groups/'+x.id+'/members/'+who))?get('groups/'+x.id+'/meta'):null))).filter(Boolean);return json({groups:groups.map(publicGroup)});
}
if(path==='/api/groups'&&request.method==='POST'){
if(profile.role==='student')return fail('Создать группу может преподаватель.',403);
const b=await body();if(clean(b.name).length<3||!areas.includes(b.area))return fail('Название от 3 символов и направление обязательны.');
const id=crypto.randomUUID().replaceAll('-','').slice(0,16);const g={id,name:clean(b.name,80),area:b.area,year:Math.min(6,Math.max(1,Number(b.year)||profile.year||1)),description:clean(b.description,500),owner:who,createdAt:new Date().toISOString()};
await put('groups/'+id+'/meta',g);await put('groups/'+id+'/members/'+who,{id:who,name:profile.name,role:'teacher',joinedAt:g.createdAt});await put(uroot+'groups/'+id,{id});return json({group:publicGroup(g)},201);
}
if(path==='/api/groups/join'&&request.method==='POST'){
const b=await body(),id=clean(b.code).toLowerCase();if(!/^[a-f0-9]{16}$/.test(id))return fail('Введите 16-значный код группы.');const g=await get('groups/'+id+'/meta');if(!g)return fail('Группа с таким кодом не найдена.',404);
const key='groups/'+id+'/members/'+who;if(!await get(key))await put(key,{id:who,name:profile.name,role:'student',joinedAt:new Date().toISOString()});await put(uroot+'groups/'+id,{id});return json({group:publicGroup(g)});
}
const match=path.match(/^\/api\/groups\/([a-f0-9]{16})(?:\/(tasks|submit|teacher))?$/);if(!match)return fail('Не найдено',404);
const id=match[1],action=match[2],base='groups/'+id+'/',g=await get(base+'meta'),member=await get(base+'members/'+who);
if(!g||!member)return fail('Эта группа доступна только её участникам.',403);
const teacher=member.role==='teacher';
if(!action&&request.method==='GET'){
const [tasks,members,wins,bonuses]=await Promise.all([list(base+'tasks/'),list(base+'members/'),list(base+'wins/'),list(base+'bonuses/')]);
const scores=members.map(m=>({id:m.id,name:m.id===who?profile.name:m.name,role:m.role,me:m.id===who,xp:[...wins,...bonuses].filter(w=>w.member===m.id).reduce((s,w)=>s+w.points,0)})).sort((a,b)=>b.xp-a.xp||a.name.localeCompare(b.name,'ru'));
let rank=0,prev=-1;scores.forEach((s,i)=>{if(s.xp!==prev)rank=i+1;s.rank=rank;prev=s.xp;});
return json({group:publicGroup(g),teacher,owner:g.owner===who,memberId:who,leaderboard:scores,tasks:tasks.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(t=>({...t,author:undefined,isAuthor:t.author===who,questions:t.questions.map(({answer,explanation,...q})=>q),completed:wins.filter(w=>w.member===who&&w.task===t.id).length})),members:teacher?scores:undefined});
}
if(action==='teacher'&&request.method==='POST'){
if(g.owner!==who)return fail('Назначать преподавателей может только создатель группы.',403);const b=await body();if(!/^[a-f0-9]{64}$/.test(b.memberId))return fail('Участник не найден.');const key=base+'members/'+b.memberId,m=await get(key);if(!m)return fail('Участник не найден.',404);m.role='teacher';await put(key,m);return json({ok:true});
}
if(action==='tasks'&&request.method==='POST'){
if(!teacher)return fail('Публиковать задания могут только преподаватели этой группы.',403);
const b=await body();if(clean(b.title).length<3||!Array.isArray(b.questions)||b.questions.length<1||b.questions.length>10)return fail('Добавьте название и от 1 до 10 вопросов.');
const qs=[];for(const q of b.questions){if(clean(q.text,1000).length<5||!Array.isArray(q.options)||q.options.length!==4||q.options.some(o=>!clean(o,300))||!Number.isInteger(q.answer)||q.answer<0||q.answer>3)return fail('Заполните вопрос, 4 варианта и выберите правильный ответ.');qs.push({text:clean(q.text,1000),options:q.options.map(o=>clean(o,300)),answer:q.answer,explanation:clean(q.explanation,1000)});}
const task={id:crypto.randomUUID(),title:clean(b.title,120),description:clean(b.description,1500),questions:qs,author:who,authorName:profile.name,createdAt:new Date().toISOString()};await put(base+'tasks/'+task.id,task);return json({id:task.id},201);
}
if(action==='submit'&&request.method==='POST'){
const b=await body();if(typeof b.task!=='string'||!/^[a-f0-9-]{36}$/.test(b.task))return fail('Задание не найдено.');const t=await get(base+'tasks/'+b.task);if(!t)return fail('Задание не найдено.',404);if(t.author===who)return fail('Автор не получает баллы за собственное задание.',403);
if(t.deadline&&Date.now()>Date.parse(t.deadline))return fail('Срок выполнения задания истёк.',409);
if(!Array.isArray(b.answers)||b.answers.length!==t.questions.length||b.answers.some(a=>!Number.isInteger(a)||a<0||a>3))return fail('Ответьте на каждый вопрос.');
let added=0;const results=[];for(let i=0;i<t.questions.length;i++){const q=t.questions[i],correct=q.answer===b.answers[i];results.push({correct,explanation:q.explanation||'Верный ответ: '+q.options[q.answer]});if(correct){const key=base+'wins/'+who+'/'+t.id+'/'+i,old=await get(key);const win={task:t.id,member:who,question:i,points:q.points??25,date:old?.date||new Date().toISOString()};if(!old)added+=q.points??25;await put(key,win);await put(uroot+'groupwins/'+id+'/'+t.id+'/'+i,win);}}
const attempt={task:t.id,topic:t.topic||t.title,member:who,correct:results.filter(x=>x.correct).length,total:results.length,results,answers:b.answers,date:new Date().toISOString()};const attemptId=crypto.randomUUID();await put(base+'attempts/'+attemptId,attempt);await put(uroot+'attempts/'+attemptId,attempt);
if(results.every(x=>x.correct)&&t.completionPoints){const bonusKey=base+'bonuses/'+who+'/'+t.id,old=await get(bonusKey),bonus={task:t.id,member:who,points:t.completionPoints,date:old?.date||new Date().toISOString(),reason:'Тест выполнен полностью'};if(!old){added+=t.completionPoints;await put(bonusKey,bonus);await put(uroot+'groupwins/'+id+'/'+t.id+'/completion',bonus);}}
return json({results,added,correct:results.filter(x=>x.correct).length,total:results.length});
}
return fail('Метод не поддерживается',405);
}
