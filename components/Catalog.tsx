import {useState} from 'react';
interface Course {id:string; unis:string[]; area:string; title:string; desc:string; hours:number; lessons:unknown[]; color:string; symbol:string; level:string}
export interface Props {courses: Course[]; preferred?:string; open:(id:string)=>void; error?:string}
const universities = ['МГУ','НИУ ВШЭ','ИТМО','МФТИ','СПбГУ','МГТУ им. Баумана','ГГНТУ','ЧГУ','ЧГПУ'];
const firstUniversity = (course: Course) => [...course.unis].sort((a,b) => a.localeCompare(b,'ru'))[0] || '';

function CourseCard({course, open}: {course: Course; open: Props["open"]}) {
  return <article className="card">
    <div className={'card-art '+course.color}><span className="level">{course.level}</span><span className="symbol" aria-hidden="true">{course.symbol}</span></div>
    <div className="card-body"><span className="category">{course.area}</span><h3>{course.title}</h3><p>{course.desc}</p>
      <div className="card-unis">{course.unis.join(' · ')}</div>
      <div className="card-footer"><span>◷ {course.hours} ч · Уроков: {course.lessons.length}</span><button onClick={()=>open(course.id)}>Открыть трек</button></div>
    </div>
  </article>;
}

export function Catalog({courses, preferred, open, error}: Props) {
  const [university, setUniversity] = useState('');
  const [area, setArea] = useState('');
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<keyof typeof comparators>('recommended');
  const query = search.trim().toLowerCase();
  const matches = courses.filter(c => (!university || c.unis.includes(university)) && (!area || area===c.area) && [c.title,c.area,c.desc].join(' ').toLowerCase().includes(query));
  const comparators: Record<"recommended"|"short"|"name"|"university",(a:Course,b:Course)=>number> = {
    recommended: (a,b)=>Number(b.unis.includes(preferred ?? ''))-Number(a.unis.includes(preferred ?? '')),
    short: (a,b)=>a.hours-b.hours,
    name: (a,b)=>a.title.localeCompare(b.title,'ru'),
    university: (a,b)=>firstUniversity(a).localeCompare(firstUniversity(b),'ru')
  };
  matches.sort(comparators[order]);
  return <>
    <section className="universities" aria-label="Выбор вуза"><span>Найди направление для своего вуза</span><div className="uni-list flex-wrap" >{universities.map(u=><button key={u} onClick={()=>{setUniversity(u);document.getElementById('catalog')?.scrollIntoView()}}>{u}</button>)}</div></section>
    <section id="catalog"><div className="sectionhead"><div><h2>Учебные треки</h2><p>Выбери тему и начни с первого урока.</p></div><span className="count" aria-live="polite">Найдено: {matches.length}</span></div>
      <div className="filter-panel"><div className="filter-row">
        <div className="search"><input type="search" aria-label="Поиск трека" placeholder="Что хочешь изучить?" value={search} onChange={e=>setSearch(e.target.value)}/></div>
        <select aria-label="Фильтр по вузу" value={university} onChange={e=>setUniversity(e.target.value)}><option value="">Все вузы</option>{universities.map(u=><option key={u}>{u}</option>)}</select>
        <select aria-label="Сортировка" value={order} onChange={e=>setOrder(e.target.value as keyof typeof comparators)}><option value="recommended">Рекомендуемые</option><option value="short">Сначала короткие</option><option value="university">По вузу</option><option value="name">По названию</option></select>
      </div><div className="chips">{['',...new Set(courses.map(c=>c.area))].map(a=><button key={a} className={'chip '+(a===area?'active':'')} aria-pressed={a===area} onClick={()=>setArea(a)}>{a||'Все направления'}</button>)}</div></div>
      <div className="cards">{error ? <div className="empty">{error} <button onClick={()=>location.reload()}>Повторить загрузку</button></div> : matches.length ? matches.map(c=><CourseCard key={c.id} course={c} open={open}/>) : <div className="empty">Подходящих треков нет. <button onClick={()=>{setArea('');setSearch('');setUniversity('')}}>Сбросить фильтры</button></div>}</div>
      <small>Авторские подборки по направлениям подготовки. Время включает самостоятельную практику.</small>
    </section>
  </>;
}

