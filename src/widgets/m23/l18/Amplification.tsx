import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';

/** Amplificación OR de bandas independientes con AND de bits. */
export default function Amplification() {
  const [bits,setBits] = useState(10);
  const [bands,setBands] = useState(20);
  const probability = (s:number) => 1-(1-s**bits)**bands;
  const series=[{name:'Probabilidad de candidato',color:'var(--viz-1)',points:Array.from({length:101},(_,i)=>[i/100,probability(i/100)] as [number,number])}];
  const approx=(1/bands)**(1/bits);
  const exact=(1-2**(-1/bands))**(1/bits);
  const expected=10*probability(0.9)+990*probability(0.6);
  return <Widget layout="bottom" hint="Ajusta bits y tablas: más bits hacen más estricto cada AND; más tablas ofrecen más oportunidades de colisión." onReset={()=>{setBits(10);setBands(20);}} controls={<><Slider label="Bits por tabla r" value={bits} min={1} max={20} step={1} onChange={setBits}/><Slider label="Tablas b" value={bands} min={1} max={50} step={1} onChange={setBands}/></>} readouts={<><Readout label="Bits por vector, sin sobrecarga" value={String(bits*bands)}/><Readout label="Umbral aproximado" value={num(approx,3)}/><Readout label="P = 0.5 exacto" value={num(exact,3)}/><Readout label="Candidatos esperados en el ejemplo" value={num(expected,1)}/></>}>
    <LineChart series={series} x={{label:'Probabilidad de colisión por bit s',domain:[0,1]}} y={{label:'Probabilidad de candidato',domain:[0,1]}} height={260}/>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Ejemplo probabilístico explícito: 10 pares con s = 0.9 y 990 con s = 0.6; no es una medición de latencia ni de un corpus.</p>
  </Widget>;
}
