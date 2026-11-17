import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
const steps=[
 {event:'Inicio',detail:'Sin órdenes ni posición.',cash:1000,shares:0,mark:100,queue:'Mercado → señal → orden → fill'},
 {event:'Mercado',detail:'Se observa el precio 100.',cash:1000,shares:0,mark:100,queue:'Señal → orden → fill'},
 {event:'Señal',detail:'La regla solicita comprar 4 acciones.',cash:1000,shares:0,mark:100,queue:'Orden → fill'},
 {event:'Orden',detail:'La orden de compra está pendiente.',cash:1000,shares:0,mark:100,queue:'Fill'},
 {event:'Fill parcial',detail:'Se ejecutan 2 acciones a 100; quedan 2 pendientes.',cash:800,shares:2,mark:100,queue:'Resto pendiente'},
 {event:'Nueva marca',detail:'La marca sube a 103; la orden restante sigue pendiente.',cash:800,shares:2,mark:103,queue:'Resto pendiente'},
];
export default function Cola(){
 const [i,setI]=useState(0),s=steps[i];
 return <Widget layout="bottom" hint="Avanza desde el mercado hasta el fill parcial; marca y ejecución son eventos diferentes." onReset={()=>setI(0)} controls={<Slider label="Evento" min={0} max={5} step={1} value={i} onChange={setI}/>} readouts={<><Readout label="Efectivo" value={num(s.cash,0)}/><Readout label="Acciones" value={num(s.shares,0)}/><Readout label="Valor liquidativo" value={num(s.cash+s.shares*s.mark,0)}/></>}>
 <p><strong>{s.event}</strong> · {s.detail}</p><p>Cola o estado pendiente: {s.queue}.</p>
 <p>Marca: {num(s.mark,0)} por acción. El valor liquidativo suma efectivo y posición marcada. No se cobra comisión en este ejemplo.</p>
 </Widget>
}
