import {describe,it,expect} from 'vitest';
import {readCities,readForecast,cityUrl,forecastUrl,weatherLabel,demoCity,demoDays} from './api';
describe('weather',()=>{
 it('handles empty search',()=>expect(readCities({})).toEqual([]));
 it('ignores malformed cities',()=>expect(readCities({results:[{name:'bad'},{id:1,name:'Paris',latitude:48,longitude:2}]})).toHaveLength(1));
 it('encodes city names',()=>expect(new URL(cityUrl(' Нью-Йорк ')).searchParams.get('name')).toBe('Нью-Йорк'));
 it('constructs forecast query',()=>expect(new URL(forecastUrl(demoCity)).searchParams.get('forecast_days')).toBe('7'));
 it('parses daily values',()=>expect(readForecast({daily:{time:['2026-01-01'],temperature_2m_max:[18],temperature_2m_min:[8],weather_code:[0]}})).toEqual([{date:'2026-01-01',max:18,min:8,code:0}]));
 it('ignores malformed daily dates and weather codes',()=>expect(readForecast({daily:{time:['2026-02-31','2026-01-01','2026-01-02'],temperature_2m_max:[18,18,18],temperature_2m_min:[8,8,8],weather_code:[0,Infinity,0]}})).toEqual([{date:'2026-01-02',max:18,min:8,code:0}]));
 it('rejects invalid forecast',()=>expect(()=>readForecast({})).toThrow());
 it('handles weather codes and 7-day demo',()=>{expect(weatherLabel(61)).toBe('Дождь');expect(demoDays()).toHaveLength(7);});
});
