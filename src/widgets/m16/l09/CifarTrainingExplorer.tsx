import { useState } from 'react';
import { LineChart, Readout, Segmented, Select, Slider, Widget, num, pct } from '@/widgets/kit';
import { experiments } from '@/widgets/m16/l09/cifar-results';

type Family = 'plana' | 'residual';
type Metric = 'train_probe' | 'test_exploratory';
type Depth = '20' | '32' | '44' | '56' | '110';
type Seed = '16091' | '16092' | '16093';
type Ablation = '0' | '1' | '2' | '3' | '4';

export default function CifarTrainingExplorer() {
  const [depth,setDepth]=useState<Depth>('20'), [seed,setSeed]=useState<Seed>('16091');
  const [family,setFamily]=useState<Family>('residual'), [metric,setMetric]=useState<Metric>('train_probe');
  const [checkpoint,setCheckpoint]=useState(0);
  const [ablation,setAblation]=useState<Ablation>('0');
  const selected=experiments.filter(run=>run.depth===Number(depth)&&run.seed===Number(seed));
  const chosen=selected.find(run=>run.residual===(family==='residual'));
  const item=chosen?.history[Math.min(checkpoint,Math.max(0,(chosen?.history.length??1)-1))];
  const lines=selected.map(run=>({name:run.residual?'Residual':'Plana',color:run.residual?'var(--viz-2)':'var(--viz-1)',points:run.history.flatMap(h=>h[metric]?.error==null?[]:[[h.step,h[metric]!.error!] as [number,number]])})).filter(line=>line.points.length>0);
  const gradients=(item?.block_conv1_gradient_norms ?? []).flatMap((v,i)=>v==null||v<=0?[]:[[i+1,Math.log10(v)] as [number,number]]);
  const reset=()=>{setDepth('20');setSeed('16091');setFamily('residual');setMetric('train_probe');setCheckpoint(0);setAblation('0');};
  return <Widget layout="bottom" hint="Compara curvas medidas y después inspecciona una sonda de gradiente." onReset={reset}
    controls={<><Select<Depth> label="Profundidad CIFAR" value={depth} onChange={v=>{setDepth(v);setSeed('16091');setCheckpoint(0);}} options={(['20','32','44','56','110'] as Depth[]).map(value=>({value,label:`${value} capas`}))}/><Select<Seed> label="Semilla" value={seed} onChange={v=>{setSeed(v);setCheckpoint(0);}} options={(depth==='20'||depth==='56'?['16091','16092','16093']:['16091'] as Seed[]).map(value=>({value:value as Seed,label:value}))}/><Segmented<Metric> label="Curva de error" value={metric} onChange={setMetric} options={[{value:'train_probe',label:'Sonda de entrenamiento'},{value:'test_exploratory',label:'Test exploratorio'}]}/><Segmented<Family> label="Gradientes de" value={family} onChange={v=>{setFamily(v);setCheckpoint(0);}} options={[{value:'plana',label:'Plana'},{value:'residual',label:'Residual'}]}/>{(chosen?.history.length??0)>1?<Slider label="Índice de medición" min={0} max={chosen!.history.length-1} step={1} value={checkpoint} onChange={setCheckpoint}/>:<p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Esta corrida tiene {(chosen?.history.length??0)} medición disponible.</p>}<Select<Ablation> label="Borrado exploratorio" value={ablation} onChange={setAblation} options={[{value:'0',label:'Sin borrar'},{value:'1',label:'Primer bloque elegido'},{value:'2',label:'Bloque elegido intermedio'},{value:'3',label:'Último bloque elegido'},{value:'4',label:'Los tres elegidos'}]}/></>}
    readouts={<><Readout label="Paso de la sonda elegida" value={item?String(item.step):'No disponible'} emphasis/><Readout label="Error de entrenamiento" value={item?.train_probe?.error==null?'No disponible':pct(item.train_probe.error,1)}/><Readout label="Error de test exploratorio" value={item?.test_exploratory?.error==null?'No disponible':pct(item.test_exploratory.error,1)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Ejecución corta real de la celda local: CIFAR-10, 100 pasos, 1000 imágenes de entrenamiento y una sonda fija de 200. Las curvas representan esa ejecución, no el entrenamiento completo del artículo. El test se inspeccionó repetidamente y es exploratorio.</p>
    <div style={{fontSize:'var(--text-sm)',fontWeight:600}}>Error de clasificación durante el ensayo</div>
    {lines.length>0?<LineChart height={220} series={lines} x={{label:'Paso',domain:[0,100]}} y={{domain:[0,1],format:v=>pct(v,0)}}/>:<p>No hay errores finitos registrados para este estado.</p>}
    {lines.length===1&&<p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>La única curva disponible es {lines[0].name.toLowerCase()}; la otra corrida no tiene errores finitos para esta métrica.</p>}
    <div style={{fontSize:'var(--text-sm)',fontWeight:600}}>Logaritmo decimal de la norma del gradiente de los pesos de la primera convolución de cada bloque</div>
    {gradients.length>0?<LineChart height={220} series={[{name:family==='residual'?'Residual':'Plana',points:gradients,color:'var(--viz-3)'}]} x={{label:'Bloque'}} y={{format:v=>num(v,2)}}/>:<p>No hay una medición finita para este estado.</p>}
    {selected.some(run=>run.failure) && <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Una corrida se detuvo por valores no finitos: {selected.filter(run=>run.failure).map(run=>`${run.residual?'residual':'plana'}, paso ${run.failure!.step}: ${run.failure!.reason}`).join('; ')}. Se conservan únicamente las mediciones válidas.</p>}
    <div style={{fontSize:'var(--text-sm)',fontWeight:600}}>Borrado sin reentrenamiento en el mejor checkpoint de validación</div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,180px),1fr))',gap:8}}>{selected.map(run=>{const row=run.test_and_deletion[Number(ablation)];return <div key={run.residual?'residual':'plana'} style={{padding:'0.6rem',border:'1px solid var(--line)',borderRadius:6}}><strong>{run.residual?'Residual':'Plana'}</strong><div>Exactitud: {row?.accuracy==null?'no disponible':pct(row.accuracy,1)}</div><div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Bloques borrados: {row?.deleted_blocks?.length?row.deleted_blocks.join(', '):row?'ninguno':'sin checkpoint válido'}</div></div>;})}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Se miden tres posiciones de bloques que conservan la forma, de una en una y juntas; los índices empiezan en cero. Los resultados usan el mismo test exploratorio y no describen el efecto de eliminar cualquier otro bloque.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>La norma se mide antes de actualizar los pesos del paso indicado; el error se evalúa después. Se omiten las normas cero o no finitas porque no tienen logaritmo finito. Las normas corresponden a parámetros, no al gradiente del estado representado por el modelo escalar anterior. Para 20 y 56 hay tres semillas; las demás profundidades tienen una. La sonda de entrenamiento no cubre todos los ejemplos.</p>
  </Widget>;
}
