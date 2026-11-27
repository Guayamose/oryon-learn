import {useState} from 'react';
import {Widget,Segmented,Readout,Legend} from '@/widgets/kit';
type Size='5B'|'55B';type Group='objects'|'background'|'environments';type Difficulty='easy'|'hard';
type Row={name:string;color:string;values:number[]};
// Brohan et al. RT-2, tabla 6: porcentajes originales, no mediciones locales.
const data:Record<Size,Row[]>={
 '5B':[
  {name:'Desde cero',color:'var(--viz-3)',values:[0,10,46,0,0,0]},
  {name:'Solo robot',color:'var(--viz-1)',values:[24,38,79,50,36,23]},
  {name:'Web + robot',color:'var(--viz-2)',values:[60,38,67,29,44,24]},
 ],
 '55B':[
  {name:'Solo robot',color:'var(--viz-1)',values:[60,62,75,38,57,19]},
  {name:'Web + robot',color:'var(--viz-2)',values:[70,62,96,48,63,35]},
 ],
};
export default function CotrainingEvidence(){
 const [size,setSize]=useState<Size>('5B'),[group,setGroup]=useState<Group>('objects'),[difficulty,setDifficulty]=useState<Difficulty>('easy');
 const index=({objects:0,background:2,environments:4} as const)[group]+(difficulty==='hard'?1:0);
 const rows=data[size];
 return <Widget hint="Datos publicados en RT-2, tabla 6. Son dos recetas categóricas; el artículo no proporciona aquí una curva para porcentajes intermedios ni una medición de VQA retenida."
 onReset={()=>{setSize('5B');setGroup('objects');setDifficulty('easy');}}
 controls={<><Segmented label="Tamaño" value={size} onChange={setSize} options={[{value:'5B',label:'5B'},{value:'55B',label:'55B'}]}/>
 <Segmented label="Cambio no visto" value={group} onChange={setGroup} options={[{value:'objects',label:'Objetos'},{value:'background',label:'Fondos'},{value:'environments',label:'Entornos'}]}/>
 <Segmented label="Dificultad" value={difficulty} onChange={setDifficulty} options={[{value:'easy',label:'Fácil'},{value:'hard',label:'Difícil'}]}/></>}
 readouts={<>{rows.map(row=><Readout key={row.name} label={row.name} value={`${row.values[index]} %`}/>)}</>}>
 <Legend items={rows.map(row=>({label:row.name,color:row.color,kind:'area' as const}))}/>
 <svg viewBox="0 0 480 225" role="img" aria-label="Éxito publicado en las recetas de entrenamiento" style={{display:'block',width:'100%',height:'auto'}}>
 {[0,25,50,75,100].map(v=><g key={v}><line x1="105" y1={185-v*1.5} x2="455" y2={185-v*1.5} stroke="var(--viz-grid)"/><text x="98" y={189-v*1.5} textAnchor="end" fill="var(--ink-2)" fontSize="14">{v}%</text></g>)}
 {rows.map((row,i)=>{const x=140+i*100,h=row.values[index]*1.5;return <g key={row.name}><rect x={x} y={185-h} width="58" height={h} fill={row.color}/><text x={x+29} y={Math.max(20,178-h)} textAnchor="middle" fill="var(--ink)" fontSize="14">{row.values[index]}%</text></g>})}
 </svg><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>La tabla no incluye entrenamiento desde cero para 55B ni resultados de tareas vistas o VQA en esta ablación. Cada porcentaje describe la evaluación concreta del artículo y está redondeado.</p>
 </Widget>;
}
