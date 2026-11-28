import type { Locale } from '@/lib/i18n';
import { useCallback, useMemo, useState } from 'react';
import { Widget, Plot, HeatmapImage, Slider, Readout, Legend, useThemeTokens, num } from '@/widgets/kit';
import { gfun } from './math';
export default function LocalVol({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [noise,setNoise]=useState(0),theme=useThemeTokens();
 const calc=useCallback((k:number,T:number)=>{const h=.01,ht=.001,w=(x:number,t:number)=>.04*t+noise*Math.sin(20*x)*Math.sin(4*t),v=w(k,T),wk=(w(k+h,T)-w(k-h,T))/(2*h),wkk=(w(k+h,T)-2*v+w(k-h,T))/(h*h),wt=(w(k,T+ht)-w(k,T-ht))/(2*ht),den=v>0?gfun(k,v,wk,wkk):NaN;return v>0&&wt>=0&&den>0?Math.sqrt(wt/den):NaN;},[noise]);
 const d=useMemo(()=>{let invalid=0,total=0;const valid:number[]=[];for(let i=0;i<=32;i++)for(let j=0;j<=25;j++){const v=calc(-.8+1.6*i/32,.25+1.25*j/25);total++;if(Number.isFinite(v))valid.push(v);else invalid++;}return {invalid,total,min:Math.min(...valid),max:Math.max(...valid)};},[calc]);
 const color=useCallback((v:number)=>!Number.isFinite(v)?theme.viz[7]:theme.seq[Math.max(0,Math.min(6,Math.floor(v/.6*7)))],[theme]);
 return <Widget locale={locale} layout="bottom" hint={en ? "The horizontal axis runs from k = −0.8 to 0.8, and the vertical axis from T = 0.25 at the bottom to 1.5 at the top. Blue ranges from 0 to 0.6 and saturates above it. Red marks points where Dupire fails to give positive real volatility." : "Horizontal: k de −0.8 a 0.8; vertical: T de 0.25 abajo a 1.5 arriba. Azul escala 0 a 0.6 y satura por encima; rojo indica que Dupire no produce una volatilidad real positiva."} onReset={()=>setNoise(0)}
  controls={<Slider label={en ? "Perturbation amplitude" : "Amplitud de perturbación"} value={noise} min={0} max={.003} step={.0005} onChange={setNoise} format={v=>v.toFixed(4)}/>} readouts={<><Readout label={en ? "Invalid grid cells" : "Celdas inválidas en rejilla"} value={`${d.invalid} / ${d.total}`}/><Readout label={en ? "Valid range of local σ" : "Rango válido de σ local"} value={d.invalid===d.total?(en ? "No values" : "Sin valores"):`${num(d.min,3)} ${en ? 'to' : 'a'} ${num(d.max,3)}`}/></>}>
  <Legend items={[{label:(en ? "Blue: local σ (0 to 0.6)" : "Azul: σ local (0 a 0.6)"),color:'var(--seq-500)',kind:'area'},{label:(en ? "Red: invalid" : "Rojo: no válida"),color:'var(--viz-8)',kind:'area'}]}/>
  <Plot x={[-.8,.8]} y={[.25,1.5]} grid={false} axes={false} equal={false} height={280} ariaLabel={en ? "Local volatility map by log-moneyness and maturity" : "Mapa de volatilidad local en logmoneyness y vencimiento"}><HeatmapImage f={calc} color={color} resolution={100}/></Plot>
 </Widget>;
}
