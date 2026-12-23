import {describe, expect, it} from 'vitest';
import {entranceProps, pageProps, revealProps, shouldCycleProject} from './animation';

describe('accessible animation settings', () => {
  it('disables page and hero entrance animations with reduced motion', () => {
    for (const props of [entranceProps(true, .21), pageProps(true)]) {
      expect(props.initial).toBe(false);
      expect(props.transition?.duration).toBe(0);
      expect(props.animate).toEqual({opacity:1,y:0});
    }
    expect(entranceProps(true, .21).transition?.delay).toBe(0);
  });
  it('makes scroll reveals instant and visible with reduced motion', () => {
    const props = revealProps(true);
    expect(props.initial).toBe(false);
    expect(props.animate).toEqual({opacity:1,y:0});
    expect(props.transition?.duration).toBe(0);
  });
  it('reveals only once and keeps normal transition durations short', () => {
    expect(revealProps(false).viewport?.once).toBe(true);
    for (const props of [entranceProps(false), revealProps(false), pageProps(false)]) {
      expect(props.transition?.duration).toBeGreaterThanOrEqual(.2);
      expect(props.transition?.duration).toBeLessThanOrEqual(.6);
    }
  });
});


describe('project carousel playback', () => {
  const ready = {visible:true,pageVisible:true,reduced:false,hovered:false,focused:false,paused:false};
  it('cycles only when in view and active', () => {
    expect(shouldCycleProject(ready)).toBe(true);
    expect(shouldCycleProject({...ready,visible:false})).toBe(false);
    expect(shouldCycleProject({...ready,pageVisible:false})).toBe(false);
  });
  it('pauses on hover, keyboard focus, manual pause and reduced motion', () => {
    for (const blocked of [{hovered:true},{focused:true},{paused:true},{reduced:true}]) {
      expect(shouldCycleProject({...ready,...blocked})).toBe(false);
    }
  });
});
