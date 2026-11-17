import { useRef, useState } from 'react';
import { Widget, Slider, Button, Readout, num, r2 } from '@/widgets/kit';
import { compare } from './spectral';

type Result=ReturnType<typeof compare>;
export default function PhaseTransition(){
 const [a,setA]=useState(8),[b,setB]=useState(2),[seed,setSeed]=useState(12345),[result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false),epoch=useRef(0);
 const invalidate=()=>{epoch.current++;setResult(null);setBusy(false);};
 const run=()=>{const ticket=++epoch.current;setBusy(true);setTimeout(()=>{const next=compare(a,b,seed);if(epoch.current===ticket){setResult(next);setBusy(false);}},30);};
 const boundary=Array.from({length:121},(_,i)=>{const x=2+12*i/120,y=x+1-Math.sqrt(4*x+1);return `${r2(35+x*19)},${r2(280-y*18)}`;}).join(' ');
 return <Widget layout="bottom" hint="Cada ejecución genera 2000 nodos. Los tres valores son exactitudes hasta intercambio de etiquetas y usan 60 pasos de Lanczos; revisa sus residuos antes de interpretar." onReset={()=>{setA(8);setB(2);setSeed(12345);invalidate();}} controls={<><Slider label="Parámetro a" value={a} min={2} max={14} step={1} onChange={v=>{setA(v);invalidate();}}/><Slider label="Parámetro b" value={b} min={0} max={10} step={1} onChange={v=>{setB(v);invalidate();}}/><Slider label="Semilla" value={seed} min={12345} max={12355} step={1} onChange={v=>{setSeed(v);invalidate();}}/><Button variant="primary" disabled={busy||b>=a} onClick={run}>{busy?'Calculando…':'Generar y calcular'}</Button></>} readouts={<><Readout label="Señal KS" value={num((a-b)**2-2*(a+b),0)}/><Readout label="Grado medio observado" value={result?num(result.mean,3):'sin ejecutar'}/></>}>
 <svg viewBox="0 0 320 310" width="100%" height="310" role="img" aria-label="Plano a b y curva de Kesten-Stigum"><line x1="35" y1="280" x2="305" y2="280" stroke="var(--ink-2)"/><line x1="35" y1="280" x2="35" y2="20" stroke="var(--ink-2)"/><polyline points={boundary} fill="none" stroke="var(--viz-5)" strokeWidth="2"/><circle cx={35+a*19} cy={280-b*18} r="5" fill="var(--viz-1)"/>{[4,8,12].map(v=><text key={`x${v}`} x={35+v*19} y="295" textAnchor="middle" fill="var(--ink)" fontSize="10">{v}</text>)}{[0,5,10].map(v=><text key={`y${v}`} x="28" y={284-v*18} textAnchor="end" fill="var(--ink)" fontSize="10">{v}</text>)}<text x="295" y="300" fill="var(--ink)" fontSize="11">a</text><text x="15" y="25" fill="var(--ink)" fontSize="11">b</text><text x="40" y="17" fill="var(--ink)" fontSize="11">curva: (a − b)² = 2(a + b)</text></svg>
 {b>=a&&<p>El ejemplo se limita al régimen asociativo: elige a mayor que b.</p>}
 {result&&<div style={{fontFamily:'var(--font-mono)',fontSize:'.82rem',lineHeight:1.8,color:'var(--ink)',overflowWrap:'anywhere'}}>{['Adyacencia','Normalizado','Bethe'].map((name,i)=><div key={name}>{name}: exactitud {num(result.scores[i],3)}; residuo {num(result.residuals[i],5)}{result.residuals[i]>.01?' (convergencia insuficiente)':''}</div>)}<div>Aristas generadas: {result.m}</div></div>}
 </Widget>;
}
