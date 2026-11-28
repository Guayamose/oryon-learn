import { useState } from 'react';
import { Readout, Segmented, Widget, r2 } from '@/widgets/kit';

type Family = 'ambas' | 'plana' | 'residual';
const data = [
  {depth:18,plana:27.94,residual:27.88},
  {depth:34,plana:28.54,residual:25.03},
];

export default function DegradationCurves({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [family,setFamily]=useState<Family>('ambas');
  const [depth,setDepth]=useState<18|34>(34);
  const row=data.find(x=>x.depth===depth)!;
  return <Widget locale={locale} layout="bottom" hint={tr("Compara arquitecturas de 18 y 34 capas en la evaluación publicada.", "Compare 18- and 34-layer architectures in the published evaluation.")} onReset={()=>{setFamily('ambas');setDepth(34);}}
    controls={<><Segmented<Family> label={tr("Familia", "Family")} value={family} onChange={setFamily} options={[{value:'ambas',label:tr("Ambas", "Both")},{value:'plana',label:tr("Plana", "Plain")},{value:'residual',label:'Residual'}]}/><Segmented<'18'|'34'> label={tr("Capas seleccionadas", "Selected layers")} value={String(depth) as '18'|'34'} onChange={v=>setDepth(v==='18'?18:34)} options={[{value:'18',label:'18'},{value:'34',label:'34'}]}/></>}
    readouts={<><Readout label={tr("Error top-1 plano", "Plain top-1 error")} value={`${row.plana} %`} emphasis/><Readout label={tr("Error top-1 residual", "Residual top-1 error")} value={`${row.residual} %`}/><Readout label={tr("Diferencia plana menos residual", "Plain minus residual difference")} value={(locale === 'en' ? `${r2(row.plana-row.residual)} points` : `${r2(row.plana-row.residual)} puntos`)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("ImageNet, validación de diez recortes y atajo A. Son errores de validación de la tabla 2, no curvas de entrenamiento ni una medición propia.", "ImageNet, ten-crop validation and shortcut A. These are validation errors from table 2, not training curves or our own measurements.")}</p>
    <svg viewBox="0 0 500 220" role="img" aria-label={tr("Error de validación para redes planas y residuales de 18 y 34 capas", "Validation error for plain and residual networks with 18 and 34 layers")} style={{width:'100%',height:'auto',maxHeight:260}}>
      {[20,25,30].map(v=><g key={v}><line x1="70" x2="455" y1={180-(v-20)*14} y2={180-(v-20)*14} stroke="var(--line)"/><text x="58" y={185-(v-20)*14} textAnchor="end" fill="var(--ink-2)" fontSize="17">{v}%</text></g>)}
      {(['plana','residual'] as const).filter(k=>family==='ambas'||family===k).map((key,i)=><g key={key}><polyline points={data.map((v,j)=>`${145+j*240},${180-(v[key]-20)*14}`).join(' ')} fill="none" stroke={key==='plana'?'var(--viz-1)':'var(--viz-2)'} strokeWidth="4"/>{data.map((v,j)=><circle key={v.depth} cx={145+j*240} cy={180-(v[key]-20)*14} r={v.depth===depth?7:5} fill={key==='plana'?'var(--viz-1)':'var(--viz-2)'}/>)}<text x={190+i*100} y="216" fill={key==='plana'?'var(--viz-1)':'var(--viz-2)'} fontSize="17">{key==='plana'?tr("Plana", "Plain"):'Residual'}</text></g>)}
      <text x="145" y="198" textAnchor="middle" fill="var(--ink-2)" fontSize="17">18</text><text x="385" y="198" textAnchor="middle" fill="var(--ink-2)" fontSize="17">34</text>
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Fuente: He y colaboradores, ", "Source: He and colleagues, ")}<a href="https://arxiv.org/abs/1512.03385">Deep Residual Learning</a>{tr(", tabla 2. La figura 1 del mismo artículo muestra en CIFAR que la red plana más profunda también tiene mayor error de entrenamiento; esta gráfica por sí sola no demuestra ese hecho.", ", table 2. Figure 1 of the same paper shows on CIFAR that the deeper plain network also has higher training error; this chart alone does not establish that fact.")}</p>
  </Widget>;
}
