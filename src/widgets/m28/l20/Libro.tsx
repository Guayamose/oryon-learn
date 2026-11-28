import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget, Slider, Segmented, Button} from '@/widgets/kit';
import {seedBook, type Side} from './lib';
type Event={kind:'L'|'M'|'C'; id:string; side:Side; price:number; qty:number};
const rand=(x:number)=>{let n=Math.imul(x+28020,0x9e3779b1);n^=n>>>16;n=Math.imul(n,0x85ebca6b);n^=n>>>13;return (n>>>0)/4294967296};
export default function Libro({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [events,setEvents]=useState<Event[]>([]),[side,setSide]=useState<Side>('B'),[price,setPrice]=useState(99),[qty,setQty]=useState(3),[kind,setKind]=useState<'L'|'M'>('L');
 const b=seedBook();let ownAggressive=0;for(const e of events){try{if(e.kind==='C')b.cancel(e.id);else {const rest=b.add(e.id,e.side,e.price,e.qty,e.kind==='M');if(e.id==='tuya')ownAggressive+=e.qty-rest}}catch{}}
 const own=b.orders.find(x=>x.id==='tuya'); const ahead=own?b.orders.slice(0,b.orders.indexOf(own)).filter(x=>x.side===own.side&&x.price===own.price).reduce((s,x)=>s+x.qty,0):0;
 const submit=()=>{if(b.orders.some(x=>x.id==='tuya'))return;setEvents([...events,{kind,id:'tuya',side,price,qty}])};
 const flow=()=>{const n=events.length+1,u=rand(n),s:Side=rand(n+17)<.5?'B':'S';const alive=b.orders.filter(o=>o.id!=='tuya');let e:Event;
  if(u<.2&&alive.length){const o=alive[Math.floor(rand(n+3)*alive.length)];e={kind:'C',id:o.id,side:o.side,price:o.price,qty:o.qty}}
  else if(u<.48)e={kind:'M',id:`f${n}`,side:s,price:0,qty:1+Math.floor(rand(n+7)*4)};
  else e={kind:'L',id:`f${n}`,side:s,price:s==='B'?98+Math.floor(rand(n+9)*2):101+Math.floor(rand(n+9)*2),qty:1+Math.floor(rand(n+11)*4)};
  setEvents([...events,e])};
 return <Widget locale={locale} layout="bottom" hint={en ? "Submit an order and advance the flow. Queue position is the quantity still ahead at the same price." : "Inserta una orden y avanza el flujo. La posición es la cantidad aún delante al mismo precio."} onReset={()=>{setEvents([]);setSide('B');setPrice(99);setQty(3);setKind('L')}} controls={<><Segmented label={en ? "Type" : "Tipo"} value={kind} onChange={setKind} options={[{value:'L',label:(en ? "Limit" : "Limitada")},{value:'M',label:(en ? "Market" : "Mercado")}]} /><Segmented label={en ? "Side" : "Lado"} value={side} onChange={setSide} options={[{value:'B',label:(en ? "Buy" : "Compra")},{value:'S',label:(en ? "Sell" : "Venta")}]} /><Slider label={en ? "Limit price (ticks)" : "Precio límite (ticks)"} value={price} min={97} max={103} step={1} onChange={setPrice} /><Slider label={en ? "Quantity" : "Cantidad"} value={qty} min={1} max={10} step={1} onChange={setQty} /><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><Button onClick={submit} disabled={!!own}>{en ? "Submit order" : "Enviar orden"}</Button><Button onClick={flow}>{en ? "Next random event" : "Siguiente evento aleatorio"}</Button><Button onClick={()=>{if(own)setEvents([...events,{kind:'C',id:'tuya',side,price,qty}])}} disabled={!own}>{en ? "Cancel my order" : "Cancelar mi orden"}</Button></div></>}>
 <p>{en ? "Synthetic order book. Each press generates a reproducible pseudorandom event. A market order can be partially unfilled." : "Libro sintético. Cada pulsación genera un evento pseudoaleatorio reproducible; no representa una bolsa real. Una orden de mercado puede quedar parcialmente sin ejecutar."}</p>
 <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'1rem'}}>{(['B','S'] as Side[]).map(s=><div key={s}><strong>{s==='B'?(en ? "Bids" : "Demanda"):(en ? "Asks" : "Oferta")}</strong>{b.levels(s).map(([p,q])=><div key={p} style={{margin:'.3rem 0'}}><span>{p}: {q}</span><div style={{height:10,width:`${Math.min(100,q*6)}%`,background:s==='B'?'var(--viz-1)':'var(--viz-2)'}} /></div>)}</div>)}</div>
 <p>{own?(en ? `Your order: ${own.qty} units pending at ${own.price}, with ${ahead} ahead.` : `Tu orden: ${own.qty} unidades pendientes a ${own.price}, con ${ahead} delante.`):(en ? "No pending order of your own." : "No hay orden propia pendiente.")} {en ? 'Filled on entry' : 'Ejecuciones propias al entrar'}: {ownAggressive} {en ? 'units. Filled later in the queue' : 'unidades; ejecutadas después en cola'}: {b.trades.filter(t=>t.id==='tuya').reduce((s,t)=>s+t.qty,0)} {en ? 'units.' : 'unidades.'}</p>
 </Widget>;
}
