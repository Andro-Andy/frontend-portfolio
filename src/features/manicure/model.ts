export type Service = {id:string;name:string;price_kopecks:number;duration_minutes:number;is_active:boolean};
export type Slot = {id:string;starts_at:string;ends_at:string;is_open:boolean};
export type Booking = {id:string;user_id:string;service_id:string;slot_id:string;customer_email:string;created_at:string;cancelled_at:string|null};
export type BookingData = {services:Service[];slots:Slot[];bookings:Booking[];available:Slot[]};
export type DemoState = Omit<BookingData,'available'>;
export type DemoRole = 'client-a'|'client-b'|'admin';
export const DEMO_USERS:Record<DemoRole,{id:string;name:string;email:string;isAdmin:boolean}> = {
  'client-a':{id:'demo-client-a',name:'Клиент A',email:'client-a@example.invalid',isAdmin:false},
  'client-b':{id:'demo-client-b',name:'Клиент B',email:'client-b@example.invalid',isAdmin:false},
  admin:{id:'demo-admin',name:'Администратор',email:'admin@example.invalid',isAdmin:true},
};
const MINUTE=60_000;
const MOSCOW_OFFSET=3*60*MINUTE;
export const SLOT_MINUTES=90;
export const TIME_ZONE='Europe/Moscow';
export const DEMO_STORAGE_KEY='andro-manicure-fictional-demo-v1';

