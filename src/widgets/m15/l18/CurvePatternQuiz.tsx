import { useEffect, useState } from 'react';
import { Button, LineChart, Readout, Segmented, Select, Widget, num, pct, type Series } from '@/widgets/kit';
import experiment from './fashion-clinic-short.json';

type Measurement={loss:number;accuracy:number};
type Row={step:number;train:Measurement;validation:Measurement;clean_validation:Measurement};
type Run={id:string;status:string;history:Row[];steps_completed:number};
type Metric='loss'|'accuracy';
const cases: {id:string;name:string;detail:string}[]=[
  {id:'control',name:'Control',detail:'Aprendizaje con lote barajado, etiquetas originales y validación disjunta en modo eval.'},
  {id:'lr_alto',name:'Tasa excesiva',detail:'SGD usa η=5 en vez de η=0,05. Compara con una tasa menor manteniendo todo lo demás.'},
  {id:'etiquetas_corruptas',name:'Etiquetas de entrenamiento corruptas',detail:'El 40 % de las etiquetas de train se reemplaza por otra clase. La precisión de train se mide frente a las etiquetas observadas.'},
  {id:'fuga_ejemplos',name:'Ejemplos de entrenamiento en validación',detail:'La validación aparente contiene ejemplos de train. La curva de validación limpia usa imágenes disjuntas.'},
  {id:'eval_train',name:'Evaluación en modo train',detail:'En validación se activaron dropout y estadísticas de lote de BN. La evaluación se hizo en una copia para no cambiar el modelo.'},
  {id:'estadisticas_validacion',name:'Estadísticas de validación filtradas',detail:'La validación se normalizó con sus propias estadísticas. Se simula el error de usar estadísticas de test, sin consultar el test oficial. El efecto aquí puede ser casi invisible.'},
  {id:'sin_barajar',name:'Sin barajar, datos ordenados por clase',detail:'Los lotes recorren ejemplos ordenados por clase. Compara con el mismo entrenamiento barajado.'},
];
const runs=experiment.records as Run[];
const order=[3,1,5,2,6,4,0];

