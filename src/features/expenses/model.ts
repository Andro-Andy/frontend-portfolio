import {localDate} from '../../lib/format';
export const categories=['Продукты','Транспорт','Дом','Здоровье','Развлечения','Другое'] as const;
export type Category=typeof categories[number];
export type Expense={id:string;amountKopecks:number;category:Category;date:string;description:string};
export type Draft={amount:string;category:Category;date:string;description:string};
export const blankExpense=():Draft=>({amount:'',category:'Продукты',date:localDate(),description:''});
export function demoExpenses():Expense[]{const month=localDate().slice(0,7);return [
 {id:'demo-a',amountKopecks:245900,category:'Продукты',date:month+'-02',description:'Покупки (демо)'},
 {id:'demo-b',amountKopecks:65000,category:'Транспорт',date:month+'-05',description:'Поездки (демо)'},
 {id:'demo-c',amountKopecks:120000,category:'Дом',date:month+'-08',description:'Бытовые покупки (демо)'},
 {id:'demo-d',amountKopecks:89000,category:'Развлечения',date:month+'-09',description:'Кино (демо)'},
 {id:'demo-e',amountKopecks:125000,category:'Продукты',date:month+'-10',description:'Магазин (демо)'}
 ];}
export function parseAmount(text:string):number|null {const value=text.trim().replace(',','.');if(!/^\d{1,7}(\.\d{1,2})?$/.test(value))return null;const [whole,fraction='']=value.split('.');const cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));return cents>0&&Number.isSafeInteger(cents)?cents:null;}
export function isDate(date:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;const d=new Date(date+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===date;}
export function validateExpense(draft:Draft):string|null{if(parseAmount(draft.amount)===null)return 'Введите положительную сумму, до двух знаков после запятой.';if(!isDate(draft.date))return 'Укажите корректную дату.';if(!categories.includes(draft.category))return 'Выберите категорию.';if(draft.description.length>100)return 'Описание слишком длинное.';return null;}
export function makeExpense(draft:Draft,id:string):Expense|null {const amount=parseAmount(draft.amount);if(amount===null||validateExpense(draft))return null;return {id,amountKopecks:amount,category:draft.category,date:draft.date,description:draft.description.trim()};}
export function isExpenses(value:unknown):value is Expense[]{return Array.isArray(value)&&value.every((x:unknown)=>typeof x==='object'&&x!==null&&'id'in x&&typeof x.id==='string'&&'amountKopecks'in x&&typeof x.amountKopecks==='number'&&Number.isSafeInteger(x.amountKopecks)&&x.amountKopecks>0&&'category'in x&&categories.some(c=>c===x.category)&&'date'in x&&typeof x.date==='string'&&isDate(x.date)&&'description'in x&&typeof x.description==='string');}
export function monthly(expenses:Expense[],month:string){return expenses.filter(e=>e.date.startsWith(month+'-')).sort((a,b)=>b.date.localeCompare(a.date));}
export function summary(expenses:Expense[]){const total=expenses.reduce((sum,e)=>sum+e.amountKopecks,0);const breakdown=categories.map(category=>{const amount=expenses.filter(e=>e.category===category).reduce((sum,e)=>sum+e.amountKopecks,0);return {category,amount,portion:total?amount/total*100:0};}).sort((a,b)=>b.amount-a.amount);return {total,breakdown};}
