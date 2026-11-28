import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num, r2 } from '@/widgets/kit';
import data from './data.json';

export default function EnsembleFits({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [kind,setKind]=useState<'poly'|'knn'>('poly'), [choice,setChoice]=useState(1), [index,setIndex]=useState(50);
  const value=kind==='poly'?[1,3,5][choice]:[1,5,15][choice];
  const fits=data.fits[`${kind}${value}` as keyof typeof data.fits];
  const stats=useMemo(()=>data.grid.map((_,i)=>{const mean=fits.reduce((a,f)=>a+f[i],0)/fits.length;return {mean,sd:Math.sqrt(fits.reduce((a,f)=>a+(f[i]-mean)**2,0)/fits.length)};}),[fits]);
  const x=(i:number)=>40+5*i, y=(v:number)=>r2(200-v*45);
  const path=(v:number[])=>v.map((a,i)=>`${i?'L':'M'}${x(i)},${y(a)}`).join(' ');
  const upper=stats.map((s,i)=>`${x(i)},${y(s.mean+s.sd)}`).join(' '), lower=[...stats].reverse().map((s,j)=>`${x(100-j)},${y(s.mean-s.sd)}`).join(' ');
  const b=(stats[index].mean-data.truth[index])**2,v=stats[index].sd**2;
  const drag=(e:React.PointerEvent<SVGSVGElement>)=>{if(e.buttons){const r=e.currentTarget.getBoundingClientRect();setIndex(Math.max(0,Math.min(100,Math.round(((e.clientX-r.left)/r.width*580-40)/5))));}};
  return <Widget locale={locale} onReset={()=>{setKind('poly');setChoice(1);setIndex(50);}} hint={tr("Arrastra la línea vertical o usa el deslizador. Las 50 muestras son independientes; la banda es media ± una desviación típica.", "Drag the vertical line or use the slider. The 50 samples are independent; the band is mean ± one standard deviation.")}
    controls={<><Segmented label={tr("Método", "Method")} value={kind} onChange={setKind} options={[{value:'poly',label:tr("Polinomio", "Polynomial")},{value:'knn',label:'k-NN'}]}/><Slider label={kind==='poly'?tr("Grado", "Degree"):tr("Vecinos k", "Neighbors k")} min={0} max={2} step={1} value={choice} onChange={setChoice} format={i=>String(kind==='poly'?[1,3,5][i]:[1,5,15][i])}/><Slider label={tr("Punto de test x₀", "Test point x₀")} min={0} max={100} step={1} value={index} onChange={setIndex} format={i=>num(data.grid[i],2)}/></>}
    readouts={<><Readout label={tr("Sesgo al cuadrado", "Squared bias")} value={num(b,4)}/><Readout label={tr("Varianza de predicciones", "Prediction variance")} value={num(v,4)}/><Readout label={tr("Ruido de test", "Test noise")} value="0.0900"/><Readout label={tr("Suma estimada", "Estimated sum")} value={num(b+v+.09,4)} emphasis/></>}>
    <svg viewBox="0 0 580 400" style={{width:'100%',touchAction:'none'}} role="img" aria-label={tr("Cincuenta predicciones, su media, banda de desviación y función verdadera", "Fifty predictions, their mean, deviation band and true function")} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag(e);}} onPointerMove={drag}>
      <line x1="40" x2="540" y1="200" y2="200" stroke="var(--viz-axis)"/><line x1="40" x2="40" y1="25" y2="375" stroke="var(--viz-axis)"/>
      <polygon points={`${upper} ${lower}`} fill="var(--viz-1)" opacity="0.12"/>
      {fits.map((f,i)=><path key={i} d={path(f)} fill="none" stroke="var(--viz-1)" opacity="0.13" strokeWidth="1"/>)}
      <path d={path(stats.map(s=>s.mean))} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><path d={path(data.truth)} fill="none" stroke="var(--viz-2)" strokeWidth="3" strokeDasharray="7 5"/>
      <line x1={x(index)} x2={x(index)} y1="25" y2="375" stroke="var(--ink-2)" strokeDasharray="4 3"/>
      <text x="40" y="395" fill="var(--ink-2)" fontSize="13">−1</text><text x="530" y="395" fill="var(--ink-2)" fontSize="13">1</text><text x="5" y="43" fill="var(--ink-2)" fontSize="13">3.5</text><text x="1" y="370" fill="var(--ink-2)" fontSize="13">−3.5</text>
    </svg><div style={{fontSize:12,color:'var(--ink-2)'}}>{tr("Eje x: −1 a 1; eje de predicción: −3.5 a 3.5", "x-axis: −1 to 1; prediction axis: −3.5 to 3.5")}</div><Legend items={[{label:tr("50 ajustes y media ± desviación", "50 fits and mean ± deviation"),color:'var(--viz-1)',kind:'line'},{label:tr("señal verdadera", "true signal"),color:'var(--viz-2)',kind:'dash'}]}/>
    <div style={{marginTop:16,fontSize:13}}>{tr("Composición del error en x₀ (barra normalizada)", "Error composition at x₀ (normalized bar)")}</div><div role="img" aria-label={tr("Proporciones de sesgo cuadrático, varianza y ruido", "Proportions of squared bias, variance and noise")} style={{display:'flex',height:18,marginTop:6}}>{[b,v,.09].map((z,i)=><div key={i} style={{width:`${100*z/(b+v+.09)}%`,background:`var(--viz-${i+1})`}}/>)}</div><Legend items={[{label:tr("sesgo²", "bias²"),color:'var(--viz-1)',kind:'area'},{label:tr("varianza", "variance"),color:'var(--viz-2)',kind:'area'},{label:tr("ruido", "noise"),color:'var(--viz-3)',kind:'area'}]}/>
  </Widget>;
}
