import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Player, useStepper, LineChart } from '@/widgets/kit';

type Cell=[number,number];
function order(group:number):Cell[] {
  const out:Cell[]=[];
  for(let start=0;start<4;start+=group) {
    const count=Math.min(group,4-start);
    for(let n=0;n<4;n++) for(let m=start;m<start+count;m++) out.push([m,n]);
  }
  return out;
}
function simulate(seq:Cell[],capacity:number) {
  const cache:string[]=[];const curve:[number,number][]=[[0,0]];const snapshots:string[][]=[[]];let hits=0;
  seq.forEach(([m,n],i)=>{
    for(const key of [`A${m}`,`B${n}`]) {
      const index=cache.indexOf(key);
      if(index>=0){hits++;cache.splice(index,1);}
      else if(cache.length===capacity) cache.shift();
      cache.push(key);
    }
    curve.push([i+1,hits]);snapshots.push([...cache]);
  });
  return {curve,snapshots};
}

/** Comparación LRU explícita de órdenes, sin atribuirla a la L2 física. */
export default function CacheOrder({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [group,setGroup]=useState(2),[capacity,setCapacity]=useState(4);
  const stepper=useStepper(17,{interval:450});
  const row=useMemo(()=>order(1),[]), grouped=useMemo(()=>order(group),[group]);
  const a=useMemo(()=>simulate(row,capacity),[row,capacity]);
  const b=useMemo(()=>simulate(grouped,capacity),[grouped,capacity]);
  const step=stepper.step, current=step?grouped[step-1]:null;
  return <Widget layout="bottom" hint={en ? "Play the accesses and change the grouping or capacity." : "Reproduce los accesos y modifica la agrupación o la capacidad."} onReset={()=>{setGroup(2);setCapacity(4);stepper.reset();}}
    controls={<><Slider label="GROUP_M" min={1} max={4} step={1} value={group} onChange={setGroup}/><Slider label={en ? "Tile capacity" : "Capacidad de teselas"} min={2} max={8} step={1} value={capacity} onChange={setCapacity}/><Player stepper={stepper} label={s=>`${en ? 'Programs completed' : 'Programas completados'}: ${s}`}/></>}
    readouts={<><Readout label={en ? "Row-order hits" : "Aciertos por filas"} value={String(a.curve[step][1])}/><Readout label={en ? "Grouped-order hits" : "Aciertos agrupados"} value={String(b.curve[step][1])} emphasis/><Readout label={en ? "Grouped-order cache" : "Caché agrupada"} value={b.snapshots[step].join(', ') || (en ? 'Empty' : 'Vacía')}/></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:'0.3rem'}}>{Array.from({length:16},(_,i)=>{const m=Math.floor(i/4),n=i%4,active=current?.[0]===m&&current?.[1]===n;return <div key={i} style={{textAlign:'center',padding:'0.35rem',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',background:active?'var(--accent-soft)':'var(--surface)'}}>C{m},{n}</div>;})}</div>
    <LineChart series={[{name:en ? "Row order" : "Por filas",points:a.curve.slice(0,step+1),color:'var(--viz-1)'},{name:en ? "Grouped order" : "Agrupado",points:b.curve.slice(0,step+1),color:'var(--viz-2)',dashed:true}]} x={{label:en ? "Programs completed" : "Programas completados",domain:[0,16]}} y={{label:en ? "Cumulative hits" : "Aciertos acumulados",domain:[0,32]}} height={200}/>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? "The LRU model has 16 sequential programs. Each accesses one A tile and one B tile. It abstracts away real execution order, different tile sizes, cache replacement details and concurrency in physical L2." : "Modelo LRU con 16 programas secuenciales, cada uno consulta una tesela A y una B. No modela orden real de ejecución, tamaños distintos, reemplazo ni concurrencia de la L2 física."}</p>
  </Widget>;
}
