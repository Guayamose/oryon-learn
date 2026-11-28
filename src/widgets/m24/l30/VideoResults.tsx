import {useState} from 'react';
import {Widget,Segmented,Readout,Legend} from '@/widgets/kit';
import measurements from './assets/video-results.json';
type Family='inflated'|'videomae';
export default function VideoResults({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [family,setFamily]=useState<Family>('inflated');const rows=measurements.results.filter(r=>r.family===family);
 const label=family==='inflated'?(english ? 'Factorized ResNet' : 'ResNet factorizado'):'VideoMAE';
 return <Widget hint={english ? "One training run per configuration with 75 paired test videos. Models have different pretraining and resolution." : "Un entrenamiento por configuración, con 75 vídeos de prueba emparejados. Los modelos tienen preentrenamiento y resolución distintos."} onReset={()=>setFamily('inflated')}
 controls={<Segmented label={english ? "Model" : "Modelo"} value={family} onChange={setFamily} options={[{value:'inflated',label:(english ? 'Factorized ResNet' : 'ResNet factorizado')},{value:'videomae',label:'VideoMAE'}]}/>}
 readouts={<>{rows.map(r=><Readout key={r.frames} label={`${r.frames} ${english ? "frames" : "fotogramas"}`} value={`${r.correct}/${r.total}`}/>)}</>}>
 <Legend items={[{label:(english ? 'Test accuracy' : 'Acierto en prueba'),color:'var(--viz-1)',kind:'area'}]}/>
 <svg viewBox="0 0 480 240" role="img" aria-label={`${english ? "Correct" : "Aciertos de"} ${label} ${english ? "by frame count" : "por número de fotogramas"}`} style={{display:'block',width:'100%',height:'auto'}}>
 {[0,25,50,75,100].map(v=><g key={v}><line x1="72" y1={190-v*1.5} x2="460" y2={190-v*1.5} stroke="var(--viz-grid)"/><text x="65" y={194-v*1.5} textAnchor="end" fill="var(--ink-2)" fontSize="14">{v}%</text></g>)}
 {rows.map((r,i)=>{const h=r.correct/r.total*150,x=110+i*110;return <g key={r.frames}><rect x={x} y={190-h} width="64" height={h} fill="var(--viz-1)"/><text x={x+32} y={Math.max(20,183-h)} textAnchor="middle" fill="var(--ink)" fontSize="14">{r.correct}/{r.total}</text><text x={x+32} y="212" textAnchor="middle" fill="var(--ink-2)" fontSize="14">{r.frames} {english ? "frames" : "fot."}</text></g>})}
 </svg><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{english ? "Checkpoint selected with 30 validation clips. Three epochs, one training seed and held-out groups; time accumulates training and evaluation, excluding loading and repeated interrupted work; it is not per-inference latency." : "Se eligió checkpoint con 30 clips de validación. Tres épocas, una semilla de entrenamiento y grupos reservados; el tiempo acumula entrenamiento y evaluación, sin cargas ni trabajo repetido por interrupciones; no es latencia por inferencia."}</p>
 <div style={{padding:'0 1rem 1rem',color:'var(--ink-2)'}}>{rows.map(r=><div key={r.frames}>{r.frames} {english ? "frames: validation" : "fot.: validación"} {r.val_correct}/30 · {english ? "time" : "tiempo"} {Math.round(r.seconds)} s · {english ? "peak reserved" : "pico reservado"} {(r.peak_reserved_bytes/2**30).toFixed(2)} GiB</div>)}</div>
 </Widget>;
}
