import { useState } from 'react';
import { Widget, Segmented, LineChart, Readout, num } from '@/widgets/kit';

/** Valores hipotéticos de dos completadores y diferencias entre prefijos consecutivos. */
export default function ValueProgress() {
  const [mode,setMode]=useState<'value'|'progress'>('value');
  const weak=[0.08,0.12,0.10,0.30,0.36];
  const strong=[0.35,0.50,0.46,0.75,0.90];
  const points=(a:number[]): [number, number][] => mode === 'value' ? a.map((y,x)=>[x,y]) : a.slice(1).map((y,i)=>[i+1,y-a[i]]);
  return <Widget hint="Cambia de valor a progreso. El segundo paso reduce el valor con ambos completadores; las magnitudes dependen de la política." onReset={()=>setMode('value')}
    controls={<Segmented label="Mostrar" value={mode} onChange={setMode} options={[{value:'value',label:'Valor'},{value:'progress',label:'Diferencia'}]}/>}
    readouts={<><Readout label="Cambio en paso 2, débil" value={num(weak[2]-weak[1],2)}/><Readout label="Cambio en paso 2, fuerte" value={num(strong[2]-strong[1],2)}/></>}>
    <LineChart series={[{name:'Completador débil',points:points(weak),color:'var(--viz-1)'},{name:'Completador fuerte',points:points(strong),color:'var(--viz-2)'}]} x={{label:'Prefijo'}} y={{label:mode === 'value' ? 'Probabilidad de respuesta correcta' : 'Cambio de valor',domain: mode === 'value' ? [0,1] : [-0.1,0.35]}} height={260}/>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Ejemplo explícito hipotético: el progreso no garantiza que un paso sea lógicamente correcto.</p>
  </Widget>;
}
