import {useState} from 'react';
import {Widget,Slider,Readout,r2} from '@/widgets/kit';
import {measured} from './measured';

export default function Alignment(){
 const [epoch,setEpoch]=useState(0),[head,setHead]=useState(0);
 if(!measured)return <p>El resultado del experimento aún no está disponible.</p>;
 const run=measured, snapshot=run.snapshots[Math.min(epoch,run.snapshots.length-1)];
 const matrix=snapshot.teacher_cross[head];const targets=[...run.target,'EOS'];
 return <Widget layout="bottom" hint="La consulta usa el destino correcto desplazado (teacher forcing); estas matrices no son los pasos de generación." onReset={()=>{setEpoch(0);setHead(0);}}
 controls={<><Slider label="Instantánea" min={0} max={run.snapshots.length-1} step={1} value={epoch} onChange={setEpoch}/><Slider label="Cabeza" min={1} max={4} step={1} value={head+1} onChange={v=>setHead(v-1)}/></>}
 readouts={<><Readout label="Paso de optimización" value={String(snapshot.step)}/><Readout label="Fuente" value={run.source}/><Readout label="Destino" value={run.target}/></>}>
 <div style={{overflowX:'auto'}}><p>Filas: destino · columnas: fuente</p><table style={{borderCollapse:'collapse',fontSize:12,tableLayout:'fixed'}}><thead><tr><th style={{minWidth:32}}>↓</th>{[...run.source].map((c,j)=><th key={j} style={{minWidth:28}}>{c}</th>)}</tr></thead><tbody>{matrix.map((row,i)=><tr key={i}><th>{targets[i]}</th>{row.map((p,j)=><td key={j} title={`peso ${p.toFixed(3)}`} style={{width:28,height:28,textAlign:'center',background:`color-mix(in srgb, var(--viz-1) ${r2(100*p)}%, var(--surface))`,border:'1px solid var(--line)'}}>{p>=.3?'•':''}</td>)}</tr>)}</tbody></table></div>
 </Widget>;
}
