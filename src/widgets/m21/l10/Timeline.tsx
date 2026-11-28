import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Toggle, Readout, Legend, r2, num } from '@/widgets/kit';

/** Tres unidades: comunicación y cómputo en dos recursos con prefetch limitado. */
export default function Timeline({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [prefetch,setPrefetch]=useState(false);
  const compute:{start:number;end:number;phase:string}[]=[];
  const gathers:{start:number;end:number;phase:string}[]=[];
  let c=0, net=0;
  for (let i=0;i<3;i++) {
    const start=prefetch?Math.max(net,i===0?0:compute[i-1].start):Math.max(net,c);
    net=start+1; gathers.push({start,end:net,phase:'gather'});
    c=Math.max(c,net); compute.push({start:c,end:c+2,phase:`F${i+1}`}); c+=2;
  }
  for(let i=2;i>=0;i--){
    const start=Math.max(net,c); net=start+1; gathers.push({start,end:net,phase:'gather'});
    c=net; compute.push({start:c,end:c+2,phase:`B${i+1}`}); c+=2;
    net=Math.max(net,c)+1; gathers.push({start:net-1,end:net,phase:'reduce'});
  }
  const total=Math.max(c,net), scale=480/total;
  const spans = compute.map((entry,i)=>({start:gathers[i<3?i:3+2*(i-3)].start,end:entry.end}));
  const occupancy=Array.from({length:total*2},(_,i)=>spans.filter(s=>s.start<=i/2+0.25 && s.end>i/2+0.25).length);
  return <Widget locale={locale} hint={tr("Activa prefetch: la siguiente unidad se reúne durante el forward anterior. El modelo serializa la red y muestra el coste adicional de una unidad materializada.")} onReset={()=>setPrefetch(false)}
    controls={<Toggle label={tr("Prefetch en forward")} checked={prefetch} onChange={setPrefetch}/>} readouts={<><Readout label={tr("Tiempo total (unidades)")} value={num(total,0)}/><Readout label={tr("Unidades completas simultáneas en forward")} value={prefetch?tr("hasta 2"):'1'}/></>}>
    <Legend items={[{label:tr("Cómputo"),color:'var(--viz-1)',kind:'area'},{label:'All-gather',color:'var(--viz-2)',kind:'area'},{label:'Reduce-scatter',color:'var(--viz-3)',kind:'area'},{label:tr("Memoria de unidades"),color:'var(--viz-7)',kind:'area'}]}/>
    <svg width="100%" viewBox="0 0 600 210" role="img" aria-label={tr("Cronología y unidades materializadas en memoria")}><text x="0" y="45" fontSize="20" fill="var(--ink)">GPU</text><text x="0" y="95" fontSize="20" fill="var(--ink)">{""}{tr("Red")}{""}</text><text x="0" y="170" fontSize="20" fill="var(--ink)">{""}{tr("Memoria")}{""}</text>
      {compute.map((e,i)=><rect key={i} x={r2(100+e.start*scale)} y="25" width={r2((e.end-e.start)*scale-1)} height="25" fill="var(--viz-1)"/>)}
      {gathers.map((e,i)=><rect key={i} x={r2(100+e.start*scale)} y="75" width={r2((e.end-e.start)*scale-1)} height="25" fill={e.phase==='gather'?'var(--viz-2)':'var(--viz-3)'}/>)}
      {occupancy.map((n,i)=><rect key={i} x={r2(100+i*scale/2)} y={195-n*20} width={r2(scale/2+0.01)} height={n*20} fill="var(--viz-7)"/>)}
      <line x1="100" x2="580" y1="195" y2="195" stroke="var(--ink-2)"/>
    </svg><p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',padding:'0 1rem'}}>{""}{tr("Las tres primeras barras de GPU son forward; las tres últimas son backward en orden inverso. Cada escalón de memoria equivale a una unidad reunida o en reunión.")}{""}</p>
  </Widget>;
}
