import { useState } from 'react';
import { Widget, Segmented, LineChart, Readout, num } from '@/widgets/kit';
import observed from './scale_100ep.json';

/** Medias de tres ejecuciones por configuración, incluida la predicción de la media. */
export default function SymmetryScaling({locale = 'es'}: {locale?: 'es' | 'en'} = {}){
  const en = locale === 'en';
  const [width,setWidth]=useState('16'),[axis,setAxis]=useState<'data'|'compute'>('data');
  // Multiplicaciones y sumas de las capas lineales y atenciones del forward.
  // No incluye backward, activaciones, softmax, QR ni coste de memoria.
  const cost=(model:string)=>{
    const w=Number(width),n=21;
    return model==='egnn'?(6*w*w+2*w)*n*n*2+6*w*w*n*2+(2*w*w+2*w)*n*n*2+(2*w*w+2*w)
      :6*w*n+(16*w*w*n+4*n*n*w)*2+(2*w*w+2*w);
  };
  const x=(n:number,model:string)=>axis==='data'?n:observed.epochs*n*cost(model)/1e9;
  const points=(model:string)=>observed.results.filter(r=>r.width===Number(width)&&r.model===model).map(r=>[x(r.data,model),r.mae] as [number,number]);
  const band=(model:string)=>observed.results.filter(r=>r.width===Number(width)&&r.model===model).map(r=>[x(r.data,model),r.min_mae,r.max_mae] as [number,number,number]);
  const series=[{name:'EGNN',color:'var(--viz-1)',points:points('egnn'),band:band('egnn')},
    {name:(en ? 'Augmented transformer' : 'Transformer aumentado'),color:'var(--viz-2)',points:points('transformer'),band:band('transformer')},
    ...(axis==='data'?[{name:(en ? 'Training mean' : 'Media de entrenamiento'),color:'var(--ink-2)',dashed:true,points:observed.mean_predictor_mae.map(r=>[r.data,r.mae] as [number,number])}]:[])];
  const result=observed.results.find(r=>r.width===Number(width)&&r.data===1000&&r.model==='transformer')!;
  const fit=(model:string)=>{
    const p=points(model).map(([a,b])=>[Math.log(a),Math.log(b)]);
    const mx=p.reduce((s,v)=>s+v[0],0)/p.length,my=p.reduce((s,v)=>s+v[1],0)/p.length;
    const slope=p.reduce((s,v)=>s+(v[0]-mx)*(v[1]-my),0)/p.reduce((s,v)=>s+(v[0]-mx)**2,0);
    return {slope,intercept:my-slope*mx};
  };
  const a=fit('egnn'),b=fit('transformer');
  const logCross=(b.intercept-a.intercept)/(a.slope-b.slope)/Math.LN10;
  const values=series.flatMap(s=>[...s.points.map(p=>p[1]),...(s.band?.flatMap(p=>[p[1],p[2]])??[])]);
  const min=Math.min(...values), max=Math.max(...values), pad=Math.max((max-min)*0.15,0.005);
  const maxX=Math.max(x(1000,'egnn'),x(1000,'transformer'));
  return <Widget locale={locale} layout="bottom" hint={en ? 'Change width and axis. Three points do not support a reliable extrapolation.' : (en ? 'Change width and axis. Three points do not support a reliable extrapolation.' : 'Cambia anchura y eje. Tres puntos no sostienen una extrapolación fiable.')} onReset={()=>{setWidth('16');setAxis('data');}}
    controls={<><Segmented label={en ? 'Width' : (en ? 'Width' : 'Anchura')} value={width} onChange={setWidth} options={[{value:'16',label:'16'},{value:'32',label:'32'}]}/>
      <Segmented label={en ? 'Horizontal axis' : (en ? 'Horizontal axis' : 'Eje horizontal')} value={axis} onChange={setAxis} options={[{value:'data',label:(en ? 'Data' : 'Datos')},{value:'compute',label:(en ? 'Estimated operations' : 'Operaciones estimadas')}]}/></>}
    readouts={<><Readout label={en ? 'Transformer MAE on 1000 examples: range across 3 seeds' : (en ? 'Transformer MAE on 1000 examples: range across 3 seeds' : 'MAE transformer en 1000 datos: rango de 3 semillas')} value={`${num(result.min_mae,3)}–${num(result.max_mae,3)} kcal/mol`}/>
      <Readout label={en ? 'Mean transformer change under rotation, 1000 examples' : (en ? 'Mean transformer change under rotation, 1000 examples' : 'Diferencia media por giro del transformer, 1000 datos')} value={`${num(result.rotation_delta,3)} kcal/mol`}/>
      <Readout label={en ? 'EGNN log-log slope' : (en ? 'EGNN log-log slope' : 'Pendiente log-log EGNN')} value={num(a.slope,3)}/><Readout label={en ? 'Transformer log-log slope' : (en ? 'Transformer log-log slope' : 'Pendiente log-log transformer')} value={num(b.slope,3)}/>
      <Readout label={en ? 'log₁₀ of fitted crossover' : (en ? 'log₁₀ of fitted crossover' : 'log₁₀ del cruce ajustado')} value={Number.isFinite(logCross)?num(logCross,2):(en ? 'undefined' : 'indeterminado')}/></>}>
    <LineChart series={series} x={{label:axis==='data'?(en ? 'Examples' : 'Ejemplos'):(en ? 'Forward operations (billions)' : 'Operaciones de forward (miles de millones)'),domain:axis==='data'?[100,1000]:[0,maxX*1.05]}}
      y={{domain:[min-pad,max+pad],format:(v:number)=>num(v,3)}} height={280}/>
  </Widget>;
}
