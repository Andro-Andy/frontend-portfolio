import {useEffect,useRef,useState,type FormEvent} from 'react';
import {type Session} from '@supabase/supabase-js';
import {Icon,ProjectLayout} from '../components/ui';
import {readStorage,writeStorage} from '../lib/storage';
import {rubles} from '../lib/format';
import {
  type BookingData,type DemoRole,type DemoState,type ChangeResult,type Slot,
  DEMO_USERS,DEMO_STORAGE_KEY,SLOT_MINUTES,addDemoSlot,cancelDemoBooking,
  createDemoBooking,createDemoState,demoAvailable,fitsService,intervalLabel,
  isActiveBooking,isDemoState,isFutureSlot,localMoscowInput,moscowDate,parseMoscowDateTime,
  setDemoSlotOpen,slotEnd,timeLabel,visibleDemoBookings,
} from '../features/manicure/model';
import {type ManicureClient,emailRedirectUrl,fetchBookingData,getLiveClient,getLiveConfig,userMessage} from '../features/manicure/supabase';

type Actions={
  book:(serviceId:string,slotId:string)=>Promise<void>;
  cancel:(id:string)=>Promise<void>;
  addSlot:(start:string)=>Promise<void>;
  setOpen:(slotId:string,open:boolean)=>Promise<void>;
  refresh:()=>Promise<void>;
};
type DashboardProps={data:BookingData;isAdmin:boolean;userId:string;userLabel:string;actions:Actions;demo:boolean};
function BookingDashboard({data,isAdmin,userId,userLabel,actions,demo}:DashboardProps) {
  const [serviceId,setServiceId]=useState('');
  const [slotId,setSlotId]=useState('');
  const [remove,setRemove]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const running=useRef(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [startValue,setStartValue]=useState('');
  const [slotDate,setSlotDate]=useState(()=>data.slots.find(s=>isFutureSlot(s))?localMoscowInput(data.slots.find(s=>isFutureSlot(s))!.starts_at).slice(0,10):moscowDate());
  const selectedService=data.services.find(service=>service.id===serviceId&&service.is_active);
  const available=data.available.filter(slot=>selectedService&&isFutureSlot(slot)&&fitsService(slot,selectedService));
  const selectedSlot=available.find(slot=>slot.id===slotId);
  const visibleBookings=data.bookings.filter(b=>isAdmin||b.user_id===userId);
  const daySlots=data.slots.filter(s=>localMoscowInput(s.starts_at).slice(0,10)===slotDate);
  const activeBySlot=new Set(visibleBookings.filter(isActiveBooking).map(b=>b.slot_id));
  const slotMap=new Map(data.slots.map(slot=>[slot.id,slot]));
  const serviceMap=new Map(data.services.map(service=>[service.id,service]));
  const dayKeys=[...new Set(available.map(s=>localMoscowInput(s.starts_at).slice(0,10)))];
  async function run(action:()=>Promise<void>,success:string,refreshAfter=true){
    if(running.current)return;
    running.current=true;setBusy(true);setError('');setNotice('');
    try {
      await action();
      setNotice(success);
    }catch(err){
      setError(demo&&err instanceof Error?err.message:userMessage(err));
      // A conflict can mean another visitor just booked the same time.
    }finally{
      if(refreshAfter){try{await actions.refresh();}catch(err){setError(old=>old||userMessage(err));}}
      setBusy(false);running.current=false;
    }
  }
  function submitBook(e:FormEvent){
    e.preventDefault();
    if(!selectedService||!selectedSlot){setError('Выберите услугу и свободное время.');return;}
    void run(async()=>{await actions.book(selectedService.id,selectedSlot.id);setSlotId('');},'Запись успешно создана.');
  }
  function submitSlot(e:FormEvent){
    e.preventDefault();
    const start=parseMoscowDateTime(startValue);
    if(!start||Date.parse(start)<=Date.now()){setError('Введите дату и время в будущем (МСК).');return;}
    void run(async()=>{await actions.addSlot(start);setSlotDate(startValue.slice(0,10));setStartValue('');},'Время добавлено.');
  }
  const parsedStart=parseMoscowDateTime(startValue);
  return <>
    <section className="panel manicure-account">
      <div><p className="eyebrow mb-2">{isAdmin?'АДМИНИСТРИРОВАНИЕ':'КАБИНЕТ КЛИЕНТА'}</p><strong className="break-words">{userLabel}</strong><p className="small muted">{demo?'Данные вымышлены, доступны только в этом браузере.':'Время на странице — московское (UTC+3).'}</p></div>
      <button className="button secondary" disabled={busy} onClick={()=>void run(actions.refresh,'Данные обновлены.',false)}>Обновить</button>
    </section>
    <div aria-live="polite" className="manicure-feedback">{notice&&<p className="manicure-success"><Icon name="check" size={18}/>{notice}</p>}{error&&<p className="alert" role="alert">{error}</p>}{busy&&<p className="small muted">Выполняется запрос…</p>}</div>
    {!isAdmin&&<section className="panel manicure-booking">
      <h2 className="text-xl mb-2">Новая запись</h2>
      <p className="small muted mb-4">Выберите услугу, затем свободное время. Окончательное бронирование проверяется при подтверждении.</p>
      <form className="grid gap-4" onSubmit={submitBook} noValidate>
        <label>Услуга<select value={serviceId} onChange={e=>{setServiceId(e.target.value);setSlotId('');}} required>
          <option value="">Выберите услугу</option>{data.services.filter(s=>s.is_active).map(s=><option key={s.id} value={s.id}>{s.name} · {rubles(s.price_kopecks/100)} · {s.duration_minutes} мин</option>)}
        </select></label>
        {selectedService&&<div className="manicure-selected"><strong>{selectedService.name}</strong><span>{rubles(selectedService.price_kopecks/100)} · {selectedService.duration_minutes} мин</span></div>}
        <label>Свободное время (МСК)<select value={selectedSlot?slotId:''} onChange={e=>setSlotId(e.target.value)} disabled={!selectedService||!available.length} required>
          <option value="">Выберите время</option>
          {dayKeys.map(day=><optgroup label={day.split('-').reverse().join('.')} key={day}>{available.filter(s=>localMoscowInput(s.starts_at).slice(0,10)===day).map(slot=><option key={slot.id} value={slot.id}>{intervalLabel(slot)}</option>)}</optgroup>)}
        </select></label>
        {selectedService&&!available.length&&<p className="empty">Свободного времени пока нет. Обновите расписание позже.</p>}
        <button className="button primary justify-self-start" type="submit" disabled={busy||!selectedSlot||!selectedService}>Подтвердить запись <Icon name="check" size={17}/></button>
      </form>
    </section>}
    <section className="panel manicure-records">
      <div className="manicure-heading"><div><h2 className="text-xl">{isAdmin?'Записи клиентов':'Мои записи'}</h2><p className="small muted mt-1">{isAdmin?'Активные и отменённые записи':'Здесь отображаются только ваши записи'}.</p></div><span className="pill">Активных: {visibleBookings.filter(isActiveBooking).length}</span></div>
      {!visibleBookings.length?<p className="empty">Записей пока нет.</p>:<ul className="mt-3 manicure-list">{visibleBookings.map(booking=>{
        const slot=slotMap.get(booking.slot_id),service=serviceMap.get(booking.service_id);
        const active=isActiveBooking(booking);
        return <li className="list-row manicure-booking-row" key={booking.id}><div className="min-w-0">
          <strong>{service?.name??'Услуга'}</strong>
          <p className="small muted mt-1">{slot?intervalLabel(slot):'Время недоступно'}</p>
          {isAdmin&&<p className="small break-words">{booking.customer_email}</p>}
          <span className={active?'pill mt-1':'pill manicure-cancelled mt-1'}>{active?'Активна':'Отменена'}</span>
        </div>{active&&(remove===booking.id?<div className="actions"><span className="small">Отменить запись?</span><button className="button secondary" disabled={busy} onClick={()=>void run(async()=>{await actions.cancel(booking.id);setRemove(null);},'Запись отменена.')}>Да, отменить</button><button className="button secondary" disabled={busy} onClick={()=>setRemove(null)}>Назад</button></div>:<button className="button secondary" disabled={busy} aria-label={'Отменить запись '+(slot?intervalLabel(slot):'')} onClick={()=>setRemove(booking.id)}>Отменить</button>)}</li>;
      })}</ul>}
    </section>
    {isAdmin&&<section className="panel manicure-schedule">
      <h2 className="text-xl mb-2">Расписание мастера</h2>
      <p className="small muted mb-4">Окна по {SLOT_MINUTES} минут; можно открывать и закрывать время. Занятое время нельзя закрыть до отмены записи.</p>
      <form onSubmit={submitSlot} className="grid gap-3 manicure-add-slot">
        <label>Начало нового интервала (МСК)<input type="datetime-local" value={startValue} onChange={e=>setStartValue(e.target.value)} required/></label>
        {parsedStart&&<p className="small muted">Окончание: {timeLabel(slotEnd(parsedStart))} МСК</p>}
        <button type="submit" className="button primary justify-self-start" disabled={busy||!parsedStart}><Icon name="plus" size={17}/> Добавить время</button>
      </form>
      <div className="mt-6"><label>Дата расписания<input type="date" value={slotDate} onChange={e=>setSlotDate(e.target.value)}/></label>
        {!daySlots.length?<p className="empty">На эту дату времени ещё нет.</p>:<ul className="manicure-list mt-3">{daySlots.map(slot=><li className="list-row manicure-booking-row" key={slot.id}><div><strong>{timeLabel(slot.starts_at)}–{timeLabel(slot.ends_at)}</strong><p className="small muted">{activeBySlot.has(slot.id)?'Занято':slot.is_open?'Открыто':'Закрыто'}</p></div><button className="button secondary" disabled={busy||activeBySlot.has(slot.id)||(!slot.is_open&&!isFutureSlot(slot))} onClick={()=>void run(()=>actions.setOpen(slot.id,!slot.is_open),slot.is_open?'Время закрыто.':'Время открыто.')}>{slot.is_open?'Закрыть':'Открыть'}</button></li>)}</ul>}
      </div>
    </section>}
  </>;
}

function DemoMode(){
  const [role,setRole]=useState<DemoRole>('client-a');
  const [state,setState]=useState<DemoState>(()=>readStorage(DEMO_STORAGE_KEY,createDemoState(),isDemoState));
  const current=useRef(state);
  const [storageOk,setStorageOk]=useState(true);
  useEffect(()=>{
    const sync=(e:StorageEvent)=>{if(e.key===DEMO_STORAGE_KEY){const next=readStorage(DEMO_STORAGE_KEY,createDemoState(),isDemoState);current.current=next;setState(next);}};
    window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync);
  },[]);
  const commit=(next:DemoState)=>{current.current=next;setState(next);setStorageOk(writeStorage(DEMO_STORAGE_KEY,next));};
  function mutate(change:(value:DemoState)=>ChangeResult){
    // Use current stored demo state to avoid overwriting ordinary updates from another tab.
    const latest=readStorage(DEMO_STORAGE_KEY,current.current,isDemoState);
    const result=change(latest);
    if(!result.ok)throw new Error(result.message);
    commit(result.state);
  }
  const user=DEMO_USERS[role];
  const actions:Actions={
    book:async(serviceId,slotId)=>mutate(s=>createDemoBooking(s,role,serviceId,slotId,crypto.randomUUID())),
    cancel:async(id)=>mutate(s=>cancelDemoBooking(s,role,id)),
    addSlot:async(start)=>mutate(s=>addDemoSlot(s,role,start,crypto.randomUUID())),
    setOpen:async(id,open)=>mutate(s=>setDemoSlotOpen(s,role,id,open)),
    refresh:async()=>{if(storageOk){const next=readStorage(DEMO_STORAGE_KEY,current.current,isDemoState);current.current=next;setState(next);}},
  };
  return <>
    <section className="panel manicure-demo-banner">
      <div><span className="pill">Безопасное демо</span><h2 className="text-xl mt-3">Попробуйте обе роли</h2><p className="small muted mt-2">Выберите вымышленного клиента или администратора. Эти записи хранятся отдельно, только в вашем браузере; запросы в Supabase не отправляются. Роль в демо не даёт прав в реальном кабинете.</p></div>
      <div className="actions" aria-label="Роль демо">{(Object.keys(DEMO_USERS) as DemoRole[]).map(r=><button type="button" className={'button '+(r===role?'primary':'secondary')} aria-pressed={r===role} key={r} onClick={()=>setRole(r)}>{DEMO_USERS[r].name}</button>)}</div>
      <button type="button" className="button secondary justify-self-start" onClick={()=>{commit(createDemoState());setRole('client-a');}}>Сбросить демоданные</button>
      {!storageOk&&<p className="alert small" role="alert">Хранилище недоступно: данные сохраняются только до перезагрузки.</p>}
    </section>
    <BookingDashboard key={role} demo isAdmin={user.isAdmin} userId={user.id} userLabel={user.name} data={{...state,bookings:visibleDemoBookings(state,role),available:demoAvailable(state)}} actions={actions}/>
  </>;
}

