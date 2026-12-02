const LOGIN_RE=/^[a-z0-9][a-z0-9_.@-]{2,79}$/;
const toHex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const randomSecret=()=>toHex(crypto.getRandomValues(new Uint8Array(32)));
async function digest(s){return toHex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))}
async function passwordHash(password,salt){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);return toHex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},key,256))}
const safeEqual=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
function sessionName(request,env){const u=new URL(request.url);return env.LOCAL_DEV===true&&['localhost','127.0.0.1'].includes(u.hostname)?'campus_local_session':'__Host-campus_session'}
async function readObject(env,key){const o=await env.BUCKET.get(key);return o?o.json():null;}
async function identity(request,env){if(!env.BUCKET)return null;const token=cookies(request)[sessionName(request,env)];if(!token||!/^[a-f0-9]{64}$/.test(token))return null;const session=await readObject(env,'auth/sessions/'+await digest(token));if(!session||session.expiresAt<=Date.now())return null;const account=await readObject(env,'auth/accounts/'+session.login);if(!account||session.version!==account.sessionVersion)return null;return {id:account.id,email:'',provider:'password',login:account.login};}
function sessionCookie(request,env,token='',age=0){const local=sessionName(request,env)==='campus_local_session';return `${sessionName(request,env)}=${token}; Path=/; HttpOnly; ${local?'':'Secure; '}SameSite=Lax; Max-Age=${age}`}
async function startSession(request,env,account,data={ok:true}){const token=randomSecret();await env.BUCKET.put('auth/sessions/'+await digest(token),JSON.stringify({login:account.login,version:account.sessionVersion,expiresAt:Date.now()+7*86400000}));const r=json(data);r.headers.set('Set-Cookie',sessionCookie(request,env,token,7*86400));return r;}
async function throttleAuth(env,key,limit){const slot='auth/limits/'+await digest(key)+'/'+Math.floor(Date.now()/900000);for(let n=0;n<6;n++){const obj=await env.BUCKET.get(slot),count=obj?(await obj.json()).count:0;if(count>=limit)serviceError('Слишком много попыток. Попробуйте через 15 минут.',429);const saved=await env.BUCKET.put(slot,JSON.stringify({count:count+1}),{onlyIf:obj?{etagMatches:obj.etag}:new Headers({'If-None-Match':'*'})});if(saved)return;}serviceError('Запрос уже обрабатывается. Попробуйте позже.',429)}
async function passwordAuth(request,env,path){
if(request.method!=='POST')return json({error:'Метод не поддерживается.'},405);
if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Недопустимый источник запроса.'},403);
if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'Ожидается JSON.'},415);
if(!env.BUCKET)return json({error:'Хранилище недоступно.'},503);
try{const b=await boundedJSON(request,6000),action=path.slice('/api/auth/'.length);
if(action==='logout'){const token=cookies(request)[sessionName(request,env)];if(token&&/^[a-f0-9]{64}$/.test(token))await env.BUCKET.delete('auth/sessions/'+await digest(token));const r=json({ok:true});r.headers.set('Set-Cookie',sessionCookie(request,env));return r;}
if(!['signup','login','recover','password'].includes(action))return json({error:'Не найдено.'},404);
const login=typeof b.login==='string'?b.login.trim().toLowerCase():'';
if(action!=='password'&&!LOGIN_RE.test(login))serviceError('Логин: 3–80 символов; латинские буквы, цифры, точка, @, дефис или _.');
if(typeof b.password!=='string'||b.password.length>128||b.password.length<(action==='login'?1:12))serviceError('Пароль должен содержать от 12 до 128 символов.');
const ip=request.headers.get('cf-connecting-ip')||'local';await throttleAuth(env,'ip:'+ip,60);
if(action==='password'){const user=await identity(request,env);if(!user)serviceError('Войдите в аккаунт.',401);const a=await readObject(env,'auth/accounts/'+user.login);await throttleAuth(env,'account:'+a.login,15);if(typeof b.currentPassword!=='string'||!safeEqual(await passwordHash(b.currentPassword,a.salt),a.passwordHash))serviceError('Текущий пароль неверен.');const salt=randomSecret();a.salt=salt;a.passwordHash=await passwordHash(b.password,salt);a.sessionVersion=randomSecret();await env.BUCKET.put('auth/accounts/'+a.login,JSON.stringify(a));return startSession(request,env,a);}
await throttleAuth(env,'account:'+login,15);
if(action==='signup'){
const name=typeof b.name==='string'?b.name.trim():'';if(!['student','teacher'].includes(b.role))serviceError('Выберите роль: студент или преподаватель.');if(name.length<2||name.length>60||!universities.includes(b.university)||![1,2,3,4,5,6].includes(b.year))serviceError('Укажите имя, вуз и курс.');
const salt=randomSecret(),recoveryCode=randomSecret(),account={id:'local:'+crypto.randomUUID(),login,salt,passwordHash:await passwordHash(b.password,salt),recoveryHash:await digest(recoveryCode),sessionVersion:randomSecret(),createdAt:new Date().toISOString()};
const saved=await env.BUCKET.put('auth/accounts/'+login,JSON.stringify(account),{onlyIf:new Headers({'If-None-Match':'*'})});if(!saved)serviceError('Этот логин уже занят.',409);
await env.BUCKET.put('users/'+encodeURIComponent(account.id)+'/profile',JSON.stringify({name,university:b.university,year:b.year,role:b.role}));return startSession(request,env,account,{ok:true,recoveryCode});
}
const storedAccount=await env.BUCKET.get('auth/accounts/'+login),account=storedAccount?await storedAccount.json():null;
if(action==='login'){const hashed=await passwordHash(b.password,account?.salt||'unknown-account-dummy-salt');if(!account||!safeEqual(hashed,account.passwordHash))serviceError('Неверный логин или пароль.',401);return startSession(request,env,account);}
if(action==='recover'){if(!account||typeof b.recoveryCode!=='string'||!safeEqual(await digest(b.recoveryCode.trim()),account.recoveryHash))serviceError('Неверный логин или код восстановления.',401);const salt=randomSecret(),recoveryCode=randomSecret();account.salt=salt;account.passwordHash=await passwordHash(b.password,salt);account.recoveryHash=await digest(recoveryCode);account.sessionVersion=randomSecret();const changed=await env.BUCKET.put('auth/accounts/'+login,JSON.stringify(account),{onlyIf:{etagMatches:storedAccount.etag}});if(!changed)serviceError('Код уже использован или данные изменились.',409);return startSession(request,env,account,{ok:true,recoveryCode});}
}catch(e){return json({error:e.status?e.message:'Не удалось выполнить запрос. Попробуйте ещё раз.'},e.status||500);}
}
