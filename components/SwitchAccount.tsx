import {useState} from 'react';

export default function SwitchAccount(){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function switchAccount(){
    if(busy)return;
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
      if(!response.ok)throw Error('Не удалось выйти из аккаунта. Попробуйте ещё раз.');
      window.location.assign('/?login=1');
    }catch(e){setError((e as Error).message);setBusy(false)}
  }
  return <span className="inline-flex flex-col items-end gap-1"><button type="button" className="rounded-xl border border-[#cad4cd] px-4 py-2 font-semibold" disabled={busy} onClick={switchAccount}>{busy?'Выходим…':'Сменить аккаунт'}</button>{error&&<small role="alert" className="text-red-700">{error}</small>}</span>
}
