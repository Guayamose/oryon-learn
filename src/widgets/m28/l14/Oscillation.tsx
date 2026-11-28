import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Slider, Segmented, Readout, Legend, num, type Vec2 } from '@/widgets/kit';
import { solveFD, gamma } from './fd';
export default function Oscillation({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [m,setM]=useState(2),[half,setHalf]=useState<'0'|'2'|'4'>('2');
 const d=useMemo(()=>{const base=solveFD('digital',false,200,m,.05,0),smooth=solveFD('digital',false,200,m,.05,Math.min(Number(half),2*m)),g=gamma(base.S,base.values),h=gamma(smooth.S,smooth.values),lines=[g,h].map(v=>v.map((y,i)=>[base.S[i+1],y] as Vec2).filter(p=>p[0]>=80&&p[0]<=120));const vals=lines.flat().map(p=>p[1]),max=Math.max(.001,...vals.map(Math.abs));return {lines,max,ratio:base.dt/base.dx**2};},[m,half]);
 return <Widget locale={locale} layout="bottom" hint={en ? "Two implicit half steps replace the first CN step, and four replace the first two. The domain in S is [25,300]. Gamma is approximated by finite differences in S." : "Dos semipasos implícitos sustituyen el primer paso CN; cuatro sustituyen los dos primeros. El dominio en S es [25,300]; la gamma se aproxima con diferencias sobre S."} onReset={()=>{setM(2);setHalf('2');}} controls={<><Slider label={en ? "Time steps" : "Pasos de tiempo"} value={m} min={2} max={32} step={2} onChange={setM}/><Segmented label={en ? "Implicit half steps" : "Semipasos implícitos"} value={half} onChange={setHalf} options={[{value:'0',label:'0'},{value:'2',label:'2'},{value:'4',label:'4'}]}/></>} readouts={<Readout label="Δt / Δx²" value={num(d.ratio,2)}/>}>
  <Legend items={[{label:(en ? "Plain CN" : "CN puro"),color:'var(--viz-1)',kind:'line'},{label:(en ? "CN with selected start" : "CN con arranque elegido"),color:'var(--viz-2)',kind:'line'}]}/>
  <Plot x={[75,125]} y={[-1.2*d.max,1.2*d.max]} margin={{left:52,right:12,bottom:25,top:12}} height={270} equal={false} xLabel={en ? "Spot price S" : "Precio S"} yLabel="Gamma" ariaLabel={en ? "Gamma of a digital option with and without smoothing" : "Gamma de una digital con y sin suavizado"}><Curve points={d.lines[0]} color="var(--viz-1)"/><Curve points={d.lines[1]} color="var(--viz-2)" dashed/></Plot>
 </Widget>;
}