/** Casos reales: el diagnóstico causal exige intervención, no solo una forma. */
export default function CurvePatternQuiz({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en = locale === 'en';
  const english: Record<string, {name:string; detail:string}> = {
    control:{name:'Control',detail:'Learning with shuffled batches, original labels, and disjoint validation in eval mode.'},
    lr_alto:{name:'Excessive rate',detail:'SGD uses η=5 instead of η=0.05. Compare a lower rate keeping everything else fixed.'},
    etiquetas_corruptas:{name:'Corrupted training labels',detail:'40% of training labels are replaced with another class. Train accuracy is measured against observed labels.'},
    fuga_ejemplos:{name:'Training examples in validation',detail:'Apparent validation contains train examples. The clean validation curve uses disjoint images.'},
    eval_train:{name:'Evaluation in train mode',detail:'Dropout and BN batch statistics were enabled in validation. Evaluation used a copy to avoid changing the model.'},
    estadisticas_validacion:{name:'Leaked validation statistics',detail:'Validation was normalized using its own statistics. This simulates using test statistics without consulting official test data. The effect here can be nearly invisible.'},
    sin_barajar:{name:'Unshuffled, class-ordered data',detail:'Batches traverse examples ordered by class. Compare with the same shuffled training.'},
  };
  const [index,setIndex]=useState(0);
  const [guess,setGuess]=useState('');
  const [revealed,setRevealed]=useState(false);
  const [metric,setMetric]=useState<Metric>('accuracy');
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const run=runs[order[index]], answer=cases.find(c=>c.id===run.id)!;
  const last=run.history[run.history.length-1];
  const labels=[{key:'train' as const,label:en ? 'Training' : 'Entrenamiento',color:'var(--viz-1)'},{key:'validation' as const,label:en ? 'Shown validation' : 'Validación mostrada',color:'var(--viz-2)'},
    ...(revealed?[{key:'clean_validation' as const,label:en ? 'Disjoint validation in eval' : 'Validación disjunta en eval',color:'var(--viz-3)'}]:[])];
  const series:Series[]=labels.map(item=>({name:item.label,color:item.color,points:run.history.map(row=>[row.step,row[item.key][metric]])}));
  const largest=Math.max(0.01,...series.flatMap(s=>s.points.map(point=>point[1])));
  const next=()=>{setIndex(i=>(i+1)%order.length);setGuess('');setRevealed(false);};
  const fmt=(v:number)=>metric==='accuracy'?pct(v,1):num(v,3);
  return <Widget layout="bottom" hint={en ? 'Choose a hypothesis and reveal the intervention that generated the curve; then compare clean validation.' : 'Elige una hipótesis y revela qué intervención generó la curva; compara después con validación limpia.'} onReset={()=>{setIndex(0);setGuess('');setRevealed(false);setMetric('accuracy');}}
    controls={<><Segmented<Metric> label={en ? 'Metric' : 'Métrica'} value={metric} onChange={setMetric} options={[{value:'accuracy',label:en ? 'Accuracy' : 'Precisión'},{value:'loss',label:en ? 'Loss' : 'Pérdida'}]}/><Select label={en ? 'Hypothesis' : 'Hipótesis'} value={guess} onChange={v=>{setGuess(v);setRevealed(false);}} options={[{value:'',label:en ? 'Choose a hypothesis' : 'Elige una hipótesis'},...cases.map(c=>({value:c.id,label:en ? english[c.id].name : c.name}))]}/><Button onClick={()=>setRevealed(true)} disabled={!guess}>{en ? 'Reveal intervention' : 'Revelar intervención'}</Button><Button onClick={next}>{en ? 'Next case' : 'Siguiente caso'}</Button></>}
    readouts={<><Readout label={en ? 'Case' : 'Caso'} value={`${index+1} ${en ? 'of' : 'de'} ${order.length}`}/><Readout label={en ? 'Last train measurement' : 'Última medida train'} value={fmt(last.train[metric])}/><Readout label={en ? 'Last shown validation measurement' : 'Última medida de validación mostrada'} value={fmt(last.validation[metric])} emphasis/>{revealed&&<Readout label={en ? 'Last disjoint validation' : 'Última validación disjunta'} value={fmt(last.clean_validation[metric])}/>}</>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? 'Curves measured on Fashion-MNIST with a control and six interventions. Classify the case, but the same shape can have several causes and some faults barely alter the curve: check data, modes, and an isolated intervention.' : 'Curvas medidas en Fashion-MNIST con un control y seis intervenciones. Clasifica el caso, pero recuerda que una misma forma puede tener varias causas y algunos fallos casi no alteran la curva: hay que comprobar datos, modos y una intervención aislada.'}</p>
    {ready?<LineChart series={series} x={{label:en ? 'Updates' : 'Actualizaciones',domain:[0,experiment.steps]}} y={{label:metric==='accuracy'?(en ? 'Accuracy' : 'Precisión'):(en ? 'Loss' : 'Pérdida'),domain:metric==='accuracy'?[0,1]:[0,largest*1.05],format:metric==='accuracy'?v=>pct(v,0):undefined}} endDots={false} height={280}/>:<div role="status" style={{height:280}}>{en ? 'Preparing chart…' : 'Preparando la gráfica…'}</div>}
    {revealed&&<p style={{color:'var(--ink)',fontSize:'var(--text-sm)'}}><strong>{guess===answer.id?(en ? 'Matches the intervention' : 'Coincide con la intervención'):(en ? 'The intervention was different' : 'La intervención fue otra')}: {en ? english[answer.id].name : answer.name}.</strong> {en ? english[answer.id].detail : answer.detail}</p>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? 'Short runs, one seed: MLP with BN and dropout, 1024 train examples, 512 validation examples, batch 64, and 160 updates. Initialization and batch indices match except in the unshuffled case. The additional revealed curve uses disjoint validation in eval mode. Official test data are not used.' : 'Ejecuciones cortas, una semilla: MLP con BN y dropout, 1024 ejemplos de train, 512 de validación, lote 64 y 160 actualizaciones. Inicialización e índices de lote iguales salvo el caso sin barajar. La curva adicional tras revelar usa validación disjunta y modo eval. No se usa el test oficial.'}</p>
  </Widget>;
}
