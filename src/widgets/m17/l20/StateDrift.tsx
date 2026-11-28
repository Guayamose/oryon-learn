import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,num} from '@/widgets/kit';
import recorded from './hmm-recorded.json';

export default function StateDrift({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [model,setModel]=useState('teacher'),[position,setPosition]=useState(6),i=model==='teacher'?0:1;
  const a=recorded.clouds[i][0].map(row=>row[position-1]),b=recorded.clouds[i][1].map(row=>row[position-1]);
  const all=recorded.clouds.flat(2).flat(),radius=Math.max(1,...all.map(row=>Math.max(Math.abs(row[0]),Math.abs(row[1]))));
  const coord=(x:number)=>150+125*x/radius, y=(x:number)=>150-125*x/radius;
  const mean=(xs:number[][])=>xs.reduce((acc,v)=>[acc[0]+v[0]/xs.length,acc[1]+v[1]/xs.length],[0,0]);
  const ma=mean(a),mb=mean(b),distance=Math.hypot(ma[0]-mb[0],ma[1]-mb[1]);
  return <Widget locale={locale} layout="bottom" hint={tr("PCA común ajustada a los estados ocultos de ambos modelos y modos; 80 secuencias por nube.", "Shared PCA fit to hidden states from both models and modes; 80 sequences per cloud.")} onReset={()=>{setModel('teacher');setPosition(6)}}
    controls={<><Segmented label={tr("Modelo", "Model")} value={model} onChange={setModel} options={[{value:'teacher',label:'Teacher forcing'},{value:'scheduled',label:'Scheduled sampling'}]}/><Slider label={tr("Posición", "Position")} min={1} max={12} step={1} value={position} onChange={setPosition}/></>}
    readouts={<Readout label={tr("Distancia de centroides en PCA", "Centroid distance in PCA")} value={num(distance,3)}/> }>
    <div style={{padding:'1rem'}}><svg viewBox="0 0 300 300" role="img" aria-label={tr("Nubes de estados proyectados en PCA", "Clouds of states projected in PCA")} style={{width:'100%',maxWidth:360,display:'block',margin:'auto'}}><line x1="25" y1="150" x2="275" y2="150" stroke="var(--axis)"/><line x1="150" y1="25" x2="150" y2="275" stroke="var(--axis)"/><text x="263" y="165" fill="var(--ink-muted)" fontSize="11">PC1</text><text x="156" y="30" fill="var(--ink-muted)" fontSize="11">PC2</text>{a.map((v,j)=><circle key={'a'+j} cx={coord(v[0])} cy={y(v[1])} r="3" fill="var(--viz-1)" opacity=".8"/>)}{b.map((v,j)=><circle key={'b'+j} cx={coord(v[0])} cy={y(v[1])} r="3" fill="var(--viz-2)" opacity=".8"/>)}</svg><p><span style={{color:'var(--viz-1)'}}>●</span> {tr(" Prefijos reales; ", " Reference prefixes; ")}<span style={{color:'var(--viz-2)'}}>●</span> {tr(" generación libre. Se muestran las dos primeras componentes, no todas las dimensiones; la distancia proyectada no demuestra por sí sola diferencia de calidad.", " free generation. The first two components are shown, not all dimensions; projected distance alone does not establish a quality difference.")}</p></div>
  </Widget>;
}
