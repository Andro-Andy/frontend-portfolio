import {describe,it,expect} from 'vitest';
import {blankJob,demoJobs,validateJob,upsertJob,deleteJob,filterJobs,csvCell,jobsCsv,isJobs} from './model';
describe('jobs',()=>{
 it('validates required fields',()=>expect(validateJob(blankJob())).toBeTruthy());
 it('rejects impossible calendar dates in a draft and persisted record',()=>{const draft={...blankJob(),company:'Test',role:'Dev',date:'2025-02-31'};expect(validateJob(draft)).toBeTruthy();expect(isJobs([{...draft,id:'x'}])).toBe(false);expect(validateJob({...draft,date:'2024-02-29'})).toBeNull();});
 it('adds and edits immutable records',()=>{const a=upsertJob([],{...blankJob(),company:'  Test ',role:'Dev'},'x');expect(a[0]?.company).toBe('Test');expect(upsertJob(a,{...blankJob(),company:'Test',role:'Dev',status:'Оффер'},'x')).toHaveLength(1);expect(a[0]?.status).toBe('Отправлен');});
 it('deletes only matching id',()=>expect(deleteJob(demoJobs,'demo2')).toHaveLength(2));
 it('filters by case-insensitive query and status',()=>expect(filterJobs(demoJobs,'NORTH','Собеседование')).toHaveLength(1));
 it('escapes quotes and formula injection',()=>{expect(csvCell('=SUM(1,2)')).toBe('"\'=SUM(1,2)"');expect(csvCell('a"b')).toBe('"a""b"');expect(jobsCsv(demoJobs)).toContain('Компания');});
 it('validates stored list',()=>{expect(isJobs(demoJobs)).toBe(true);expect(isJobs([{id:1}])).toBe(false);});
});
