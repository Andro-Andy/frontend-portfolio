const projects=['jobs','weather','expenses','manicure'] as const;
const sections=['projects','about','contact','main-content'] as const;
export type ProjectRoute=typeof projects[number];
export function isProjectRoute(value:string):value is ProjectRoute{return projects.some(name=>name===value);}
export function portfolioRoute(hash:string){const value=hash.replace(/^#\/?/,'').split('/')[0]||'';return isProjectRoute(value)||sections.some(name=>name===value)?value:'';}
