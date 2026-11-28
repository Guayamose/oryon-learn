import type { Locale } from '@/lib/i18n';
import { useRef, useState, type ChangeEvent } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, Button, num, r2 } from '@/widgets/kit';
import { observed } from './observed';

type Loss = {kind:'loss';step:number;counts:number[];bands:(number|null)[]};
type Fid = {kind:'fid';step:number;live:{fid:number;grid:string};ema:{fid:number;grid:string}};
type Log = {schema:string;config:{mode:string;diffusion_steps?:number};records:(Loss|Fid)[];selected_step?:number};
type Mode = 'loss'|'fid'|'samples';
const bandColors=['var(--viz-1)','var(--viz-3)','var(--viz-5)','var(--viz-7)'];
const variantColors={live:'var(--viz-2)',ema:'var(--viz-1)'};
const validNum=(v:unknown):v is number => typeof v==='number' && Number.isFinite(v);
const LESSON_SOURCE={es:'ejecución corta real de la lección (smoke, 20 actualizaciones)',en:'recorded short run from the lesson (smoke, 20 updates)'};

function validate(data:unknown,en:boolean): Log {
  if (!data || typeof data!=='object') throw Error((en ? "Invalid file." : 'Archivo inválido.'));
  const obj=data as Record<string,unknown>;
  if (obj.schema!=='p07-ddpm-v1'||!Array.isArray(obj.records)||!obj.config || typeof obj.config!=='object')
    throw Error((en ? "The file does not use this lab's format." : 'El archivo no usa el formato del laboratorio.'));
  if (!['smoke','full'].includes(String((obj.config as Record<string,unknown>).mode)))
    throw Error((en ? "Invalid log mode." : 'El modo del registro no es válido.'));
  for (const item of obj.records) {
    if (!item || typeof item!=='object' || !validNum(item.step) || !Number.isInteger(item.step) || item.step<0)
      throw Error((en ? "Invalid training step in the log." : 'Paso inválido en el registro.'));
    if (item.kind==='loss') {
      if (!Array.isArray(item.bands)||item.bands.length!==4||
          item.bands.some((v:unknown)=>v!==null && (!validNum(v)||v<0)) ||
          !Array.isArray(item.counts)||item.counts.length!==4||
          item.counts.some((v:unknown)=>!validNum(v)||!Number.isInteger(v)||v<0))
        throw Error((en ? "Invalid loss bands." : 'Bandas de pérdida inválidas.'));
    } else if (item.kind==='fid') {
      for (const key of ['live','ema']) {
        const value=item[key];
        if (!value||!validNum(value.fid)||value.fid<0||typeof value.grid!=='string'||
            !value.grid.startsWith('data:image/png;base64,'))
          throw Error((en ? "Invalid evaluation data or images." : 'Datos de evaluación o imágenes inválidos.'));
      }
    } else throw Error((en ? "Unknown log record type." : 'Tipo de registro desconocido.'));
  }
  return data as Log;
}

function Axes({label,maxValue,maxStep,locale}:{label:string;maxValue:number;maxStep:number;locale:Locale}) {
  const en=locale==='en';
  return <>
    {[0.5,1].map(f=><line key={f} x1="50" x2="420" y1={r2(250-210*f)} y2={r2(250-210*f)} stroke="var(--ink-3, var(--ink-2))" opacity="0.25" />)}
    <line x1="50" y1="250" x2="420" y2="250" stroke="var(--ink-2)" opacity="0.7" />
    <line x1="50" y1="25" x2="50" y2="250" stroke="var(--ink-2)" opacity="0.7" />
    <text x="50" y="17" fill="var(--ink-2)" fontSize="13">{label}</text>
    {[0,0.5,1].map(f=><text key={f} x="44" y={r2(254-210*f)} textAnchor="end" fill="var(--ink-2)" fontSize="12">{num(maxValue*1.1*f,2)}</text>)}
    <text x="50" y="270" textAnchor="middle" fill="var(--ink-2)" fontSize="13">0</text>
    <text x="410" y="270" textAnchor="middle" fill="var(--ink-2)" fontSize="13">{maxStep.toLocaleString(en ? 'en-US' : 'es-ES')}</text>
    <text x="235" y="292" textAnchor="middle" fill="var(--ink-2)" fontSize="13">{en ? 'Updates' : 'Actualizaciones'}</text>
  </>;
}

