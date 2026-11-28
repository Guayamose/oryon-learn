import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';

export default function OccupancyRays({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [t,setT]=useState(0),[occupied,setOccupied]=useState(0.7),[cap,setCap]=useState(2);
  const cells=useMemo(()=>{
    const a=Array.from({length:12},()=>Array(20).fill(0));
    // A fixed sensor observes a wall that disappears after the sixth sweep.
    for(let step=0;step<t;step++) for(let y=2;y<=9;y++) {
      const hit=step<6; const end=hit?12:18;
      for(let x=3;x<end;x++) a[y][x]=Math.max(-cap,Math.min(cap,a[y][x]+Math.log(0.3/0.7)));
      if(hit) a[y][end]=Math.max(-cap,Math.min(cap,a[y][end]+Math.log(occupied/(1-occupied))));
    }
    return a;
  },[t,occupied,cap]);
  const p=1/(1+Math.exp(-cells[5][12]));
  return <Widget layout="bottom" hint={english ? "The first six scans hit the wall; the last six reach maximum range without creating an obstacle at the end." : "Los seis primeros barridos alcanzan la pared; los seis últimos llegan al alcance máximo y no crean un obstáculo al final."} onReset={()=>{setT(0);setOccupied(0.7);setCap(2);}}
    controls={<><Slider label={english ? "Scans" : "Barridos"} value={t} min={0} max={12} step={1} onChange={setT}/><Slider label={english ? "Hit probability" : "Probabilidad de impacto"} value={occupied} min={0.55} max={0.9} step={0.05} onChange={setOccupied}/><Slider label={english ? "Log-odds saturation" : "Saturación de log-odds"} value={cap} min={0.5} max={5} step={0.5} onChange={setCap}/></>}
    readouts={<Readout label={english ? "Wall at central cell" : "Pared en celda central"} value={num(p,2)}/> }>
    <svg viewBox="0 0 400 240" role="img" aria-label={english ? "Occupancy grid: light free, dark occupied" : "Rejilla de ocupación: claro libre, oscuro ocupado"} style={{width:'100%',maxHeight:300}}>
      {cells.flatMap((row,y)=>row.map((l,x)=>{const p=1/(1+Math.exp(-l));return <rect key={`${x}-${y}`} x={x*20} y={y*20} width="19" height="19" fill={p>0.5?'var(--viz-5)':'var(--viz-1)'} opacity={0.08+Math.abs(p-0.5)*1.7}/>;}))}
      <circle cx="50" cy="110" r="6" fill="var(--ink)"/>
    </svg>
    <p><span style={{color:'var(--viz-1)'}}>■</span> {english ? "Free evidence" : "Evidencia libre"} · <span style={{color:'var(--viz-5)'}}>■</span> {english ? "Occupied · faint: unknown. Discrete beams with known pose." : "Ocupada · tenue: desconocida. Haces discretos con pose conocida."}</p>
  </Widget>;
}
