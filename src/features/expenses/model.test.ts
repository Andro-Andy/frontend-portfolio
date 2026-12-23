import {describe,it,expect} from 'vitest';
import {parseAmount,validateExpense,blankExpense,makeExpense,isExpenses,monthly,summary,demoExpenses,isDate} from './model';
describe('expenses',()=>{
 it('parses cents exactly',()=>{expect(parseAmount('12,34')).toBe(1234);expect(parseAmount('12.3')).toBe(1230);});
 it('rejects invalid numbers',()=>{for(const n of ['0','-1','1e2','1.234',''])expect(parseAmount(n)).toBeNull();});
 it('validates calendar date',()=>{expect(isDate('2026-02-31')).toBe(false);expect(isDate('2024-02-29')).toBe(true);expect(validateExpense({...blankExpense(),amount:'5',date:'bad'})).toBeTruthy();});
 it('creates a record in integer kopecks',()=>{const record=makeExpense({...blankExpense(),amount:'15.09'},'x');expect(record?.amountKopecks).toBe(1509);expect(isExpenses([record])).toBe(true);});
 it('filters only selected month',()=>{const a=makeExpense({...blankExpense(),amount:'1',date:'2025-01-30'},'x')!;expect(monthly([a],'2025-02')).toHaveLength(0);expect(monthly([a],'2025-01')).toHaveLength(1);});
 it('totals by category, safe empty summary',()=>{const list=demoExpenses();const s=summary(list);expect(s.total).toBe(list.reduce((v,e)=>v+e.amountKopecks,0));expect(summary([]).breakdown.every(x=>x.portion===0)).toBe(true);expect(s.breakdown.reduce((v,x)=>v+x.amount,0)).toBe(s.total);});
});
