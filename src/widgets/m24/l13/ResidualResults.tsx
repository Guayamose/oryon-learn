import {useState} from 'react';
import {Widget,Segmented,Slider,Readout,Legend} from '@/widgets/kit';
type Condition='nominal'|'target';type View='evaluation'|'training';
const data:Record<Condition,{count:number;lo:number;hi:number}[]>={
 nominal:[{count:0,lo:0,hi:.07135},{count:0,lo:0,hi:.07135},{count:11,lo:.12754,hi:.35242}],
 target:[{count:0,lo:0,hi:.07135},{count:0,lo:0,hi:.07135},{count:3,lo:.02061,hi:.16217}],
};
// Trazas reales del entrenamiento sin interrupciones, ventanas de 5000 pasos.
const residual=[{success:0,n:50,norm:.9720332098},{success:0,n:50,norm:1.0774821360},{success:0,n:50,norm:1.3236901985},{success:0,n:50,norm:1.3936465359},{success:0,n:50,norm:1.3924329325},{success:0,n:50,norm:1.4048410764}];
const scratch=[{success:0,n:50},{success:3,n:52},{success:2,n:52},{success:9,n:57},{success:3,n:53},{success:1,n:51}];
const names=['Difusión','Residual','Desde cero'];const colors=['var(--viz-1)','var(--viz-2)','var(--viz-5)'];
const y=(v:number)=>210-v*370;const tx=(i:number)=>58+i*72;const ty=(v:number)=>205-v*750;
export default function ResidualResults({ locale = 'es' }: { locale?: 'es' | 'en' }) {
 const english = locale === 'en';
 const [condition,setCondition]=useState<Condition>('nominal');const [view,setView]=useState<View>('evaluation');const [step,setStep]=useState(30000);
 const rows=data[condition],index=step/5000-1,r=residual[index],q=scratch[index];
 const displayNames=english?['Diffusion','Residual','From scratch']:names;
 return <Widget hint={english ? "One training seed per method. Traces use training episodes; final evaluation uses 50 held-out seeds per condition." : "Una semilla de entrenamiento por método. Las trazas usan episodios de entrenamiento; la evaluación final emplea 50 semillas reservadas por condición."}
 onReset={()=>{setCondition('nominal');setView('evaluation');setStep(30000);}} controls={<>
 <Segmented label={english ? "View" : "Vista"} value={view} onChange={setView} options={[{value:'evaluation',label:(english ? "Evaluation" : "Evaluación")},{value:'training',label:(english ? "Training" : "Entrenamiento")}]}/>
 {view==='evaluation'?<Segmented label={english ? "Condition" : "Condición"} value={condition} onChange={setCondition} options={[{value:'nominal',label:'Nominal'},{value:'target',label:(english ? "Physical change" : "Cambio físico")}]}/>:<Slider label={english ? "Interactions" : "Interacciones"} value={step} min={5000} max={30000} step={5000} onChange={setStep}/>}</>}
 readouts={view==='evaluation'?<><Readout label={english ? "Successes" : "Éxitos"} value={rows.map(row=>row.count+'/50').join(' · ')}/><Readout label={english ? "Training runs per method" : "Entrenamientos por método"} value="1"/></>:<><Readout label={english ? "Residual in training" : "Residual en entrenamiento"} value={`${r.success}/${r.n}`}/><Readout label={english ? "From scratch in training" : "Desde cero en entrenamiento"} value={`${q.success}/${q.n}`}/><Readout label={english ? "Mean correction norm" : "Norma media de corrección"} value={(r.norm*.25).toFixed(3)}/></>}>
 {view==='evaluation'?<><Legend items={[{label:(english ? "successes / 50" : "éxitos / 50"),color:'var(--viz-1)',kind:'area'},{label:(english ? "95% Wilson interval" : "intervalo Wilson 95 %"),color:'var(--ink)',kind:'line'}]}/>
 <svg viewBox="0 0 450 260" role="img" aria-label={english ? "Success rates and intervals by method" : "Tasas de éxito y sus intervalos por método"} style={{display:'block',width:'100%',height:'auto'}}>
 {[0,.1,.2,.3,.4,.5].map(v=><g key={v}><line x1="50" x2="430" y1={y(v)} y2={y(v)} stroke="var(--viz-grid)"/><text x="7" y={y(v)+4} fill="var(--ink-2)" fontSize="12">{Math.round(v*100)} %</text></g>)}
 {rows.map((row,i)=>{const x=100+i*120;return <g key={names[i]}><rect x={x-22} y={y(row.count/50)} width="44" height={210-y(row.count/50)} fill={colors[i]}/><line x1={x} x2={x} y1={y(row.hi)} y2={y(row.lo)} stroke="var(--ink)" strokeWidth="2"/><line x1={x-8} x2={x+8} y1={y(row.hi)} y2={y(row.hi)} stroke="var(--ink)" strokeWidth="2"/><line x1={x-8} x2={x+8} y1={y(row.lo)} y2={y(row.lo)} stroke="var(--ink)" strokeWidth="2"/><text x={x} y="233" textAnchor="middle" fill="var(--ink)" fontSize="12">{displayNames[i]}</text></g>})}
 </svg><p style={{padding:'0 1rem',color:'var(--ink-2)',fontSize:'.85rem'}}>{english ? "The uninterrupted campaign used 30208 interactions and updated steps per method. An earlier repetition with two restarts achieved the same successes but is not an independent seed." : "La campaña sin interrupciones empleó 30208 interacciones y pasos actualizados por método. Una repetición previa con dos reinicios obtuvo los mismos éxitos, pero no constituye una semilla independiente."}</p></>:<>
 <Legend items={[{label:'residual',color:'var(--viz-2)',kind:'line'},{label:(english ? "from scratch" : "desde cero"),color:'var(--viz-5)',kind:'dash'}]}/>
 <svg viewBox="0 0 450 260" role="img" aria-label={english ? "Training success in successive five-thousand-interaction windows" : "Éxito durante entrenamiento en ventanas sucesivas de cinco mil interacciones"} style={{display:'block',width:'100%',height:'auto'}}>
 {[0,.05,.1,.15,.2].map(v=><g key={v}><line x1="52" x2="430" y1={ty(v)} y2={ty(v)} stroke="var(--viz-grid)"/><text x="45" y={ty(v)+4} textAnchor="end" fill="var(--ink-2)" fontSize="12">{Math.round(v*100)} %</text></g>)}
 {[residual,scratch].map((series,j)=><g key={j}><polyline points={series.map((a,i)=>`${tx(i)},${ty(a.success/a.n)}`).join(' ')} fill="none" stroke={j===0?'var(--viz-2)':'var(--viz-5)'} strokeWidth="2" strokeDasharray={j===1?'6 4':undefined}/>{series.map((a,i)=><circle key={i} cx={tx(i)} cy={ty(a.success/a.n)} r={i===index?6:3} fill={j===0?'var(--viz-2)':'var(--viz-5)'}/>)}</g>)}
 {residual.map((_,i)=><text key={i} x={tx(i)} y="225" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{5*(i+1)}k</text>)}
 </svg><p style={{padding:'0 1rem',color:'var(--ink-2)',fontSize:'.85rem'}}>{english ? "Each point summarizes episodes completed in a 5000-interaction window, not held-out evaluations. Norm is the mean clipped residual action multiplied by 0.25 before final clipping when added to the base." : "Cada punto resume episodios finalizados en una ventana de 5000 interacciones, no evaluaciones reservadas. La norma es la media de la acción residual recortada multiplicada por 0.25, antes del recorte final al sumarla a la base."}</p></>}
 </Widget>;
}
