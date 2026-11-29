import MinimaxEnglish from './Minimax.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
const loss=(t:number,d:number)=>(t-1)**2+(d-.5*t)**2;
const sx=(t:number,d:number)=>r2(245+(t-.5)*85+d*55),sy=(t:number,d:number,z:number)=>r2(195-(t-.5)*22+d*30-z*24);
function MinimaxSpanish(){
 const [tick,setTick]=useState(8),theta=tick/10-1,clean=loss(theta,0),left=loss(theta,-1),right=loss(theta,1),delta=left>=right?-1:1,robust=Math.max(left,right);
 const ts=Array.from({length:13},(_,i)=>-1+i/4),ds=Array.from({length:9},(_,i)=>-1+i/4);
 const line=(points:number[][])=>points.map(([t,d])=>`${sx(t,d)},${sy(t,d,loss(t,d))}`).join(' ');
 return <Widget hint="Fija θ y compara la pérdida limpia con el máximo sobre δ ∈ [−1,1]." onReset={()=>setTick(8)} controls={<Slider label="θ × 10 + 10" min={0} max={30} step={1} value={tick} onChange={setTick}/>} readouts={<><Readout label="θ" value={num(theta,1)} emphasis/><Readout label="Máximo interior δ" value={String(delta)}/><Readout label="Pérdida limpia" value={num(clean,3)}/><Readout label="Pérdida robusta" value={num(robust,3)}/></>}>
 <div style={{padding:'1rem'}}><p>La malla muestra L(θ,δ); la línea naranja es el corte para el θ elegido y el punto es el máximo interior.</p><svg viewBox="0 0 500 300" role="img" aria-label="Superficie de pérdida y máximo interior" style={{width:'100%',maxWidth:580}}>{ds.map(d=><polyline key={`d${d}`} points={line(ts.map(t=>[t,d]))} fill="none" stroke="var(--viz-1)" strokeOpacity=".7"/>)}{ts.map(t=><polyline key={`t${t}`} points={line(ds.map(d=>[t,d]))} fill="none" stroke="var(--viz-1)" strokeOpacity=".7"/>)}<polyline points={line(ds.map(d=>[theta,d]))} fill="none" stroke="var(--viz-2)" strokeWidth="3"/><circle cx={sx(theta,delta)} cy={sy(theta,delta,robust)} r="5" fill="var(--viz-2)"/></svg><p>Azul: pérdida limpia; naranja: envolvente robusta. La línea vertical marca θ.</p><svg viewBox="0 0 500 150" role="img" aria-label="Pérdida limpia y envolvente robusta frente a theta" style={{width:'100%',maxWidth:580}}><line x1="30" y1="115" x2="450" y2="115" stroke="var(--ink-2)"/><line x1={r2(30+(theta+1)*140)} y1="20" x2={r2(30+(theta+1)*140)} y2="115" stroke="var(--ink-2)" strokeDasharray="4 4"/>{[0,1].map(k=><polyline key={k} points={Array.from({length:31},(_,i)=>{const t=-1+i/10,v=k===0?loss(t,0):Math.max(loss(t,-1),loss(t,1));return `${r2(30+(t+1)*140)},${r2(115-v*15)}`}).join(' ')} fill="none" stroke={k===0?'var(--viz-1)':'var(--viz-2)'} strokeWidth="2"/>)}<text x="30" y="135" fill="var(--ink-2)" fontSize="11">−1</text><text x="450" y="135" textAnchor="end" fill="var(--ink-2)" fontSize="11">2</text></svg><p style={{color:'var(--ink-2)'}}>Ejemplo analítico L = (θ−1)² + (δ−θ/2)². El mínimo limpio está en θ = 0.8 y el robusto en θ = 0.4. La proyección de la malla es una ilustración, no una pérdida de red medida.</p></div></Widget>
}



export default function Minimax({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <MinimaxEnglish /> : <MinimaxSpanish />;
}
