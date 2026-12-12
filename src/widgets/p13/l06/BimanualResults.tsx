import { useState } from 'react';
import { Widget, Select, Slider, Readout, Plot, Curve, PointMark, Legend, pct } from '@/widgets/kit';
import rows from './bimanual_results.json';

/** Solo se muestran evaluaciones completas; un punto ausente sigue pendiente. */
export default function BimanualResults({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [task,setTask]=useState('transferencia');
  const [mode,setMode]=useState('open');
  const [index,setIndex]=useState(0);
  const [scale,setScale]=useState('full');
  const chunks=[20,50,100];
  const selected=rows.filter(r=>r.task===task && r.mode===mode && r.chunk===chunks[index]);
  const series=[0,1].map(seed=>({seed,name:`${en ? 'Training' : 'Entrenamiento'} ${seed}`,color:`var(--viz-${seed+1})`,
    points:rows.filter(r=>r.task===task && r.mode===mode && r.training_seed===seed)
      .sort((a,b)=>a.chunk-b.chunk).map(r=>[r.chunk,100*r.successes/r.episodes] as [number,number])
  })).filter(s=>s.points.length>0);
  return <Widget layout="bottom" hint={scale==='detail'?(en ? 'Detail to 20%: higher values are outside the scale. Each point is one network and 100 scenes.' : 'Detalle hasta 20 %: los valores mayores quedan fuera de escala. Cada punto es una red y 100 escenas.'):(en ? 'Each point is one trained network and 100 scenes; lines only join observed values.' : 'Cada punto es una red entrenada y 100 escenas; las líneas solo unen valores observados.')} onReset={()=>{setTask('transferencia');setMode('open');setIndex(0);setScale('full');}}
    controls={<><Select label={en ? 'Task' : 'Tarea'} value={task} onChange={setTask} options={[{value:'transferencia',label:en ? 'Transfer' : 'Transferencia'},{value:'insercion',label:en ? 'Insertion' : 'Inserción'}]} />
      <Select label={en ? 'Execution' : 'Ejecución'} value={mode} onChange={setMode} options={[{value:'open',label:en ? 'Full chunk' : 'Fragmento completo'},{value:'ensemble',label:en ? 'Temporal ensemble' : 'Ensamblado temporal'}]} />
      <Slider label={en ? 'Chunk length' : 'Longitud del fragmento'} value={index} min={0} max={2} step={1} onChange={setIndex} format={v=>String(chunks[v] ?? chunks[0])} />
      <Select label={en ? 'Vertical scale' : 'Escala vertical'} value={scale} onChange={setScale} options={[{value:'full',label:en ? '0 to 100%' : '0 a 100 %'},{value:'detail',label:en ? 'Detail: 0 to 20%' : 'Detalle: 0 a 20 %'}]} /></>}
    readouts={<>{selected.length<2 && <Readout label={en ? 'Seeds not yet evaluated' : 'Semillas aún sin evaluar'} value={[0,1].filter(s=>!selected.some(r=>r.training_seed===s)).join(', ')} />}
      {selected.map(r=><Readout key={r.training_seed} label={`${en ? 'Seed' : 'Semilla'} ${r.training_seed} (Wilson 95 %)`} value={`${r.successes}/${r.episodes}: ${pct(r.successes/r.episodes)} [${pct(r.wilson95[0])}, ${pct(r.wilson95[1])}]`} />)}</>}>
    <Legend items={series.map(s=>({label:s.name,color:s.color,kind:s.seed===0?'line' as const:'dash' as const}))} />
    <Plot x={[10,110]} y={[0,scale==='detail'?20:100]} equal={false} height={280} margin={{left:48,right:14,top:16,bottom:30}} grid="major" xStep={20} yStep={scale==='detail'?5:20} yLabel={en ? 'Success (%)' : 'Éxito (%)'} ariaLabel={en ? 'Observed success by chunk size and seed' : 'Éxito observado por tamaño de fragmento y semilla'}>
      {series.map(s=><Curve key={s.name} points={s.points} color={s.color} dashed={s.seed===1} />)}
      {series.flatMap(s=>s.points.map(([x,y])=><PointMark key={`${s.name}-${x}`} at={[x,y]} color={s.color} hollow={s.seed===1} r={x===chunks[index]?5:3} />))}
    </Plot>
    <div style={{textAlign:'center',fontSize:'0.8rem',color:'var(--ink-2)'}}>{en ? 'Actions per chunk' : 'Acciones por fragmento'}</div>
  </Widget>;
}
