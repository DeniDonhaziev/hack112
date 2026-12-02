import Head from 'next/head';
import Script from 'next/script';
import {useEffect, useState} from 'react';
import App from '../components/App';
import {Catalog, type Props} from '../components/Catalog';

declare global {
  interface Window {renderCampusCatalog: (props: Props)=>void; showHome?: ()=>void}
}
export default function Home() {
  const [catalog, setCatalog] = useState<Props>({courses:[], open:()=>{}});
  const [ready,setReady] = useState(false);
  useEffect(()=>{
    window.renderCampusCatalog = setCatalog;
    setReady(true);
  },[]);
  return <><Head><link rel="icon" href="/favicon.svg"/><title>Кампус — учись в своём ритме</title></Head>
    <App catalog={<Catalog {...catalog}/>}/>
    {ready && <Script src="/learning.js" strategy="afterInteractive"/>}
  </>;
}
