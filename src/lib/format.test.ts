import {describe,it,expect} from 'vitest';
import {localDate} from './format';
describe('localDate',()=>{it('preserves local calendar date',()=>expect(localDate(new Date(2026,0,9))).toBe('2026-01-09'));});
