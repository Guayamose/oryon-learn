import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
import type { Locale } from '@/lib/i18n';
const steps=[
 {event:'Inicio',detail:'Sin órdenes ni posición.',cash:1000,shares:0,mark:100,queue:'Mercado → señal → orden → fill'},
 {event:'Mercado',detail:'Se observa el precio 100.',cash:1000,shares:0,mark:100,queue:'Señal → orden → fill'},
 {event:'Señal',detail:'La regla solicita comprar 4 acciones.',cash:1000,shares:0,mark:100,queue:'Orden → fill'},
 {event:'Orden',detail:'La orden de compra está pendiente.',cash:1000,shares:0,mark:100,queue:'Fill'},
 {event:'Fill parcial',detail:'Se ejecutan 2 acciones a 100; quedan 2 pendientes.',cash:800,shares:2,mark:100,queue:'Resto pendiente'},
 {event:'Nueva marca',detail:'La marca sube a 103; la orden restante sigue pendiente.',cash:800,shares:2,mark:103,queue:'Resto pendiente'},
];
const englishSteps=[
 {event:'Start',detail:'No orders or position.',queue:'Market → signal → order → fill'},
 {event:'Market',detail:'Price 100 is observed.',queue:'Signal → order → fill'},
 {event:'Signal',detail:'The rule requests a purchase of 4 shares.',queue:'Order → fill'},
 {event:'Order',detail:'The buy order is pending.',queue:'Fill'},
 {event:'Partial fill',detail:'2 shares execute at 100; 2 remain pending.',queue:'Remainder pending'},
 {event:'New mark',detail:'The mark rises to 103; the remaining order is still pending.',queue:'Remainder pending'},
];
export default function Cola({ locale = 'es' }: { locale?: Locale }){
 const [i,setI]=useState(0),english=locale==='en',s=steps[i],copy=english?englishSteps[i]:s;
 return <Widget layout="bottom" hint={english?'Advance from the market event to the partial fill; mark and execution are different events.':'Avanza desde el mercado hasta el fill parcial; marca y ejecución son eventos diferentes.'} onReset={()=>setI(0)} controls={<Slider label={english?'Event':'Evento'} min={0} max={5} step={1} value={i} onChange={setI}/>} readouts={<><Readout label={english?'Cash':'Efectivo'} value={num(s.cash,0)}/><Readout label={english?'Shares':'Acciones'} value={num(s.shares,0)}/><Readout label={english?'Net asset value':'Valor liquidativo'} value={num(s.cash+s.shares*s.mark,0)}/></>}>
 <p><strong>{copy.event}</strong> · {copy.detail}</p><p>{english?'Queue or pending state':'Cola o estado pendiente'}: {copy.queue}.</p>
 {english?<p>Mark: {num(s.mark,0)} per share. Net asset value adds cash and marked position. No commission is charged in this example.</p>:<p>Marca: {num(s.mark,0)} por acción. El valor liquidativo suma efectivo y posición marcada. No se cobra comisión en este ejemplo.</p>}
 </Widget>
}
