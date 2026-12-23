import {createClient,type SupabaseClient} from '@supabase/supabase-js';
import type {Booking,BookingData,Service,Slot} from './model';

type Table<Row extends Record<string,unknown>>={Row:Row;Insert:never;Update:never;Relationships:[]};
export type Database={
  public:{
    Tables:{
      manicure_services:Table<Service>;
      manicure_slots:Table<Slot>;
      manicure_bookings:Table<Booking>;
    };
    Views:Record<string,never>;
    Functions:{
      manicure_available_slots:{Args:Record<string,never>;Returns:Slot[]};
      manicure_book:{Args:{p_service_id:string;p_slot_id:string};Returns:string};
      manicure_cancel:{Args:{p_booking_id:string};Returns:boolean};
      manicure_is_admin:{Args:Record<string,never>;Returns:boolean};
      manicure_admin_add_slot:{Args:{p_starts_at:string;p_ends_at:string};Returns:string};
      manicure_admin_set_slot_open:{Args:{p_slot_id:string;p_is_open:boolean};Returns:boolean};
    };
    Enums:Record<string,never>;
    CompositeTypes:Record<string,never>;
  };
};
export type ManicureClient=SupabaseClient<Database>;
type LiveConfig={url:string;key:string};
export function getLiveConfig():LiveConfig|null {
  const url=import.meta.env.VITE_SUPABASE_URL?.trim();
  const key=(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||import.meta.env.VITE_SUPABASE_ANON_KEY)?.trim();
  if(!url||!key)return null;
  try {
    const parsed=new URL(url);
    if(parsed.protocol!=='https:'&&!(parsed.protocol==='http:'&&['localhost','127.0.0.1'].includes(parsed.hostname)))return null;
    // Only browser-safe publishable or legacy anon role credentials may be used.
    if(!key.startsWith('sb_publishable_')){
      const payload=key.split('.')[1];
      if(!payload)return null;
      const decoded:unknown=JSON.parse(atob(payload.replace(/-/g,'+').replace(/_/g,'/')));
      if(typeof decoded!=='object'||decoded===null||!('role' in decoded)||decoded.role!=='anon')return null;
    }
    return {url,key};
  }catch{return null;}
}
let singleton:ManicureClient|undefined;
export function getLiveClient(config:LiveConfig):ManicureClient {
  return singleton??=createClient<Database>(config.url,config.key,{
    auth:{flowType:'pkce',detectSessionInUrl:true,persistSession:true,autoRefreshToken:false},
  });
}
export function emailRedirectUrl():string {
  const url=new URL(import.meta.env.BASE_URL,window.location.href);
  url.hash='';url.search='';
  return url.href;
}
export function userMessage(error:unknown):string {
  if(typeof error==='object'&&error!==null){
    const code='code' in error&&typeof error.code==='string'?error.code:'';
    const message='message' in error&&typeof error.message==='string'?error.message:'';
    if(code==='23505')return 'Это время уже занято. Обновили расписание, выберите другое.';
    if(code==='23P01')return 'Новое время пересекается с существующим интервалом.';
    if(code==='42501'||code==='PGRST301'||code==='PGRST302')return 'Недостаточно прав или сессия истекла. Проверьте вход.';
    if(code==='invalid_credentials'||/invalid login credentials/i.test(message))return 'Неверный email или пароль.';
    if(code==='email_not_confirmed'||/email not confirmed/i.test(message))return 'Сначала подтвердите email по ссылке из письма.';
    if(code==='over_email_send_rate_limit')return 'Слишком много писем подтверждения. Повторите позже.';
    if(code==='P0001'||code==='22023')return 'Операция недоступна: проверьте свободное время и статус записи.';
    if(code==='PGRST202'||code==='42P01')return 'Схема базы не настроена. Выполните SQL из инструкции.';
  }
  return 'Не удалось выполнить действие. Проверьте соединение и настройки проекта, затем повторите.';
}
export async function fetchBookingData(client:ManicureClient):Promise<BookingData&{isAdmin:boolean}> {
  const result=await Promise.all([
    client.from('manicure_services').select('id,name,price_kopecks,duration_minutes,is_active').order('price_kopecks'),
    client.from('manicure_slots').select('id,starts_at,ends_at,is_open').order('starts_at'),
    client.from('manicure_bookings').select('id,user_id,service_id,slot_id,customer_email,created_at,cancelled_at').order('created_at',{ascending:false}),
    client.rpc('manicure_available_slots'),
    client.rpc('manicure_is_admin'),
  ]);
  const [services,slots,bookings,available,admin]=result;
  for(const entry of result)if(entry.error)throw entry.error;
  return {services:services.data??[],slots:slots.data??[],bookings:bookings.data??[],available:available.data??[],isAdmin:admin.data===true};
}
