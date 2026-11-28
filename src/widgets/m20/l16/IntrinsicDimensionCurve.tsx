import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect, useState} from 'react';
import {Slider, Widget, num, useNarrow} from '@/widgets/kit';

type Metric = {accuracy:number; correct:number; n:number; loss:number};
type Case = {dimension:number|null; steps:number; validation:Metric; test:Metric};
type Model = {model:string; model_revision:string; cases:Case[]};
type Report = {models:Model[]; dataset:string; dataset_revision:string; quick:boolean; seed:number; projection:string};
const files = import.meta.glob<Report>('./intrinsic-report.json', {eager:true, import:'default'});

function Ready({data,locale='es'}:{data:Report;locale?:Locale}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const narrow = useNarrow();
  const [fraction, setFraction] = useState(.9);
  const [split, setSplit] = useState<'validation'|'test'>('validation');
  const [modelIndex, setModelIndex] = useState(0);
  const model = data.models[modelIndex];
  if (!model) return <p>{""}{tr("El informe no contiene ajustes medidos.")}{""}</p>;
  const full = model.cases.find(c => c.dimension === null);
  const cases = model.cases.filter(c => c.dimension !== null).sort((a,b) => (a.dimension ?? 0) - (b.dimension ?? 0));
  if (!full || !cases.length) return <p>{""}{tr("El informe no contiene ambos tipos de ajuste.")}{""}</p>;
  const threshold = fraction * full.validation.accuracy;
  const selected = full.validation.accuracy > 0 ? cases.find(c => c.validation.accuracy >= threshold) : undefined;
  const xmin = 65, xmax = 570, ymin = 35, ymax = 255;
  const xs = (i:number) => xmin + (cases.length === 1 ? .5 : i / (cases.length - 1)) * (xmax - xmin);
  const ys = (v:number) => ymax - (ymax - ymin) * v;
  const color = 'var(--viz-1)';
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia el umbral y examina los aciertos retenidos; la elección de dimensión usa solo validación.")} onReset={() => {setFraction(.9); setSplit('validation'); setModelIndex(0)}} controls={<>
    <label>{""}{tr("Modelo")}{" "}<select value={modelIndex} onChange={e => setModelIndex(Number(e.target.value))}>{data.models.map((m,i)=><option key={m.model} value={i}>{m.model}</option>)}</select></label>
    <Slider label={tr("Fracción de la exactitud del ajuste completo")} min={.7} max={1} step={.01} value={fraction} onChange={setFraction} format={v => `${num(100*v,0)} %`}/>
    <label>{""}{tr("Mostrar resultados")}{" "}<select value={split} onChange={e => setSplit(e.target.value as 'validation'|'test')}><option value="validation">{""}{tr("Validación para elegir d")}{""}</option><option value="test">{""}{tr("Test reservado")}{""}</option></select></label>
  </>} readouts={<><div><span>{""}{tr("Umbral en validación")}{""}</span><br/><strong>{num(100*threshold,1)} %</strong></div><div><span>{""}{tr("Menor d ensayada que lo alcanza")}{""}</span><br/><strong>{selected ? selected.dimension : tr("Ninguna")}</strong></div></>}>
    <p style={{fontSize:'var(--text-sm)', color:'var(--ink-2)'}}>{""}{tr("Cada punto es un ajuste medido de")}{" "}{model.model}{""}{tr(". La línea discontinua representa la fracción seleccionada de la exactitud del ajuste completo en validación. Elegir d entre estas dimensiones probadas no identifica el mínimo continuo ni garantiza generalización.")}{""}</p>
    <svg viewBox="0 0 620 310" role="img" aria-label={`${en ? "Accuracy on " : "Exactitud en "}${split === 'validation' ? tr("validación") : 'test'}${en ? " versus subspace dimension" : " frente a dimensión del subespacio"}`} style={{width:'100%', maxWidth:620, display:'block', margin:'0 auto'}}>
      {[0,.25,.5,.75,1].map(v=><g key={v}><line x1={xmin} x2={xmax} y1={ys(v)} y2={ys(v)} stroke="var(--line)"/><text x={xmin-9} y={ys(v)+5} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?23:14}>{Math.round(v*100)}</text></g>)}
      <line x1={xmin} x2={xmax} y1={ys(threshold)} y2={ys(threshold)} stroke="var(--viz-3)" strokeWidth="2" strokeDasharray="6 4"/>
      <polyline points={cases.map((c,i)=>`${xs(i)},${ys(c[split].accuracy)}`).join(' ')} fill="none" stroke={color} strokeWidth="2"/>
      {cases.map((c,i)=><g key={c.dimension}><circle cx={xs(i)} cy={ys(c[split].accuracy)} r="5" fill={color} stroke="var(--ink)" strokeWidth="1"/><text x={xs(i)} y="280" textAnchor="middle" fill="var(--ink)" fontSize={narrow?23:15}>{c.dimension}</text></g>)}
      <text x="17" y="150" transform="rotate(-90 17 150)" textAnchor="middle" fill="var(--ink)" fontSize={narrow?23:14}>{""}{tr("Exactitud (%)")}{""}</text>
      <text x="315" y="303" textAnchor="middle" fill="var(--ink)" fontSize={narrow?23:14}>{""}{tr("Dimensiones ensayadas, espaciado ordinal")}{""}</text>
    </svg>
    <p style={{fontSize:'var(--text-xs)', color:'var(--ink-2)'}}>{""}{tr("Ajuste completo: validación")}{" "}{full.validation.correct}/{full.validation.n} {" "}{tr("y test")}{" "}{full.test.correct}/{full.test.n}. {cases.map(c=>`d=${c.dimension}: ${c[split].correct}/${c[split].n}`).join('; ')}{""}{tr(". El test se muestra como comprobación reservada; no se usa para elegir d.")}{""}</p>
    {full.validation.accuracy === 0 && <p style={{fontSize:'var(--text-sm)', color:'var(--ink)'}}>{""}{tr("La exactitud del ajuste completo es cero: el umbral relativo no identifica una dimensión significativa.")}{""}</p>}
    <p style={{fontSize:'var(--text-xs)', color:'var(--ink-2)'}}>{""}{tr("SST-2, revisión")}{" "}{data.dataset_revision}{""}{tr(", clasificación binaria mediante los logits de dos verbalizadores. Semilla")}{" "}{data.seed}, {data.quick?tr("ejecución reducida"):tr("ejecución completa")} {en ? 'with' : 'de'} {full.steps} {" "}{tr("pasos por ajuste. La proyección dispersa fija asigna cada parámetro a una coordenada aleatoria con signo; no se almacena una matriz densa. Los modelos tienen familias, tokenizadores y preentrenamientos distintos: esta comparación no aísla el efecto del tamaño. Una semilla no prueba una tendencia general; el resultado depende de la tarea, del umbral y del presupuesto.")}{""}</p>
  </Widget>;
}
export default function IntrinsicDimensionCurve({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const data = Object.values(files)[0];
  if (!ready) return <p>{""}{tr("Preparando los resultados medidos.")}{""}</p>;
  if (!data) return <p>{""}{tr("El barrido de dimensión intrínseca está pendiente de ejecución y validación.")}{""}</p>;
  return <Ready locale={locale} data={data}/>;
}
