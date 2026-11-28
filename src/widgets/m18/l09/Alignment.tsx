import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,r2} from '@/widgets/kit';
import {measured} from './measured';

export default function Alignment({ locale = 'es' }: { locale?: Locale } = {}){
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

 const [epoch,setEpoch]=useState(0),[head,setHead]=useState(0);
 if(!measured)return <p>{tr("El resultado del experimento aún no está disponible.", "The experiment result is not yet available.")}</p>;
 const run=measured, snapshot=run.snapshots[Math.min(epoch,run.snapshots.length-1)];
 const matrix=snapshot.teacher_cross[head];const targets=[...run.target,'EOS'];
 return <Widget locale={locale} layout="bottom" hint={tr("La consulta usa el destino correcto desplazado (teacher forcing); estas matrices no son los pasos de generación.", "The query uses the shifted correct target (teacher forcing); these matrices are not generation steps.")} onReset={()=>{setEpoch(0);setHead(0);}}
 controls={<><Slider label={tr("Instantánea", "Snapshot")} min={0} max={run.snapshots.length-1} step={1} value={epoch} onChange={setEpoch}/><Slider label={tr("Cabeza", "Head")} min={1} max={4} step={1} value={head+1} onChange={v=>setHead(v-1)}/></>}
 readouts={<><Readout label={tr("Paso de optimización", "Optimization step")} value={String(snapshot.step)}/><Readout label={tr("Fuente", "Source")} value={run.source}/><Readout label={tr("Destino", "Target")} value={run.target}/></>}>
 <div style={{overflowX:'auto'}}><p>{tr("Filas: destino · columnas: fuente", "Rows: target · columns: source")}</p><table style={{borderCollapse:'collapse',fontSize:12,tableLayout:'fixed'}}><thead><tr><th style={{minWidth:32}}>↓</th>{[...run.source].map((c,j)=><th key={j} style={{minWidth:28}}>{c}</th>)}</tr></thead><tbody>{matrix.map((row,i)=><tr key={i}><th>{targets[i]}</th>{row.map((p,j)=><td key={j} title={`${tr("peso", "weight")} ${p.toFixed(3)}`} style={{width:28,height:28,textAlign:'center',background:`color-mix(in srgb, var(--viz-1) ${r2(100*p)}%, var(--surface))`,border:'1px solid var(--line)'}}>{p>=.3?'•':''}</td>)}</tr>)}</tbody></table></div>
 </Widget>;
}