export default function TrainingPanel({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [log,setLog]=useState<Log>(observed as Log);
  const [mode,setMode]=useState<Mode>('loss');
  const [snapshot,setSnapshot]=useState(0);
  const [source,setSource]=useState(LESSON_SOURCE[locale]);
  const [error,setError]=useState('');
  const input=useRef<HTMLInputElement>(null);
  const losses=log.records.filter((r):r is Loss=>r.kind==='loss').sort((a,b)=>a.step-b.step);
  const fids=log.records.filter((r):r is Fid=>r.kind==='fid').sort((a,b)=>a.step-b.step);
  const current=fids[Math.min(snapshot,Math.max(0,fids.length-1))];
  const T=log.config.diffusion_steps ?? 1000;
  async function load(event:ChangeEvent<HTMLInputElement>) {
    const file=event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size>8_000_000) throw Error((en ? "The log exceeds the viewer's 8 MB limit." : 'El registro supera el límite del visor (8 MB).'));
      setLog(validate(JSON.parse(await file.text()),en));
      setSnapshot(0);setSource(file.name);setError('');
    } catch(e) {setError(e instanceof Error?e.message:(en ? "Could not read the log." : 'No se pudo leer el registro.'));}
    event.target.value='';
  }
  const chartRows=mode==='loss' ? losses : fids;
  const maxStep=Math.max(1,...chartRows.map(r=>r.step));
  const maxValue=Math.max(1e-9,...(mode==='loss'
    ? losses.flatMap(r=>r.bands.filter((v):v is number=>v!==null))
    : fids.flatMap(r=>[r.live.fid,r.ema.fid])));
  const px=(step:number)=>50+360*step/maxStep;
  const py=(value:number)=>250-210*value/(maxValue*1.1);
  const lastCounts=losses.length ? losses[losses.length-1].counts : [0,0,0,0];
  const selected=log.selected_step;
  return <Widget locale={locale} hint={en ? "See which noise band is most difficult. With a full log, compare FID and samples for EMA and current weights." : "Observa qué banda de ruido es más difícil; con tu registro completo, compara el FID y las muestras de EMA y pesos actuales."}
    onReset={()=>{setLog(observed as Log);setMode('loss');setSnapshot(0);setSource(LESSON_SOURCE[locale]);setError('');}}
    controls={<>
      <input ref={input} type="file" accept=".json,application/json" onChange={load} style={{display:'none'}} aria-label={en ? 'Load training events file' : 'Cargar el registro del entrenamiento'} />
      <Button variant="primary" onClick={()=>input.current?.click()}>{en ? 'Load events.json' : 'Cargar events.json'}</Button>
      <Segmented label={en ? "View" : "Vista"} value={mode} onChange={setMode} options={[
        {value:'loss',label:(en ? "Loss" : 'Pérdida')}, {value:'fid',label:'FID'}, {value:'samples',label:(en ? "Samples" : 'Muestras')}]} />
      {mode==='samples' && fids.length>1 &&
        <Slider label={en ? "Evaluation" : "Evaluación"} min={0} max={fids.length-1} step={1} value={Math.min(snapshot,fids.length-1)}
          onChange={setSnapshot} format={v=>(en ? "step " : 'paso ')+fids[v].step.toLocaleString(en ? 'en-US' : 'es-ES')} />}
    </>}
    readouts={<>
      <Readout label={en ? "Log" : "Registro"} value={log.config.mode==='smoke'?(en ? "Short (smoke)" : 'Corto (smoke)'):(en ? "Full" : 'Completo')} />
      <Readout label={en ? "Last step" : "Último paso"} value={Math.max(0,...log.records.map(r=>r.step)).toLocaleString(en ? 'en-US' : 'es-ES')} />
      <Readout label={en ? "FID evaluations" : "Evaluaciones FID"} value={String(fids.length)} />
      <Readout label={en ? "Selected (EMA FID)" : "Seleccionado (FID EMA)"} value={selected!==undefined && fids.length ? (en ? "step " : 'paso ')+selected.toLocaleString(en ? 'en-US' : 'es-ES') : (en ? "none" : 'ninguno')} />
    </>}>
    {error && <Callout tone="warn">{error}</Callout>}
    {mode==='loss' && losses.length>0 && <svg viewBox="0 0 450 300" role="img" aria-label={en ? "Loss by noise band" : "Pérdida por bandas de ruido"} style={{width:'100%',maxHeight:300}}>
      <Axes locale={locale} label={en ? "Mean loss (noise MSE)" : "Pérdida media (MSE del ruido)"} maxValue={maxValue} maxStep={maxStep} />
      {[0,1,2,3].map(band=><g key={band} fill={bandColors[band]} stroke={bandColors[band]}>
        <polyline fill="none" strokeWidth="2" points={losses.filter(r=>r.bands[band]!==null).map(r=>r2(px(r.step))+','+r2(py(r.bands[band] as number))).join(' ')} />
        {losses.filter(r=>r.bands[band]!==null).map(r=><circle key={r.step} cx={r2(px(r.step))} cy={r2(py(r.bands[band] as number))} r="3" />)}
      </g>)}
    </svg>}
    {mode==='fid' && fids.length>0 && <svg viewBox="0 0 450 300" role="img" aria-label={en ? "FID for current and EMA weights" : "FID de pesos actuales y EMA"} style={{width:'100%',maxHeight:300}}>
      <Axes locale={locale} label="FID-10k" maxValue={maxValue} maxStep={maxStep} />
      {selected!==undefined && <line x1={r2(px(selected))} x2={r2(px(selected))} y1="25" y2="250" stroke="var(--ink-2)" strokeDasharray="4 4" opacity="0.6" />}
      {(['live','ema'] as const).map(key=><g key={key} fill={variantColors[key]} stroke={variantColors[key]}>
        <polyline fill="none" strokeWidth="2" points={fids.map(r=>r2(px(r.step))+','+r2(py(r[key].fid))).join(' ')} />
        {fids.map(r=><circle key={r.step} cx={r2(px(r.step))} cy={r2(py(r[key].fid))} r="3.5" />)}
      </g>)}
    </svg>}
    {mode==='samples' && current && <div style={{display:'grid',gridTemplateColumns:'repeat(2, minmax(0, 1fr))',gap:'var(--space-4, 16px)',justifyItems:'center'}}>
      {(['live','ema'] as const).map(key=><div key={key} style={{textAlign:'center',minWidth:0}}>
        <div style={{fontSize:'var(--text-sm)',marginBottom:6}}><span style={{color:variantColors[key]}}>●</span> {key==='live'?(en ? "Current weights" : 'Pesos actuales'):'EMA'}, FID {num(current[key].fid,2)}</div>
        <img src={current[key].grid} alt={(key==='live'?(en ? "Current weights" : 'Pesos actuales'):'EMA')+(en ? ", 16 samples at step " : ', 16 muestras en el paso ')+current.step} width="192" height="192" style={{imageRendering:'pixelated',maxWidth:'100%',height:'auto'}} />
      </div>)}
    </div>}
    {mode==='loss' && losses.length===0 &&
      <Callout>{en ? 'The loaded log contains no loss blocks.' : 'El registro cargado no contiene bloques de pérdida.'}</Callout>}
    {mode!=='loss' && fids.length===0 &&
      <Callout>{en ? 'The short run calculates no FID and generates no samples. After your full training run, load its events.json to see FID-10k for the current and EMA weights at steps 50,000, 100,000, 150,000 and 200,000, with the first 16 samples from each variant generated using the same noise.' : 'La ejecución corta no calcula FID ni genera muestras. Cuando termine tu entrenamiento completo, carga su events.json: verás el FID-10k de los pesos actuales y de la EMA en los pasos 50.000, 100.000, 150.000 y 200.000, con las 16 primeras muestras de cada variante generadas con los mismos ruidos.'}</Callout>}
    {mode==='loss' && losses.length>0 && <Legend items={[0,1,2,3].map(i=>({
      label:(en ? `Band ${i+1}: t from ${i*T/4+1} to ${(i+1)*T/4} (n = ${lastCounts[i]})` : `Banda ${i+1}: t de ${i*T/4+1} a ${(i+1)*T/4} (n = ${lastCounts[i]})`), color:bandColors[i]}))} />}
    {mode==='fid' && fids.length>0 && <Legend items={[
      {label:(en ? "Current weights" : 'Pesos actuales'),color:variantColors.live},{label:'EMA',color:variantColors.ema},
      ...(selected!==undefined?[{label:(en ? "Selected" : 'Seleccionado'),color:'var(--ink-2)',kind:'dash' as const}]:[])]} />}
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)',margin:'var(--space-3, 12px) 0 0'}}>{en ? 'Source' : 'Fuente'}: {source}. {mode==='loss'
      ? (en ? "n is the number of examples in each band in the last recorded block." : 'n es el número de ejemplos de cada banda en el último bloque registrado.')
      : (en ? "Both variants use the same initial noise." : 'Mismos ruidos iniciales para las dos variantes.')}</p>
  </Widget>;
}
