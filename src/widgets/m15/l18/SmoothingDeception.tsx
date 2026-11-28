import { useEffect, useState } from 'react';
import { LineChart, Readout, Segmented, Slider, Widget, num, type Series } from '@/widgets/kit';
import experiment from './smoothing_prototype.json';

type Scale = 'linear' | 'log';
type View = 'both' | 'smooth';
function ema(values:number[], beta:number) {
  const out=[values[0]];
  for(let i=1;i<values.length;i++) out.push(beta*out[i-1]+(1-beta)*values[i]);
  return out;
}

/** Modelo sintético explícito para mostrar la pérdida de detalle de una EMA. */
export default function SmoothingDeception({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [beta,setBeta]=useState(0.9);
  const [scale,setScale]=useState<Scale>('linear');
  const [view,setView]=useState<View>('both');
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const raw=experiment.raw, smooth=ema(raw,beta), peak=experiment.peak_step;
  const series:Series[]=[
    ...(view==='both'?[{name:en ? 'Raw loss' : 'Pérdida cruda',color:'var(--viz-1)',points:raw.map((v,i)=>[i,v] as [number,number])}]:[]),
    {name:en ? 'Exponential average' : 'Media exponencial',color:'var(--viz-2)',points:smooth.map((v,i)=>[i,v] as [number,number])},
  ];
  return <Widget layout="bottom" hint={en ? 'Increase β, hide the raw curve, and change scale; compare the spike change.' : 'Aumenta β, oculta la curva cruda y cambia la escala; compara la variación en el pico.'} onReset={()=>{setBeta(0.9);setScale('linear');setView('both');}}
    controls={<><Slider label={en ? 'Smoothing β' : 'Suavizado β'} value={beta} min={0} max={0.98} step={0.01} onChange={setBeta} format={v=>num(v,2)}/><Segmented<Scale> label={en ? 'Vertical scale' : 'Escala vertical'} value={scale} onChange={setScale} options={[{value:'linear',label:en ? 'Linear' : 'Lineal'},{value:'log',label:en ? 'Logarithmic' : 'Logarítmica'}]}/><Segmented<View> label={en ? 'Visible curves' : 'Curvas visibles'} value={view} onChange={setView} options={[{value:'both',label:en ? 'Both' : 'Ambas'},{value:'smooth',label:en ? 'Smoothed only' : 'Solo suavizada'}]}/></>}
    readouts={<><Readout label={en ? 'Raw jump at step 75' : 'Salto crudo en el paso 75'} value={num(raw[peak]-raw[peak-1],4)}/><Readout label={en ? 'Smoothed jump at step 75' : 'Salto suavizado en el paso 75'} value={num(smooth[peak]-smooth[peak-1],4)} emphasis/><Readout label={en ? 'Raw loss at step 200' : 'Pérdida cruda en paso 200'} value={num(raw[200],4)}/></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? 'Reproducible synthetic curve with a spike added at step 75, marked by the vertical line. The causal EMA starts with the first value and then uses sₜ=βsₜ₋₁+(1−β)yₜ; β=0 shows the raw series.' : 'Curva sintética reproducible con un pico añadido en el paso 75, marcado por la línea vertical. La EMA causal se inicia con el primer valor y después usa sₜ=βsₜ₋₁+(1−β)yₜ; β=0 muestra la serie cruda.'}</p>
    {ready?<LineChart series={series} x={{label:en ? 'Step' : 'Paso',domain:[0,200]}} y={{label:en ? 'Loss' : 'Pérdida',domain:scale==='log'?[0.005,2]:[0,2],log:scale==='log'}} marker={75} endDots={false} height={280}/>:<div role="status" style={{height:280}}>{en ? 'Preparing chart…' : 'Preparando la gráfica…'}</div>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? 'Data: 0.04+exp(−step/35), normal noise with deviation 0.012 and seed 1818; clipped to 0.005 with 0.8 added at step 75. Logarithmic scale only changes representation and requires positive values. Comparing increments helps detect how much smoothing hides; it does not replace inspecting the unsmoothed signal.' : 'Datos: 0,04+exp(−paso/35), ruido normal de desviación 0,012 y semilla 1818; se recorta a 0,005 y se añade 0,8 en el paso 75. La escala logarítmica solo cambia la representación y requiere valores positivos. Comparar incrementos ayuda a detectar cuánto oculta el suavizado; no sustituye inspeccionar la señal sin suavizar.'}</p>
  </Widget>;
}
