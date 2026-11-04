import { useState } from 'react';
import { Legend, Plot, PointMark, Segmented, Widget, num, usePlot, type Vec2 } from '@/widgets/kit';
import data from './empirical-experiment.json';

type Family='empirico'|'red'|'suavizado'|'local';
type Count='20'|'200'|'2000';
type Sigma='0.4'|'0.1'|'0.02';
type RecordData={samples:number[][];median_distance:number};

function TrainingPoints({n}:{n:number}){
  const {sx,sy}=usePlot();
  return <>{data.train.slice(0,n).map((p,i)=><circle key={i} cx={sx(p[0])} cy={sy(p[1])}
    r={n===20?4:n===200?2.3:1.2} fill={n<=200?'none':'var(--ink-2)'}
    stroke={n<=200?'var(--ink-2)':'none'} strokeWidth="1.1" opacity={n>200?.5:.9}/>)}</>;
}

export default function EmpiricalDenoiserCollapse(){
  const [family,setFamily]=useState<Family>('empirico'),[count,setCount]=useState<Count>('20'),[sigma,setSigma]=useState<Sigma>('0.1');
  const empirical=data.empirical as Record<Sigma,RecordData>;
  const models=data.models as Record<Count,RecordData & {test_mse:number}>;
  const n=family==='red'?Number(count):20;
  const chosen=family==='empirico'?empirical[sigma]:family==='red'?models[count]:family==='suavizado'?data.smooth:data.local;
  return <Widget layout="bottom" hint="Compara el límite empírico, controles analíticos y redes entrenadas con distintos conjuntos." onReset={()=>{setFamily('empirico');setCount('20');setSigma('0.1')}}
    controls={<><Segmented label="Denoiser" value={family} onChange={setFamily} options={[{value:'empirico',label:'empírico'},{value:'red',label:'red'},{value:'suavizado',label:'suavizado'},{value:'local',label:'local'}]}/>
      {family==='empirico'&&<Segmented label="σ final" value={sigma} onChange={setSigma} options={[{value:'0.4',label:'0,4'},{value:'0.1',label:'0,1'},{value:'0.02',label:'0,02'}]}/>}
      {family==='red'&&<Segmented label="Puntos de entrenamiento" value={count} onChange={setCount} options={[{value:'20',label:'20'},{value:'200',label:'200'},{value:'2000',label:'2000'}]}/>}</>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>Puntos train</span><br/><strong>{n}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>Muestras</span><br/><strong>{chosen.samples.length}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>Distancia mediana a train</span><br/><strong>{num(chosen.median_distance,4)}</strong></div>
      {family==='red'&&<div><span style={{color:'var(--ink-2)'}}>MSE denoising test</span><br/><strong>{num(models[count].test_mse,4)}</strong></div>}</>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>El conjunto de entrenamiento procede de un anillo 2D. Las muestras azules son salidas realmente calculadas; los puntos grises son los datos usados por el modelo seleccionado.</p>
    <div style={{maxWidth:500,margin:'0 auto'}}><Plot x={[-4.3,4.3]} y={[-4.3,4.3]} equal height={340} xLabel="x₁" yLabel="x₂" ariaLabel="Datos de entrenamiento y muestras de denoisers">
      {n>200&&<TrainingPoints n={n}/>}
      {chosen.samples.map((p,i)=><PointMark key={`s${i}`} at={p as Vec2} color="var(--viz-1)" r={2.4}/>)}
      {n<=200&&<TrainingPoints n={n}/>}
    </Plot></div>
    <Legend items={[{label:'Train',color:'var(--ink-3)'},{label:'Muestras',color:'var(--viz-1)'}]}/>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.7rem 0 0'}}>El caso empírico usa las medias posteriores exactas de 20 puntos y 400 pasos DDIM; sus tres niveles finales son positivos. La malla y el ruido residual impiden concluir que cada salida finita sea una copia exacta. La ley se concentra sobre los datos en el límite de la EDO exacta.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>Las tres redes comparten arquitectura, 1500 actualizaciones, 150 pasos de muestreo y el mismo inicio de la mezcla ruidosa de 20 puntos; ese inicio no tiene por qué ser su marginal terminal exacta. El MSE usa 512 puntos test independientes. Una distancia menor al vecino al aumentar train puede deberse a mayor densidad y no demuestra memorización ni generalización.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>Suavizado usa una mezcla con desviación 0,3; local usa el producto de marginales por coordenada. Son controles analíticos con su propia inicialización coherente, no redes convolucionales. Todos los puntos proceden de <code>export_experiment.py</code> y semillas 2701 a 2721.</p>
  </Widget>;
}
