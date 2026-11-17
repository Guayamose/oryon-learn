import {useMemo,useState} from 'react';
import {Widget,Slider,Segmented,Readout,Plot,PointMark,Curve,Legend} from '@/widgets/kit';
import {cloud,ellipse} from './cloud';
export default function EnsembleCloud(){
 const [obs,setObs]=useState(1),[noise,setNoise]=useState(.7),[mode,setMode]=useState('etkf');
 const d=useMemo(()=>cloud(obs,noise),[obs,noise]),points=mode==='etkf'?d.etkf:d.stochastic,P=mode==='etkf'?d.etkfP:d.stochasticP;
 const m:[number,number]=[points.reduce((s,p)=>s+p[0],0)/points.length,points.reduce((s,p)=>s+p[1],0)/points.length];
 return <Widget layout="bottom" hint="Compara dos actualizaciones y la referencia por integración de la densidad no lineal." onReset={()=>{setObs(1);setNoise(.7);setMode('etkf');}} controls={<><Segmented label="Actualización" value={mode} onChange={setMode} options={[{value:'etkf',label:'ETKF'},{value:'enkf',label:'EnKF estocástico'}]}/><Slider label="Observación de x" value={obs} min={-2} max={2} step={.1} onChange={setObs}/><Slider label="Desviación de observación" value={noise} min={.3} max={1.5} step={.1} onChange={setNoise}/></>} readouts={<><Readout label="Media x del conjunto" value={m[0].toFixed(3)}/><Readout label="Media x por cuadratura" value={d.grid[0].toFixed(3)}/><Readout label="Varianza x del conjunto" value={P[0].toFixed(3)}/></>}>
 <div style={{maxWidth:520,margin:'auto'}}><Plot x={[-5,5]} y={[-4,4]} height={330} grid="major" axes ariaLabel="Nubes anterior y posterior y elipse de cuadratura"><Curve points={ellipse(d.grid,d.gridP)} color="var(--viz-5)" dashed width={2}/>{d.prior.map((p,i)=><PointMark key={'b'+i} at={p} color="var(--ink-3)" r={2}/>)}{points.map((p,i)=><PointMark key={'a'+i} at={p} color="var(--viz-1)" r={3}/>)}<Curve points={ellipse(m,P)} color="var(--viz-1)" width={2}/></Plot></div>
 <Legend items={[{label:'pronóstico',color:'var(--ink-3)',kind:'dot'},{label:'análisis',color:'var(--viz-1)',kind:'dot'},{label:'covarianza del conjunto',color:'var(--viz-1)',kind:'line'},{label:'momentos por cuadratura',color:'var(--viz-5)',kind:'dash'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>60 miembros con semilla 71: (x,y) normales independientes se transforman a (x+0.35(y²−1), 0.8y). Se observa la primera coordenada con ruido gaussiano. La cuadratura en una malla finita de [−5,5]² integra la densidad transformada y la verosimilitud; sus elipses resumen momentos, no garantizan cobertura gaussiana.</p>
 </Widget>;
}
