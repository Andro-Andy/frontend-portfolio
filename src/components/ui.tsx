import {useEffect,useState,type ReactNode} from 'react';
import {useReducedMotion} from 'motion/react';
import * as m from 'motion/react-m';
import {revealProps} from './animation';
export type IconName='arrow'|'mail'|'moon'|'sun'|'briefcase'|'cloud'|'wallet'|'github'|'download'|'plus'|'search'|'back'|'check'|'edit'|'trash'|'calendar';
export function Icon({name,size=20}:{name:IconName,size?:number}){
 const paths:Record<IconName,ReactNode>={arrow:<><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></>,back:<><path d="M19 12H5"/><path d="m11 18-6-6 6-6"/></>,mail:<><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></>,moon:<path d="M20 15.5A8 8 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z"/>,sun:<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></>,briefcase:<><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M9 7V3h6v4M3 12c6 4 12 4 18 0"/></>,cloud:<><path d="M17 18H7a4 4 0 1 1 .8-7.9 6 6 0 0 1 11.7 1.7A3.5 3.5 0 0 1 17 18Z"/><path d="M5 5h4M7 3v4"/></>,wallet:<><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M21 10h-6a2 2 0 0 0 0 4h6"/></>,github:<><path d="M9 19c-4 1-4-2-6-2m10 5v-4c0-1 .4-2 1-2.5 4-.5 6-2 6-6a5 5 0 0 0-1-3.5 5 5 0 0 0 0-4s-1 0-4 2a14 14 0 0 0-6 0C6 2 5 2 5 2a5 5 0 0 0 0 4 5 5 0 0 0-1 3.5c0 4 2 5.5 6 6-.6.5-1 1.5-1 2.5v4"/></>,download:<><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></>,plus:<path d="M12 5v14M5 12h14"/>,search:<><circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/></>,check:<path d="m5 12 4 4L19 6"/>,edit:<><path d="m4 20 4-1L20 7l-4-4L4 15Z"/><path d="m14 5 4 4"/></>,calendar:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-14 3h3m4 0h3m-10 4h3"/></>,trash:<><path d="M4 7h16M9 7V3h6v4M6 7l1 14h10l1-14M10 11v6m4-6v6"/></>};
 return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
export function CodeLink({path}:{path:string}){const repo=import.meta.env.VITE_REPOSITORY_URL as string|undefined;return <a className="button secondary" href={repo?repo.replace(/\/$/,'')+'/tree/main/'+path:import.meta.env.BASE_URL+'source.zip'} target="_blank" rel="noreferrer"><Icon name="github" size={16}/>Код</a>;}
const projectIcons:Record<string,IconName>={'01':'briefcase','02':'cloud','03':'wallet','04':'calendar'};
export function ProjectLayout({index,title,description,children,task,solution,improve}:{index:string;title:string;description:string;children:ReactNode;task:string;solution:string;improve:string}){
 const reduced=useReducedMotion();
 return <div className="page container project-page">
   <a className="back" href="#/projects"><Icon name="back" size={17}/> Все проекты</a>
   <div className="project-intro">
     <div><p className="eyebrow">ПРОЕКТ {index} / 04</p><h1>{title}</h1><p className="lead">{description}</p></div>
     <div className="project-emblem" aria-hidden="true"><Icon name={projectIcons[index]??'arrow'} size={44}/><span className="mono">{index} / 04</span></div>
   </div>
   <div className="project-app">{children}</div>
   <m.section className="case-grid" data-reveal {...revealProps(reduced)}>
     <article><h2>Задача</h2><p>{task}</p></article><article><h2>Решение</h2><p>{solution}</p></article><article><h2>Что улучшить</h2><p>{improve}</p></article>
   </m.section>
 </div>;
}
export function CvLink(){const [ready,setReady]=useState(false);const [checked,setChecked]=useState(false);useEffect(()=>{const ctrl=new AbortController();fetch(import.meta.env.BASE_URL+'cv.pdf',{method:'HEAD',signal:ctrl.signal}).then(r=>{setReady(r.ok&&r.headers.get('content-type')?.includes('pdf')===true);setChecked(true);}).catch(()=>{if(!ctrl.signal.aborted)setChecked(true);});return()=>ctrl.abort();},[]);return ready?<a className="button secondary" href={import.meta.env.BASE_URL+'cv.pdf'} download="Andro-CV.pdf"><Icon name="download"/>Скачать резюме</a>:<a className="button secondary" href="mailto:androandie@gmail.com?subject=Резюме"><Icon name="mail"/>{checked?'Запросить резюме':'Резюме по запросу'}</a>;}