function AuthForm({client}:{client:ManicureClient}){
  const [signup,setSignup]=useState(false);
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError('');setNotice('');
    const address=email.trim();
    if(!address||!password){setError('Введите email и пароль.');return;}
    if(signup&&password.length<8){setError('Пароль должен содержать не менее 8 символов.');return;}
    setBusy(true);
    try{
      if(signup){
        const {data,error}=await client.auth.signUp({email:address,password,options:{emailRedirectTo:emailRedirectUrl()}});
        if(error)throw error;
        if(!data.session)setNotice('Проверьте почту и подтвердите email в этом же браузере, затем вернитесь к входу.');
      }else{
        const {error}=await client.auth.signInWithPassword({email:address,password});
        if(error)throw error;
      }
    }catch(err){setError(userMessage(err));}finally{setPassword('');setBusy(false);}
  }
  return <section className="panel manicure-auth">
    <h2 className="text-xl">{signup?'Регистрация':'Вход'}</h2>
    <p className="small muted mt-2 mb-4">{signup?'Создайте аккаунт и подтвердите электронную почту.':'Войдите, чтобы создать, просмотреть или отменить свою запись.'}</p>
    <form onSubmit={submit} className="grid gap-4 manicure-auth-form">
      <label>Email<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
      <label>Пароль<input type="password" autoComplete={signup?'new-password':'current-password'} required minLength={signup?8:undefined} value={password} onChange={e=>setPassword(e.target.value)}/></label>
      {notice&&<p role="status" className="manicure-success">{notice}</p>}
      {error&&<p role="alert" className="alert">{error}</p>}
      <div className="actions"><button type="submit" className="button primary" disabled={busy}>{busy?'Подождите…':signup?'Зарегистрироваться':'Войти'}</button><button type="button" className="button secondary" disabled={busy} onClick={()=>{setSignup(v=>!v);setPassword('');setError('');setNotice('');}}>{signup?'Уже есть аккаунт':'Создать аккаунт'}</button></div>
    </form>
  </section>;
}
function LiveDashboard({client,session}:{client:ManicureClient;session:Session}){
  const [data,setData]=useState<(BookingData&{isAdmin:boolean})|null>(null);
  const [initialError,setInitialError]=useState('');
  const [loading,setLoading]=useState(true);
  const requestId=useRef(0);
  async function refresh(){
    const seq=++requestId.current;
    try{
      const next=await fetchBookingData(client);
      if(seq===requestId.current){setData(next);setInitialError('');}
    }catch(err){if(seq===requestId.current){setInitialError(userMessage(err));setData(null);}throw err;}
    finally{if(seq===requestId.current)setLoading(false);}
  }
  useEffect(()=>{void refresh().catch(()=>{});return()=>{requestId.current++;};},[client,session.user.id]);
  const actions:Actions={
    book:async(serviceId,slotId)=>{const{error}=await client.rpc('manicure_book',{p_service_id:serviceId,p_slot_id:slotId});if(error)throw error;},
    cancel:async(id)=>{const{data,error}=await client.rpc('manicure_cancel',{p_booking_id:id});if(error)throw error;if(data!==true)throw {code:'P0001'};},
    addSlot:async(start)=>{const{error}=await client.rpc('manicure_admin_add_slot',{p_starts_at:start,p_ends_at:slotEnd(start)});if(error)throw error;},
    setOpen:async(id,open)=>{const{data,error}=await client.rpc('manicure_admin_set_slot_open',{p_slot_id:id,p_is_open:open});if(error)throw error;if(data!==true)throw {code:'P0001'};},
    refresh
  };
  if(loading&&!data)return <section className="panel"><p role="status" className="muted">Загрузка записей и расписания…</p></section>;
  if(!data)return <section className="panel"><p className="alert" role="alert">{initialError||'Данные недоступны.'}</p><button className="button secondary" onClick={()=>{setLoading(true);void refresh().catch(()=>{});}}>Повторить запрос</button></section>;
  return <BookingDashboard data={data} isAdmin={data.isAdmin} userId={session.user.id} userLabel={session.user.email??'Ваш аккаунт'} actions={actions} demo={false}/>;
}
function LiveMode(){
  const config=getLiveConfig();
  const client=config?getLiveClient(config):null;
  const [session,setSession]=useState<Session|null>(null);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    if(!client)return;
    let active=true;let received=false;
    const visibility=()=>{if(document.hidden)void client.auth.stopAutoRefresh();else void client.auth.startAutoRefresh();};
    visibility();document.addEventListener('visibilitychange',visibility);
    const {data:{subscription}}=client.auth.onAuthStateChange((_event,next)=>{if(active){received=true;setSession(next);setReady(true);}});
    void client.auth.getSession().then(({data,error})=>{if(active&&!received){if(error)setError(userMessage(error));setSession(data.session);setReady(true);}}).catch(err=>{if(active&&!received){setError(userMessage(err));setReady(true);}});
    return()=>{active=false;subscription.unsubscribe();document.removeEventListener('visibilitychange',visibility);void client.auth.stopAutoRefresh();};
  },[client]);
  if(!client)return <section className="panel"><h2 className="text-xl">Подключение Supabase</h2><p className="muted mt-2">Реальный кабинет пока не подключён. Для него настройте базу, Auth и публичные переменные окружения по инструкции в README. Демо доступно без подключения.</p></section>;
  async function signOut(){
    if(!client)return;setBusy(true);setError('');
    try{const{error}=await client.auth.signOut({scope:'local'});if(error)throw error;setSession(null);}catch(err){setError(userMessage(err));}finally{setBusy(false);}
  }
  return <>
    <section className="panel">
      <div className="manicure-heading"><div><span className="pill">Реальный кабинет · Supabase</span><p className="small muted mt-2">Только авторизованный доступ. Права и доступ к данным проверяет база, а не переключатель интерфейса.</p></div>{session&&<button className="button secondary" disabled={busy} onClick={()=>void signOut()}>{busy?'Подождите…':'Выйти'}</button>}</div>
      {error&&<p role="alert" className="alert">{error}</p>}
    </section>
    {!ready?<section className="panel"><p role="status" className="muted">Проверяем сессию…</p></section>:session?<LiveDashboard key={session.user.id} client={client} session={session}/>:<AuthForm client={client}/>}
  </>;
}
export default function Manicure(){
  const [mode,setMode]=useState<'demo'|'live'>(()=>new URLSearchParams(location.search).has('code')?'live':'demo');
  const configured=!!getLiveConfig();
  return <ProjectLayout index="04" title="Запись к мастеру маникюра" description="Услуги, расписание, личные записи и отдельный кабинет администратора. Попробуйте безопасное демо или подключите реальное бронирование." task="Не допустить двойной записи на одно время и дать клиенту возможность самостоятельно управлять приёмом." solution="React + TypeScript, Supabase Auth, политики RLS, проверка ролей на сервере и атомарная функция бронирования с ограничением базы." improve="Добавить нескольких мастеров, напоминания, управление услугами и историю изменений.">
    <section className="panel"><h2 className="text-xl">Новая версия: Slot</h2><p className="small muted mt-2">Самостоятельное приложение с переносом записей, календарём и управлением услугами. Эта страница сохраняет доступ к прежней версии и её данным.</p><div className="actions mt-4"><a className="button primary" href="https://andro-andy.github.io/slot-booking/">Открыть Slot</a><a className="button secondary" href="https://github.com/Andro-Andy/slot-booking" target="_blank" rel="noreferrer">Код Slot</a></div></section><div className="panel manicure-modes"><div><p className="eyebrow mb-2">РЕЖИМ ПРОЕКТА</p><p className="small muted">{configured?'Демо и реальный кабинет полностью разделены.':'Демо работает без аккаунта. Реальный кабинет требует настройки Supabase.'}</p></div><div className="actions" aria-label="Режим работы"><button className={'button '+(mode==='demo'?'primary':'secondary')} aria-pressed={mode==='demo'} onClick={()=>setMode('demo')}>Демо</button><button className={'button '+(mode==='live'?'primary':'secondary')} aria-pressed={mode==='live'} onClick={()=>setMode('live')}>Реальный кабинет</button></div></div>
    {mode==='demo'?<DemoMode/>:<LiveMode/>}
  </ProjectLayout>;
}
