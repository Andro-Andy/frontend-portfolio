import {describe,it,expect} from 'vitest';
import {isProjectRoute,portfolioRoute} from './routes';
describe('portfolio routing',()=>{
  it('recognises project routes and section anchors',()=>{expect(portfolioRoute('#/jobs')).toBe('jobs');expect(portfolioRoute('#/contact')).toBe('contact');expect(isProjectRoute('jobs')).toBe(true);expect(isProjectRoute('contact')).toBe(false);});
  it('ignores unknown routes including inherited object properties',()=>{for(const key of ['constructor','__proto__','toString','missing']){expect(portfolioRoute('#/'+key)).toBe('');expect(isProjectRoute(key)).toBe(false);}});
});