export function moscowDate(now:Date=new Date()):string {
  return new Date(now.getTime()+MOSCOW_OFFSET).toISOString().slice(0,10);
}
export function localMoscowInput(value:string):string {
  return new Date(new Date(value).getTime()+MOSCOW_OFFSET).toISOString().slice(0,16);
}
export function parseMoscowDateTime(value:string):string|null {
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return null;
  const parsed=Date.parse(value+'+03:00');
  if(!Number.isFinite(parsed))return null;
  if(new Date(parsed+MOSCOW_OFFSET).toISOString().slice(0,16)!==value)return null;
  return new Date(parsed).toISOString();
}
export function slotEnd(start:string):string {
  return new Date(Date.parse(start)+SLOT_MINUTES*MINUTE).toISOString();
}
export function dateLabel(iso:string):string {
  return new Intl.DateTimeFormat('ru-RU',{timeZone:TIME_ZONE,weekday:'short',day:'numeric',month:'long'}).format(new Date(iso));
}
export function timeLabel(iso:string):string {
  return new Intl.DateTimeFormat('ru-RU',{timeZone:TIME_ZONE,hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(iso));
}
export function intervalLabel(slot:Slot):string {
  return dateLabel(slot.starts_at)+' · '+timeLabel(slot.starts_at)+'–'+timeLabel(slot.ends_at);
}
export function isFutureSlot(slot:Slot,now:Date=new Date()):boolean {
  return Date.parse(slot.starts_at)>now.getTime();
}
export function fitsService(slot:Slot,service:Service):boolean {
  return service.is_active && (Date.parse(slot.ends_at)-Date.parse(slot.starts_at))/MINUTE>=service.duration_minutes;
}
export function isActiveBooking(booking:Booking):boolean{return booking.cancelled_at===null;}
export function demoAvailable(state:DemoState,now:Date=new Date()):Slot[] {
  const occupied=new Set(state.bookings.filter(isActiveBooking).map(booking=>booking.slot_id));
  return state.slots.filter(slot=>slot.is_open&&isFutureSlot(slot,now)&&!occupied.has(slot.id)).sort((a,b)=>a.starts_at.localeCompare(b.starts_at));
}
export function visibleDemoBookings(state:DemoState,role:DemoRole):Booking[] {
  const user=DEMO_USERS[role];
  return state.bookings.filter(b=>user.isAdmin||b.user_id===user.id).sort((a,b)=>b.created_at.localeCompare(a.created_at));
}
export type ChangeResult = {ok:true;state:DemoState}|{ok:false;message:string};
const fail=(message:string):ChangeResult=>({ok:false,message});
export function createDemoBooking(state:DemoState,role:DemoRole,serviceId:string,slotId:string,id:string,now:Date=new Date()):ChangeResult {
  const user=DEMO_USERS[role];
  if(user.isAdmin)return fail('Запись оформляется из кабинета клиента.');
  const service=state.services.find(s=>s.id===serviceId);
  if(!service?.is_active)return fail('Выберите доступную услугу.');
  const slot=state.slots.find(s=>s.id===slotId);
  if(!slot||!slot.is_open||!isFutureSlot(slot,now)||!fitsService(slot,service))return fail('Это время недоступно для выбранной услуги.');
  if(state.bookings.some(b=>isActiveBooking(b)&&b.slot_id===slotId))return fail('Это время уже занято. Выберите другое.');
  const booking:Booking={id,user_id:user.id,customer_email:user.email,service_id:serviceId,slot_id:slotId,created_at:now.toISOString(),cancelled_at:null};
  return {ok:true,state:{...state,bookings:[...state.bookings,booking]}};
}
export function cancelDemoBooking(state:DemoState,role:DemoRole,bookingId:string,now:Date=new Date()):ChangeResult {
  const user=DEMO_USERS[role];
  const booking=state.bookings.find(b=>b.id===bookingId);
  if(!booking||(!user.isAdmin&&booking.user_id!==user.id))return fail('У вас нет доступа к этой записи.');
  if(!isActiveBooking(booking))return fail('Запись уже отменена.');
  return {ok:true,state:{...state,bookings:state.bookings.map(b=>b.id===bookingId?{...b,cancelled_at:now.toISOString()}:b)}};
}
export function addDemoSlot(state:DemoState,role:DemoRole,start:string,id:string,now:Date=new Date()):ChangeResult {
  if(!DEMO_USERS[role].isAdmin)return fail('Только администратор может управлять расписанием.');
  const time=Date.parse(start);
  if(!Number.isFinite(time)||time<=now.getTime())return fail('Выберите время в будущем.');
  const end=slotEnd(start);
  if(state.slots.some(s=>Date.parse(s.starts_at)<Date.parse(end)&&Date.parse(s.ends_at)>time))return fail('Интервал пересекается с существующим временем.');
  return {ok:true,state:{...state,slots:[...state.slots,{id,starts_at:new Date(time).toISOString(),ends_at:end,is_open:true}].sort((a,b)=>a.starts_at.localeCompare(b.starts_at))}};
}
export function setDemoSlotOpen(state:DemoState,role:DemoRole,slotId:string,open:boolean,now:Date=new Date()):ChangeResult {
  if(!DEMO_USERS[role].isAdmin)return fail('Только администратор может управлять расписанием.');
  const slot=state.slots.find(s=>s.id===slotId);
  if(!slot)return fail('Время не найдено.');
  if(open&&!isFutureSlot(slot,now))return fail('Нельзя открыть время в прошлом.');
  if(!open&&state.bookings.some(b=>isActiveBooking(b)&&b.slot_id===slotId))return fail('Время занято записью. Сначала отмените её.');
  return {ok:true,state:{...state,slots:state.slots.map(s=>s.id===slotId?{...s,is_open:open}:s)}};
}
export function createDemoState(now:Date=new Date()):DemoState {
  const services:Service[]=[
    {id:'demo-service-1',name:'Классический маникюр',price_kopecks:120000,duration_minutes:60,is_active:true},
    {id:'demo-service-2',name:'Маникюр с покрытием',price_kopecks:200000,duration_minutes:90,is_active:true},
    {id:'demo-service-3',name:'Снятие и маникюр',price_kopecks:160000,duration_minutes:75,is_active:true},
  ];
  const slots:Slot[]=[];
  const base=Date.parse(moscowDate(now)+'T00:00:00Z');
  for(let day=1;day<=7;day++){
    const date=new Date(base+day*86_400_000).toISOString().slice(0,10);
    for(const time of ['10:00','11:30','13:00','14:30','16:00','17:30']){
      const start=parseMoscowDateTime(date+'T'+time)!;
      slots.push({id:'demo-slot-'+date+'-'+time,starts_at:start,ends_at:slotEnd(start),is_open:true});
    }
  }
  const bookings:Booking[]=[
    {id:'demo-booking-a',user_id:DEMO_USERS['client-a'].id,customer_email:DEMO_USERS['client-a'].email,slot_id:slots[1]!.id,service_id:services[0]!.id,created_at:now.toISOString(),cancelled_at:null},
    {id:'demo-booking-b',user_id:DEMO_USERS['client-b'].id,customer_email:DEMO_USERS['client-b'].email,slot_id:slots[3]!.id,service_id:services[1]!.id,created_at:now.toISOString(),cancelled_at:null},
  ];
  return {services,slots,bookings};
}

const record=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null;
const text=(v:unknown):v is string=>typeof v==='string'&&v.length>0;
const date=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v));
export function isDemoState(v:unknown):v is DemoState {
  if(!record(v)||!Array.isArray(v.services)||!Array.isArray(v.slots)||!Array.isArray(v.bookings))return false;
  const services:unknown[]=v.services,slots:unknown[]=v.slots,bookings:unknown[]=v.bookings;
  return services.every(s=>record(s)&&text(s.id)&&text(s.name)&&typeof s.price_kopecks==='number'&&Number.isSafeInteger(s.price_kopecks)&&s.price_kopecks>=0&&typeof s.duration_minutes==='number'&&Number.isInteger(s.duration_minutes)&&s.duration_minutes>0&&s.duration_minutes<=SLOT_MINUTES&&typeof s.is_active==='boolean')
    &&slots.every(s=>record(s)&&text(s.id)&&date(s.starts_at)&&date(s.ends_at)&&Date.parse(s.ends_at)-Date.parse(s.starts_at)===SLOT_MINUTES*MINUTE&&typeof s.is_open==='boolean')
    &&bookings.every(b=>record(b)&&text(b.id)&&(b.user_id===DEMO_USERS['client-a'].id||b.user_id===DEMO_USERS['client-b'].id)&&b.customer_email===(b.user_id===DEMO_USERS['client-a'].id?DEMO_USERS['client-a'].email:DEMO_USERS['client-b'].email)&&text(b.service_id)&&services.some(s=>record(s)&&s.id===b.service_id)&&text(b.slot_id)&&slots.some(s=>record(s)&&s.id===b.slot_id)&&date(b.created_at)&&(b.cancelled_at===null||date(b.cancelled_at)));
}
