import React, { useState } from 'react';
import App from './App.jsx';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

const universities = ['МГУ','НИУ ВШЭ','ИТМО','МФТИ','СПбГУ','МГТУ им. Баумана','ГГНТУ','ЧГУ','ЧГПУ'];
const firstUniversity = course => [...course.unis].sort((a,b) => a.localeCompare(b,'ru'))[0] || '';

function CourseCard({course, open}) {
  return <article className="card">
    <div className={'card-art '+course.color}><span className="level">{course.level}</span><span className="symbol" aria-hidden="true">{course.symbol}</span></div>
    <div className="card-body"><span className="category">{course.area}</span><h3>{course.title}</h3><p>{course.desc}</p>
      <div className="card-unis">{course.unis.join(' · ')}</div>
      <div className="card-footer"><span>◷ {course.hours} ч · Уроков: {course.lessons.length}</span><button onClick={()=>open(course.id)}>Открыть трек</button></div>
    </div>
  </article>;
}

function Catalog({courses, preferred, open, error}) {
  const [university, setUniversity] = useState('');
  const [area, setArea] = useState('');
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState('recommended');
  const query = search.trim().toLowerCase();
  const matches = courses.filter(c => (!university || c.unis.includes(university)) && (!area || area===c.area) && [c.title,c.area,c.desc].join(' ').toLowerCase().includes(query));
  const comparators = {
    recommended: (a,b)=>Number(b.unis.includes(preferred))-Number(a.unis.includes(preferred)),
    short: (a,b)=>a.hours-b.hours,
    name: (a,b)=>a.title.localeCompare(b.title,'ru'),
    university: (a,b)=>firstUniversity(a).localeCompare(firstUniversity(b),'ru')
  };
  matches.sort(comparators[order]);
  return <>
    <section className="universities" aria-label="Выбор вуза"><span>Найди направление для своего вуза</span><div className="uni-list" style={{flexWrap:'wrap'}}>{universities.map(u=><button key={u} onClick={()=>{setUniversity(u);document.getElementById('catalog').scrollIntoView()}}>{u}</button>)}</div></section>
    <section id="catalog"><div className="sectionhead"><div><h2>Учебные треки</h2><p>Выбери тему и начни с первого урока.</p></div><span className="count" aria-live="polite">Найдено: {matches.length}</span></div>
      <div className="filter-panel"><div className="filter-row">
        <div className="search"><input type="search" aria-label="Поиск трека" placeholder="Что хочешь изучить?" value={search} onChange={e=>setSearch(e.target.value)}/></div>
        <select aria-label="Фильтр по вузу" value={university} onChange={e=>setUniversity(e.target.value)}><option value="">Все вузы</option>{universities.map(u=><option key={u}>{u}</option>)}</select>
        <select aria-label="Сортировка" value={order} onChange={e=>setOrder(e.target.value)}><option value="recommended">Рекомендуемые</option><option value="short">Сначала короткие</option><option value="university">По вузу</option><option value="name">По названию</option></select>
      </div><div className="chips">{['',...new Set(courses.map(c=>c.area))].map(a=><button key={a} className={'chip '+(a===area?'active':'')} aria-pressed={a===area} onClick={()=>setArea(a)}>{a||'Все направления'}</button>)}</div></div>
      <div className="cards">{error ? <div className="empty">{error} <button onClick={()=>location.reload()}>Повторить загрузку</button></div> : matches.length ? matches.map(c=><CourseCard key={c.id} course={c} open={open}/>) : <div className="empty">Подходящих треков нет. <button onClick={()=>{setArea('');setSearch('');setUniversity('')}}>Сбросить фильтры</button></div>}</div>
      <small>Авторские подборки по направлениям подготовки. Время включает самостоятельную практику.</small>
    </section>
  </>;
}

const app = createRoot(document.getElementById('app'));
flushSync(() => app.render(<App/>));

const root = createRoot(document.getElementById('catalog-root'));
window.renderCampusCatalog = props => root.render(<Catalog {...props}/>);
