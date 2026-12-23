export function readStorage<T>(key:string, initial:T, isValid:(value:unknown)=>value is T):T {
  try { const raw=localStorage.getItem(key); if(raw===null)return initial; const value:unknown=JSON.parse(raw);return isValid(value)?value:initial; } catch{return initial;}
}
export function writeStorage<T>(key:string,value:T):boolean {try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
