import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Button } from '@/widgets/kit';
import { Book, type Side } from './lib';

const inicial='L A B 99 5\nL B B 99 3\nL C S 101 4\nC A\nM X S 6';
function replay(text:string,step:number,locale:Locale){
  const en = locale === 'en';
  const errors: Record<string, string> = {
    'Formato desconocido': 'Unknown format',
    'Orden inválida o identificador repetido': 'Invalid order or duplicate ID',
    'Orden no encontrada': 'Order not found',
  };
  const b=new Book(), lines=text.split('\n').filter(x=>x.trim()), notes:string[]=[];
  for(const line of lines.slice(0,step)){
    const [kind,id,side,price,qty]=line.trim().split(/\s+/);
    try{
      if(kind==='L'&&(side==='B'||side==='S'))b.add(id,side as Side,Number(price),Number(qty));
      else if(kind==='M'&&(side==='B'||side==='S'))b.add(id,side as Side,0,Number(price),true);
      else if(kind==='C')b.cancel(id);
      else throw Error('Formato desconocido');
      notes.push(`✓ ${line}`);
    }catch(e){const message = (e as Error).message;
      notes.push(en ? `Error in “${line}”: ${errors[message] ?? message}` : `Error en «${line}»: ${message}`);break}
  }
  return {b,notes,total:lines.length};
}
export default function Casacion({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [text,setText]=useState(inicial),[step,setStep]=useState(0);const {b,notes,total}=replay(text,step,locale);
  return <Widget locale={locale} layout="bottom" hint={en ? "Edit the messages and step through them one by one. Prices are in whole ticks." : "Modifica los mensajes y avanza uno a uno. Los precios se expresan en ticks enteros."} onReset={()=>{setText(inicial);setStep(0)}} controls={<div style={{display:'flex',gap:8,flexWrap:'wrap'}}><Button onClick={()=>setStep(Math.max(0,step-1))}>{en ? "Previous" : "Anterior"}</Button><Button onClick={()=>setStep(Math.min(total,step+1))}>{en ? "Next" : "Siguiente"}</Button><Button onClick={()=>setStep(0)}>{en ? "Reset steps" : "Reiniciar pasos"}</Button></div>}>
    <label htmlFor="mensajes-l20">{en ? 'Messages, one per line' : 'Mensajes, uno por línea'}</label><textarea id="mensajes-l20" value={text} onChange={e=>{setText(e.target.value);setStep(0)}} rows={5} style={{display:'block',width:'100%',fontFamily:'monospace',margin:'0.5rem 0',background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--line-strong)',borderRadius:6,padding:8}} />
    <p><code>{en ? 'L id B|S price quantity' : 'L id B|S precio cantidad'}</code>, <code>{en ? 'M id B|S quantity' : 'M id B|S cantidad'}</code>, <code>C id</code>. {en ? 'If a market order has insufficient counterparties, the remainder is left unfilled.' : 'Una orden de mercado sin contrapartida suficiente deja el resto sin ejecutar.'}</p>
    <p>{en ? `Step ${step} of ${total}` : `Paso ${step} de ${total}`}.  {notes.at(-1)||(en ? "Waiting for the first message." : "Esperando el primer mensaje.")}</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))',gap:'1rem'}}>{(['B','S'] as Side[]).map(side=><div key={side}><strong>{side==='B'?(en ? "Bids" : "Demanda"):(en ? "Asks" : "Oferta")}</strong>{b.levels(side).map(([price])=><div key={price}>{price}: {b.orders.filter(o=>o.side===side&&o.price===price).map(o=>`${o.id} (${o.qty})`).join(' → ')}</div>)}</div>)}</div>
    <p>{en ? 'Fills' : 'Ejecuciones'}: {b.trades.map(t=>`${t.id}: ${t.qty} ${en ? 'at' : 'a'} ${t.price}`).join('; ')||(en ? "none" : "ninguna")}</p>
  </Widget>;
}
