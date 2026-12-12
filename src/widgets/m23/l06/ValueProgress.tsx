import { useState } from 'react';
import { Widget, Segmented, LineChart, Readout, num } from '@/widgets/kit';

/** Valores hipotéticos de dos completadores y diferencias entre prefijos consecutivos. */
export default function ValueProgress({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode,setMode]=useState<'value'|'progress'>('value');
  const weak=[0.08,0.12,0.10,0.30,0.36];
  const strong=[0.35,0.50,0.46,0.75,0.90];
  const points=(a:number[]): [number, number][] => mode === 'value' ? a.map((y,x)=>[x,y]) : a.slice(1).map((y,i)=>[i+1,y-a[i]]);
  return <Widget locale={locale} hint={en ? "Switch between value and progress. The second step reduces value for both completion policies; magnitudes depend on the policy." : "Cambia de valor a progreso. El segundo paso reduce el valor con ambos completadores; las magnitudes dependen de la política."} onReset={()=>setMode('value')}
    controls={<Segmented label={en ? "Show" : "Mostrar"} value={mode} onChange={setMode} options={[{value:'value',label:(en ? 'Value' : 'Valor')},{value:'progress',label:(en ? 'Difference' : 'Diferencia')}]}/>}
    readouts={<><Readout label={en ? "Step 2 change, weak" : "Cambio en paso 2, débil"} value={num(weak[2]-weak[1],2)}/><Readout label={en ? "Step 2 change, strong" : "Cambio en paso 2, fuerte"} value={num(strong[2]-strong[1],2)}/></>}>
    <LineChart series={[{name:(en ? 'Weak completion policy' : 'Completador débil'),points:points(weak),color:'var(--viz-1)'},{name:(en ? 'Strong completion policy' : 'Completador fuerte'),points:points(strong),color:'var(--viz-2)',dashed:true}]} x={{label:(en ? 'Prefix' : 'Prefijo')}} y={{label:mode === 'value' ? (en ? 'Probability of correct answer' : 'Probabilidad de respuesta correcta') : (en ? 'Value change' : 'Cambio de valor'),domain: mode === 'value' ? [0,1] : [-0.1,0.35]}} height={260}/>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Explicit hypothetical example: progress does not guarantee a step is logically correct." : "Ejemplo explícito hipotético: el progreso no garantiza que un paso sea lógicamente correcto."}</p>
  </Widget>;
}
