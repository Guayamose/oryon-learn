import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Readout, useWidth, r2 } from '@/widgets/kit';

/** Representa qué consultas comparten la cabeza KV en GQA. */
export default function Groups({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [groups,setGroups] = useState('2');
  const [ref,w] = useWidth<HTMLDivElement>();
  const G=Number(groups), H=8;
  const qx = (i:number) => r2(32+(w-64)*(i+0.5)/H);
  const gx = (i:number) => r2(32+(w-64)*(i+0.5)/G);
  return <Widget locale={locale} hint={tr("Cambia el número de grupos y sigue las conexiones de las consultas a la cabeza KV compartida.", "Change the number of groups and follow query connections to the shared KV head.")} onReset={() => setGroups('2')}
    controls={<Segmented label={tr("Grupos KV", "KV groups")} value={groups} onChange={setGroups} options={[{value:'1',label:'1'},{value:'2',label:'2'},{value:'4',label:'4'},{value:'8',label:'8'}]} />}
    readouts={<><Readout label={tr("Consultas por cabeza KV", "Queries per KV head")} value={String(H/G)} /><Readout label={tr("Caché frente a MHA", "Cache relative to MHA")} value={`${G/H*100} %`} /></>}>
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width={w} height={180} viewBox={`0 0 ${w} 180`} role="img" aria-label={tr("Ocho cabezas de consulta conectadas a grupos de clave y valor", "Eight query heads connected to key and value groups")}>
        <text x={12} y={25} fill="var(--ink-2)" fontSize={12}>{tr("Consultas", "Queries")}</text>
        <text x={12} y={154} fill="var(--ink-2)" fontSize={12}>{tr("Cabezas KV", "KV heads")}</text>
        {Array.from({length:H},(_,i)=><line key={`e${i}`} x1={qx(i)} y1={55} x2={gx(Math.floor(i/(H/G)))} y2={120} stroke="var(--ink-2)" strokeOpacity={0.65} strokeWidth={1.5} />)}
        {Array.from({length:H},(_,i)=><g key={`q${i}`}><circle cx={qx(i)} cy={55} r={7} fill="var(--viz-1)" /><text x={qx(i)} y={43} fill="var(--ink-2)" fontSize={10} textAnchor="middle">{i+1}</text></g>)}
        {Array.from({length:G},(_,i)=><g key={`g${i}`}><circle cx={gx(i)} cy={120} r={7} fill="var(--viz-2)" /><text x={gx(i)} y={141} fill="var(--ink-2)" fontSize={10} textAnchor="middle">{i+1}</text></g>)}
      </svg>
    </div>
  </Widget>;
}
