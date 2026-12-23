import {localDate} from '../../lib/format';
export const statuses=['Отправлен','На рассмотрении','Собеседование','Оффер','Отказ'] as const;
export type Status=typeof statuses[number];
export type Job={id:string;company:string;role:string;date:string;status:Status;notes:string};
export type JobDraft=Omit<Job,'id'>;
export const blankJob=():JobDraft=>({company:'',role:'',date:localDate(),status:'Отправлен',notes:''});
export const demoJobs:Job[]=[
 {id:'demo1',company:'Studio North (демо)',role:'Junior Frontend',date:localDate(),status:'Собеседование',notes:'Подготовить примеры проектов'},
 {id:'demo2',company:'Pixel Lab (демо)',role:'React Developer',date:localDate(),status:'Отправлен',notes:'Тестовый пример отклика'},
 {id:'demo3',company:'Cloud Desk (демо)',role:'Web Developer',date:localDate(),status:'На рассмотрении',notes:''}
];
export function isJobs(value:unknown):value is Job[]{return Array.isArray(value)&&value.every((x:unknown)=>typeof x==='object'&&x!==null&&'id'in x&&typeof x.id==='string'&&'company'in x&&typeof x.company==='string'&&'role'in x&&typeof x.role==='string'&&'date'in x&&typeof x.date==='string'&&'notes'in x&&typeof x.notes==='string'&&'status'in x&&statuses.some(s=>s===x.status));}
export function validateJob(draft:JobDraft):string|null {if(!draft.company.trim()||!draft.role.trim())return 'Введите компанию и должность.';if(!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)||Number.isNaN(Date.parse(draft.date)))return 'Укажите дату отклика.';if(draft.company.length>100||draft.role.length>100||draft.notes.length>500)return 'Сократите текст до допустимой длины.';return null;}
export function upsertJob(jobs:Job[],draft:JobDraft,id:string):Job[]{const next={...draft,company:draft.company.trim(),role:draft.role.trim(),notes:draft.notes.trim(),id};return jobs.some(j=>j.id===id)?jobs.map(j=>j.id===id?next:j):[next,...jobs];}
export function filterJobs(jobs:Job[],query:string,status:Status|'Все'){const q=query.trim().toLocaleLowerCase('ru');return jobs.filter(j=>(status==='Все'||j.status===status)&&[j.company,j.role,j.notes].some(v=>v.toLocaleLowerCase('ru').includes(q)));}
export function deleteJob(jobs:Job[],id:string){return jobs.filter(j=>j.id!==id);}
export function csvCell(value:string){const safe=/^[\s]*[=+@\-]|^[\t\r\n]/.test(value)?"'"+value:value;return '"'+safe.replaceAll('"','""')+'"';}
export function jobsCsv(jobs:Job[]){return '\uFEFF'+[['Компания','Должность','Дата','Статус','Заметки'],...jobs.map(j=>[j.company,j.role,j.date,j.status,j.notes])].map(r=>r.map(csvCell).join(';')).join('\r\n');}
