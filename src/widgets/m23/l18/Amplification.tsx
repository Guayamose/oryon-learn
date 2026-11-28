import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';

/** Amplificación OR de bandas independientes con AND de bits. */
export default function Amplification({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [bits,setBits] = useState(10);
  const [bands,setBands] = useState(20);
  const probability = (s:number) => 1-(1-s**bits)**bands;
  const series=[{name:(en ? 'Candidate probability' : 'Probabilidad de candidato'),color:'var(--viz-1)',points:Array.from({length:101},(_,i)=>[i/100,probability(i/100)] as [number,number])}];
  const approx=(1/bands)**(1/bits);
  const exact=(1-2**(-1/bands))**(1/bits);
  const expected=10*probability(0.9)+990*probability(0.6);
  return <Widget locale={locale} layout="bottom" hint={en ? "Adjust bits and tables: more bits make each AND stricter; more tables offer more collision opportunities." : "Ajusta bits y tablas: más bits hacen más estricto cada AND; más tablas ofrecen más oportunidades de colisión."} onReset={()=>{setBits(10);setBands(20);}} controls={<><Slider label={en ? "Bits per table r" : "Bits por tabla r"} value={bits} min={1} max={20} step={1} onChange={setBits}/><Slider label={en ? "Tables b" : "Tablas b"} value={bands} min={1} max={50} step={1} onChange={setBands}/></>} readouts={<><Readout label={en ? "Bits per vector, excluding overhead" : "Bits por vector, sin sobrecarga"} value={String(bits*bands)}/><Readout label={en ? "Approximate threshold" : "Umbral aproximado"} value={num(approx,3)}/><Readout label={en ? "Exact P = 0.5" : "P = 0.5 exacto"} value={num(exact,3)}/><Readout label={en ? "Expected candidates in example" : "Candidatos esperados en el ejemplo"} value={num(expected,1)}/></>}>
    <LineChart series={series} x={{label:(en ? 'Per-bit collision probability s' : 'Probabilidad de colisión por bit s'),domain:[0,1]}} y={{label:(en ? 'Candidate probability' : 'Probabilidad de candidato'),domain:[0,1]}} height={260}/>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Explicit probabilistic example: 10 pairs with s = 0.9 and 990 with s = 0.6; this is not a latency or corpus measurement." : "Ejemplo probabilístico explícito: 10 pares con s = 0.9 y 990 con s = 0.6; no es una medición de latencia ni de un corpus."}</p>
  </Widget>;
}
