import NoisyTelevisionEnglish from './NoisyTelevision.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, num, rng } from '@/widgets/kit';

type Signal = 'pixels' | 'features' | 'fixed';
function simulate(signal:Signal,steps:number,bits:number){
  const random=rng(772), seen=new Set<number>([12]), frames=new Set<number>();
  const counts=Array(25).fill(0) as number[]; let state=12;
  const moves=[[0,0],[0,-1],[1,0],[0,1],[-1,0]];
  for(let i=0;i<steps;i++){
    const options=moves.map(([dx,dy])=>{
      const x=state%5+dx,y=Math.floor(state/5)+dy;
      return x<0||x>=5||y<0||y>=5?state:y*5+x;
    });
    const score=options.map(next=>{
      if(next!==12)return seen.has(next)?0:1;
      if(signal==='pixels')return .25;
      if(signal==='features')return seen.has(next)?0:1;
      return 1-frames.size/2**bits;
    });
    const best=Math.max(...score); const choices=options.filter((_,j)=>score[j]===best);
    state=random.uniform()<.1?options[random.int(0,options.length-1)]:choices[random.int(0,choices.length-1)];
    counts[state]++;seen.add(state);
    if(state===12)frames.add(random.int(0,2**bits-1));
  }
  return {counts,coverage:seen.size,tv:counts[12]};
}

/** Modelo analítico deliberadamente idealizado, no entrenamiento de redes. */
function NoisyTelevisionSpanish(){
  const [bits,setBits]=useState(8);
  const [visits,setVisits]=useState(100);
  const [region,setRegion]=useState<'known'|'new'>('known');
  const [signal,setSignal]=useState<Signal>('pixels');
  const path=useMemo(()=>simulate(signal,visits,bits),[signal,visits,bits]);
  const frames=2**bits;
  const unseen=Math.exp(visits*Math.log1p(-1/frames));
  const visual=.25;
  const idealFeature=region==='known'?0:1;
  return <Widget hint="Elige una señal y explora un agente codicioso de juguete. Los cálculos son idealizados; no se entrenan redes." onReset={()=>{setBits(8);setVisits(100);setRegion('known');setSignal('pixels');}}
    controls={<><Slider label="Bits de ruido por fotograma" value={bits} min={2} max={16} step={1} onChange={setBits} /><Slider label="Visitas teóricas y pasos simulados" value={visits} min={0} max={1000} step={10} onChange={setVisits} /><Segmented label="Posición controlable" value={region} onChange={setRegion} options={[{value:'known',label:'Conocida'},{value:'new',label:'Nueva'}]} /><Segmented label="Señal del agente de juguete" value={signal} onChange={setSignal} options={[{value:'pixels',label:'Píxeles'},{value:'features',label:'Características'},{value:'fixed',label:'Objetivo fijo'}]} /></>}
    readouts={<><Readout label="Fotogramas posibles" value={frames.toLocaleString('es-ES')} /><Readout label="Fotograma aún no visto" value={`${num(100*unseen,1)} %`} /><Readout label="Pasos en la pantalla" value={`${path.tv} / ${visits}`} /><Readout label="Casillas visitadas" value={`${path.coverage} / 25`} /></>}>
    <div aria-label="Mapa de visitas de un agente de juguete" style={{display:'grid',gridTemplateColumns:'repeat(5,minmax(0,1fr))',gap:3,maxWidth:300,margin:'.7rem auto'}}>{path.counts.map((count,i)=><div key={i} style={{textAlign:'center',padding:'.5rem .1rem',borderRadius:'var(--r-sm)',background:i===12?'var(--brand-soft)':count?'var(--surface-3)':'var(--surface)',border:'1px solid var(--line)',color:'var(--ink)',fontSize:'var(--text-xs)'}}>{i===12?'TV ':''}{count}</div>)}</div>
    <div style={{display:'grid',gap:'.6rem',padding:'.7rem'}}>
      {[{name:'Predicción de píxeles: varianza irreducible',value:visual,color:'var(--viz-8)'},{name:'Características ideales que ignoran el ruido',value:idealFeature,color:'var(--viz-2)'},{name:'Objetivo fijo memorizado por fotograma',value:unseen,color:'var(--viz-1)'}].map(item=><div key={item.name}><div style={{display:'flex',justifyContent:'space-between',gap:'.5rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}><span>{item.name}</span><strong>{num(item.value,3)}</strong></div><div style={{height:10,background:'var(--surface-3)',borderRadius:6,overflow:'hidden'}}><div style={{height:'100%',width:`${Number((100*item.value).toFixed(3))}%`,background:item.color}} /></div></div>)}
    </div>
    <p style={{padding:'0 .7rem .4rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Las escalas dependen de las definiciones del juguete; las barras no son directamente comparables como recompensas de redes reales.</p>
  </Widget>;
}


export default function NoisyTelevision({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <NoisyTelevisionEnglish /> : <NoisyTelevisionSpanish />;
}
