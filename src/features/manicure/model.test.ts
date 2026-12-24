import {describe,expect,it} from 'vitest';
import {
  addDemoSlot,cancelDemoBooking,createDemoBooking,createDemoState,demoAvailable,
  isDemoState,parseMoscowDateTime,setDemoSlotOpen,slotEnd,visibleDemoBookings,
  type ChangeResult,type DemoState,
} from './model';
const now=new Date('2026-12-23T12:00:00Z');
const fresh=()=>createDemoState(now);
function changed(result:ChangeResult):DemoState {
  expect(result.ok).toBe(true);
  if(!result.ok)throw new Error(result.message);
  return result.state;
}
describe('изолированное демо маникюра',()=>{
  it('показывает только записи выбранного клиента, администратору — обе',()=>{
    const s=fresh();
    expect(visibleDemoBookings(s,'client-a').map(x=>x.user_id)).toEqual(['demo-client-a']);
    expect(visibleDemoBookings(s,'client-b').map(x=>x.user_id)).toEqual(['demo-client-b']);
    expect(visibleDemoBookings(s,'admin')).toHaveLength(2);
  });
  it('не показывает занятое время в расписании',()=>{
    const s=fresh();
    const available=demoAvailable(s,now);
    expect(available).toHaveLength(s.slots.length-2);
    expect(available.some(x=>x.id===s.bookings[0]!.slot_id)).toBe(false);
  });
  it('двум клиентам нельзя забронировать один интервал',()=>{
    const s=fresh(),slot=demoAvailable(s,now)[0]!;
    const next=changed(createDemoBooking(s,'client-a',s.services[0]!.id,slot.id,'new-a',now));
    expect(createDemoBooking(next,'client-b',s.services[1]!.id,slot.id,'new-b',now).ok).toBe(false);
    expect(demoAvailable(next,now).some(x=>x.id===slot.id)).toBe(false);
    expect(visibleDemoBookings(next,'client-b')).toHaveLength(1);
  });
  it('отмена своей записи освобождает интервал для другого клиента',()=>{
    const s=fresh(),booking=s.bookings[0]!;
    const next=changed(cancelDemoBooking(s,'client-a',booking.id,now));
    expect(demoAvailable(next,now).some(x=>x.id===booking.slot_id)).toBe(true);
    expect(createDemoBooking(next,'client-b',s.services[1]!.id,booking.slot_id,'new-b',now).ok).toBe(true);
    expect(next.bookings[0]!.cancelled_at).toBe(now.toISOString());
  });
  it('не даёт клиенту отменять чужую запись или управлять расписанием',()=>{
    const s=fresh();
    expect(cancelDemoBooking(s,'client-b',s.bookings[0]!.id,now).ok).toBe(false);
    expect(addDemoSlot(s,'client-a','2027-01-03T08:00:00Z','new-slot',now).ok).toBe(false);
    expect(setDemoSlotOpen(s,'client-a',s.slots[0]!.id,false).ok).toBe(false);
  });
  it('не закрывает занятый слот, но админ может отменить запись и закрыть слот',()=>{
    const s=fresh(),booking=s.bookings[0]!;
    expect(setDemoSlotOpen(s,'admin',booking.slot_id,false).ok).toBe(false);
    const cancelled=changed(cancelDemoBooking(s,'admin',booking.id,now));
    const closed=changed(setDemoSlotOpen(cancelled,'admin',booking.slot_id,false));
    expect(demoAvailable(closed,now).some(x=>x.id===booking.slot_id)).toBe(false);
  });
  it('не допускает пересекающиеся интервалы и время в прошлом',()=>{
    const s=fresh(),slot=s.slots[0]!;
    expect(addDemoSlot(s,'admin',slot.starts_at,'overlap',now).ok).toBe(false);
    expect(addDemoSlot(s,'admin',now.toISOString(),'past',now).ok).toBe(false);
    expect(addDemoSlot(s,'admin','2027-01-03T08:00:00Z','new-slot',now).ok).toBe(true);
  });
  it('не открывает прошедший закрытый слот',()=>{
    const s=fresh(),slot=s.slots[0]!;
    const closed=changed(setDemoSlotOpen(s,'admin',slot.id,false,now));
    const later=new Date(Date.parse(slot.ends_at)+1);
    expect(setDemoSlotOpen(closed,'admin',slot.id,true,later).ok).toBe(false);
    expect(setDemoSlotOpen(closed,'admin',slot.id,true,now).ok).toBe(true);
  });
  it('проверяет даты в МСК и фиксированную длину интервала',()=>{
    expect(parseMoscowDateTime('2026-12-24T10:00')).toBe('2026-12-24T07:00:00.000Z');
    expect(parseMoscowDateTime('2026-02-31T10:00')).toBeNull();
    expect(parseMoscowDateTime('2026-12-24T25:00')).toBeNull();
    expect(slotEnd('2026-12-24T07:00:00.000Z')).toBe('2026-12-24T08:30:00.000Z');
  });
  it('принимает только ожидаемые демоданные, а не произвольное содержимое storage',()=>{
    const s=fresh();
    expect(isDemoState(s)).toBe(true);
    expect(isDemoState({...s,bookings:[{...s.bookings[0]!,customer_email:'real@example.com'}]})).toBe(false);
    expect(isDemoState({services:[],slots:[],bookings:[{id:'bad'}]})).toBe(false);
  });
  it('отвергает закрытое время или отключённую услугу',()=>{
    const s=fresh(),slot=demoAvailable(s,now)[0]!;
    const closed=changed(setDemoSlotOpen(s,'admin',slot.id,false));
    expect(createDemoBooking(closed,'client-a',s.services[0]!.id,slot.id,'new',now).ok).toBe(false);
    const inactive={...s,services:s.services.map(x=>({...x,is_active:false}))};
    expect(createDemoBooking(inactive,'client-a',s.services[0]!.id,slot.id,'new',now).ok).toBe(false);
  });
});
