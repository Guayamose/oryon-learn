import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, rng, r2 } from '@/widgets/kit';

export default function TuningTrap({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [a,setA]=useState(5),[b,setB]=useState(20);
  const result=useMemo(()=>{
    const random=rng(31);let wins=0,losses=0,ties=0,sum=0;
    const bins=Array<number>(20).fill(0);
    for(let i=0;i<1000;i++){
      let ma=-Infinity,mb=-Infinity;
      for(let j=0;j<a;j++)ma=Math.max(ma,random.uniform());
      for(let j=0;j<b;j++)mb=Math.max(mb,random.uniform());
      const difference=mb-ma;
      if(difference>0)wins++;else if(difference<0)losses++;else ties++;
      sum+=difference;bins[Math.min(19,Math.floor((difference+1)*10))]++;
    }
    return {wins,losses,ties,mean:sum/1000,bins};
  },[a,b]);
  const maxCount=Math.max(...result.bins);
  return <Widget locale={locale} layout="bottom" hint={tr("1000 repeticiones sintéticas con la misma distribución uniforme para ambos métodos, sorteos independientes y semilla fija.")} onReset={()=>{setA(5);setB(20)}} controls={<><Slider label={tr("Ensayos de A")} value={a} min={1} max={50} step={1} onChange={setA}/><Slider label={tr("Ensayos de B")} value={b} min={1} max={50} step={1} onChange={setB}/></>} readouts={<><Readout label={tr("B gana / A gana / empate")} value={`${result.wins} / ${result.losses} / ${result.ties}`}/><Readout label={tr("Media de máximo B − A")} value={result.mean.toFixed(3)}/></>}>
    <p>{""}{tr("Ambos métodos tienen exactamente la misma distribución de resultados por ensayo. Elegir el máximo entre más ensayos aumenta su esperanza aunque los métodos sean idénticos. Al igualar presupuestos la ventaja esperada es cero; las 1000 repeticiones aún fluctúan.")}{""}</p>
    <svg viewBox="0 0 440 180" role="img" aria-label={tr("Histograma de la diferencia entre los máximos de B y A")} style={{width:'100%',maxWidth:620}}>
      <line x1="40" x2="400" y1="145" y2="145" stroke="var(--ink-2)"/>
      {result.bins.map((count,i)=>{const height=120*count/maxCount;return <rect key={i} x={r2(40+18*i)} y={r2(145-height)} width="16" height={r2(height)} fill={i<10?'var(--viz-2)':'var(--viz-1)'}/>})}
      <line x1="220" x2="220" y1="18" y2="145" stroke="var(--ink-2)" strokeDasharray="4 4"/>
      <text x="40" y="166" fill="var(--ink-2)" fontSize="13">−1</text><text x="216" y="166" fill="var(--ink-2)" fontSize="13">0</text><text x="395" y="166" fill="var(--ink-2)" fontSize="13">1</text>
    </svg>
    <p>{""}{tr("Naranja: A obtiene el máximo mayor; azul: gana B. Cada barra cuenta repeticiones con diferencias de máximo próximas. El histograma es una simulación, no una comparación de modelos reales.")}{""}</p>
  </Widget>;
}
