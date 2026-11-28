import { useState } from 'react';
import { Legend, Readout, Segmented, Toggle, Widget, num, pct, r2 } from '@/widgets/kit';
import data from '@/widgets/m16/l11/speedrun-results.json';

type Arch = 'resnet18' | 'fast';
type Weights = 'raw' | 'ema';
type Views = 'one' | 'flip' | 'six_weighted';
const median = (a:number[]) => {const b=[...a].sort((x,y)=>x-y);return b[Math.floor(b.length/2)];};

export default function SpeedrunAblationLadder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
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
  return <Widget locale={locale} layout="bottom" hint={tr("Selecciona técnicas y compara la dispersión entre semillas.", "Select techniques and compare variation across seeds.")} onReset={reset}
    controls={<><Segmented<Arch> label={tr("Arquitectura", "Architecture")} value={arch} onChange={setArch} options={[{value:'resnet18',label:'ResNet-18'},{value:'fast',label:tr("CNN compacta", "Compact CNN")}]}/><Toggle label={tr("Inicialización PCA", "PCA initialization")} checked={white} onChange={setWhite} disabled={arch==='resnet18'}/><Toggle label={tr("Volteo alternante", "Alternating flip")} checked={alternate} onChange={setAlternate} disabled={arch==='resnet18'}/><Segmented<Weights> label={tr("Pesos evaluados", "Evaluated weights")} value={weights} onChange={setWeights} options={[{value:'raw',label:tr("Finales", "Final")},{value:'ema',label:'EMA'}]}/><Segmented<Views> label={tr("Vistas de evaluación", "Evaluation views")} value={views} onChange={setViews} options={[{value:'one',label:tr("Una", "One")},{value:'flip',label:tr("Dos", "Two")},{value:'six_weighted',label:tr("Seis ponderadas", "Six weighted")}]}/></>}
    readouts={<><Readout label={tr("Configuración elegida", "Selected configuration")} value={selected.id} emphasis/><Readout label={tr("Exactitud media de validación", "Mean validation accuracy")} value={pct(selected.mean,1)}/><Readout label={tr("Mínimo a máximo entre semillas", "Minimum to maximum across seeds")} value={(locale === 'en' ? `${pct(selected.low,1)} to ${pct(selected.high,1)}` : `${pct(selected.low,1)} a ${pct(selected.high,1)}`)}/><Readout label={tr("Mediana de cocientes de entrenamiento", "Median training-time ratio")} value={`${num(selected.ratio,2)}× ResNet-18`}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Ensayo real de 100 pasos con cinco semillas por configuración. El eje horizontal muestra la mediana de los cocientes de tiempo de entrenamiento frente a ResNet-18 con la misma semilla; excluye preparación e inferencia. El eje vertical muestra exactitud de validación; las barras son mínimos y máximos, no intervalos de confianza.", "Real 100-step trial with five seeds per configuration. The horizontal axis shows the median training-time ratios against ResNet-18 with the same seed; it excludes preparation and inference. The vertical axis shows validation accuracy; bars show minima and maxima, not confidence intervals.")}</p>
    <svg viewBox="0 0 550 290" role="img" aria-label={tr("Exactitud de validación y tiempo relativo por configuración", "Validation accuracy and relative time by configuration")} style={{display:'block',width:'100%',height:'auto',maxHeight:420}}>
      {[0,.25,.5,.75,1].map(v=><g key={v}><line x1="70" x2="510" y1={sy(v)} y2={sy(v)} stroke="var(--line)"/><text x="60" y={sy(v)+6} textAnchor="end" fontSize="19" fill="var(--ink-2)">{pct(v,0)}</text></g>)}
      {points.map(p=><g key={p.id}><title>{(locale === 'en' ? `Configuration ${p.id}` : `Configuración ${p.id}`)}</title><line x1={r2(sx(p.ratio))} x2={r2(sx(p.ratio))} y1={r2(sy(p.low))} y2={r2(sy(p.high))} stroke="var(--ink)" strokeWidth="2"/><circle cx={r2(sx(p.ratio))} cy={r2(sy(p.mean))} r={p.id===selected.id?9:6} fill={p.arch==='fast'?'var(--viz-2)':'var(--viz-1)'} stroke="var(--surface)" strokeWidth="2"/></g>)}
      <text x="510" y="28" textAnchor="end" fontSize="19" fill="var(--ink)">{tr("Seleccionada: ", "Selected: ")}{selected.id}</text>
      <text x="70" y="267" textAnchor="middle" fontSize="19" fill="var(--ink-2)">0</text><text x={r2(sx(1))} y="267" textAnchor="middle" fontSize="19" fill="var(--ink-2)">1×</text><text x="290" y="287" textAnchor="middle" fontSize="18" fill="var(--ink-2)">{tr("Tiempo relativo de entrenamiento", "Relative training time")}</text>
    </svg>
    <Legend items={[{label:'ResNet-18 (R)',color:'var(--viz-1)'},{label:tr("CNN compacta (A a D)", "Compact CNN (A to D)"),color:'var(--viz-2)'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Solo se etiqueta el punto seleccionado para evitar solapes. A: sin PCA, volteo aleatorio. B: sin PCA, alternante. C: PCA, aleatorio. D: PCA, alternante. Las comparaciones entre arquitecturas cambian también la receta y el lote; no atribuyas su diferencia a una sola causa. El bucle medido incluye augmentación, controles de gradientes y EMA, pero excluye el cálculo de filtros PCA y la inferencia. Los tiempos bajo carga compartida son orientativos. Los modelos de 100 pasos no están convergidos.", "Only the selected point is labeled to avoid overlap. A: no PCA, random flip. B: no PCA, alternating flip. C: PCA, random. D: PCA, alternating. Architecture comparisons also change the recipe and batch; do not attribute their difference to a single cause. The measured loop includes augmentation, gradient checks and EMA, but excludes PCA filter calculation and inference. Times under shared load are indicative. The 100-step models have not converged.")}</p>
  </Widget>;
}
