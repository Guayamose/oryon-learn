import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, BarChart, num } from '@/widgets/kit';

const MAIN = [1, 2, -1, 0.5];
const value = (mask: number) => MAIN.reduce((s,a,j)=>s+((mask & (1<<j)) ? a : 0),0) + ((mask & 3)===3 ? 3 : 0);
function permutations(a: number[]): number[][] {
  if (!a.length) return [[]];
  return a.flatMap((v,i)=>permutations(a.filter((_,j)=>i!==j)).map(t=>[v,...t]));
}
const ORDERS = permutations([0,1,2,3]);
/** Recorre todas las permutaciones de un juego explícito de cuatro variables. */
export default function ShapleyWalk({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [order,setOrder]=useState(0), [step,setStep]=useState(4);
  const vals = useMemo(()=>{
    let mask=0;
    const out=[0,0,0,0];
    for (const j of ORDERS[order].slice(0,step)) { const next=mask | (1<<j); out[j]=value(next)-value(mask); mask=next; }
    return {out,mask};
  },[order,step]);
  return <Widget layout="bottom" hint={en?"Change the order and step through it. The interaction term goes to the feature entering second; averaging shares it.":"Cambia el orden y recorre sus pasos. El término de interacción se asigna a quien entra segundo; el promedio reparte ese término."}
    onReset={()=>{setOrder(0);setStep(4)}}
    controls={<><Slider label={en?"Order among 24":"Orden entre 24"} value={order} min={0} max={23} step={1} onChange={setOrder} format={v=>String(v+1)}/><Slider label={en?"Features added":"Variables incorporadas"} value={step} min={0} max={4} step={1} onChange={setStep}/></>}
    readouts={<><Readout label={en?"Order":"Orden"} value={ORDERS[order].map(j=>`x${j+1}`).join(' → ')}/><Readout label={en?"Current value":"Valor actual"} value={num(value(vals.mask),2)}/><Readout label={en?"Exact average":"Promedio exacto"} value="(2.5, 3.5, −1, 0.5)"/></>}>
    <BarChart data={vals.out.map((v,j)=>({label:`x${j+1}`,value:v}))}/>
  </Widget>;
}
