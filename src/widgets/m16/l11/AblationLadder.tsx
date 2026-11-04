import { useState } from 'react';
import { Legend, Readout, Segmented, Toggle, Widget, num, pct, r2 } from '@/widgets/kit';
import data from '@/widgets/m16/l11/speedrun-results.json';

type Arch = 'resnet18' | 'fast';
type Weights = 'raw' | 'ema';
type Views = 'one' | 'flip' | 'six_weighted';
const median = (a:number[]) => {const b=[...a].sort((x,y)=>x-y);return b[Math.floor(b.length/2)];};

export default function SpeedrunAblationLadder() {
  const [arch,setArch]=useState<Arch>('fast'),[white,setWhite]=useState(true),[alternate,setAlternate]=useState(false);
  const [weights,setWeights]=useState<Weights>('raw'),[views,setViews]=useState<Views>('one');
  const baseline=data.runs.filter(r=>r.arch==='resnet18' && r.failure===null);
  const configurations=[{id:'R',arch:'resnet18',white:false,alternate:false},
    {id:'A',arch:'fast',white:false,alternate:false},{id:'B',arch:'fast',white:false,alternate:true},
    {id:'C',arch:'fast',white:true,alternate:false},{id:'D',arch:'fast',white:true,alternate:true}];
  const points=configurations.map(config=>{
    const rows=data.runs.filter(r=>r.arch===config.arch && r.whitening===config.white && r.flip===(config.alternate?'alternante':'aleatorio') && r.failure===null);
    const scores=rows.map(r=>r[weights==='raw'?'valid_raw':'valid_ema']?.[views]).filter((x):x is number=>x!==null&&x!==undefined);
    const ratios=rows.flatMap(r=>{const ref=baseline.find(b=>b.seed===r.seed);return ref?[r.time.train_seconds/ref.time.train_seconds]:[];});
    return {...config,mean:scores.reduce((s,x)=>s+x,0)/scores.length,low:Math.min(...scores),high:Math.max(...scores),ratio:median(ratios),count:scores.length};
  }).filter(p=>p.count>0);
  const selected=points.find(p=>p.arch===arch && (arch==='resnet18'||(p.white===white&&p.alternate===alternate)))!;
  const xmax=Math.max(1.1,...points.map(p=>p.ratio*1.12));
  const sx=(x:number)=>70+440*x/xmax,sy=(y:number)=>245-200*y;
  const reset=()=>{setArch('fast');setWhite(true);setAlternate(false);setWeights('raw');setViews('one');};
  return <Widget layout="bottom" hint="Selecciona técnicas y compara la dispersión entre semillas." onReset={reset}
    controls={<><Segmented<Arch> label="Arquitectura" value={arch} onChange={setArch} options={[{value:'resnet18',label:'ResNet-18'},{value:'fast',label:'CNN compacta'}]}/><Toggle label="Inicialización PCA" checked={white} onChange={setWhite} disabled={arch==='resnet18'}/><Toggle label="Volteo alternante" checked={alternate} onChange={setAlternate} disabled={arch==='resnet18'}/><Segmented<Weights> label="Pesos evaluados" value={weights} onChange={setWeights} options={[{value:'raw',label:'Finales'},{value:'ema',label:'EMA'}]}/><Segmented<Views> label="Vistas de evaluación" value={views} onChange={setViews} options={[{value:'one',label:'Una'},{value:'flip',label:'Dos'},{value:'six_weighted',label:'Seis ponderadas'}]}/></>}
    readouts={<><Readout label="Configuración elegida" value={selected.id} emphasis/><Readout label="Exactitud media de validación" value={pct(selected.mean,1)}/><Readout label="Mínimo a máximo entre semillas" value={`${pct(selected.low,1)} a ${pct(selected.high,1)}`}/><Readout label="Mediana de cocientes de entrenamiento" value={`${num(selected.ratio,2)}× ResNet-18`}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Ensayo real de 100 pasos con cinco semillas por configuración. El eje horizontal muestra la mediana de los cocientes de tiempo de entrenamiento frente a ResNet-18 con la misma semilla; excluye preparación e inferencia. El eje vertical muestra exactitud de validación; las barras son mínimos y máximos, no intervalos de confianza.</p>
    <svg viewBox="0 0 550 290" role="img" aria-label="Exactitud de validación y tiempo relativo por configuración" style={{display:'block',width:'100%',height:'auto',maxHeight:420}}>
      {[0,.25,.5,.75,1].map(v=><g key={v}><line x1="70" x2="510" y1={sy(v)} y2={sy(v)} stroke="var(--line)"/><text x="60" y={sy(v)+6} textAnchor="end" fontSize="19" fill="var(--ink-2)">{pct(v,0)}</text></g>)}
      {points.map(p=><g key={p.id}><title>{`Configuración ${p.id}`}</title><line x1={r2(sx(p.ratio))} x2={r2(sx(p.ratio))} y1={r2(sy(p.low))} y2={r2(sy(p.high))} stroke="var(--ink)" strokeWidth="2"/><circle cx={r2(sx(p.ratio))} cy={r2(sy(p.mean))} r={p.id===selected.id?9:6} fill={p.arch==='fast'?'var(--viz-2)':'var(--viz-1)'} stroke="var(--surface)" strokeWidth="2"/></g>)}
      <text x="510" y="28" textAnchor="end" fontSize="19" fill="var(--ink)">Seleccionada: {selected.id}</text>
      <text x="70" y="267" textAnchor="middle" fontSize="19" fill="var(--ink-2)">0</text><text x={r2(sx(1))} y="267" textAnchor="middle" fontSize="19" fill="var(--ink-2)">1×</text><text x="290" y="287" textAnchor="middle" fontSize="18" fill="var(--ink-2)">Tiempo relativo de entrenamiento</text>
    </svg>
    <Legend items={[{label:'ResNet-18 (R)',color:'var(--viz-1)'},{label:'CNN compacta (A a D)',color:'var(--viz-2)'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Solo se etiqueta el punto seleccionado para evitar solapes. A: sin PCA, volteo aleatorio. B: sin PCA, alternante. C: PCA, aleatorio. D: PCA, alternante. Las comparaciones entre arquitecturas cambian también la receta y el lote; no atribuyas su diferencia a una sola causa. El bucle medido incluye augmentación, controles de gradientes y EMA, pero excluye el cálculo de filtros PCA y la inferencia. Los tiempos bajo carga compartida son orientativos. Los modelos de 100 pasos no están convergidos.</p>
  </Widget>;
}
