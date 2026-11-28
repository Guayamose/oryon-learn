import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Plot,PointMark,Segmented,Readout,num} from '@/widgets/kit';
import data from './sgld.json';
type Temp='0.1'|'0.2'|'0.5'|'1.0'|'2.0'; type Aug='sin aumento'|'aumento';
export default function ColdPosterior({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [t,setT]=useState<Temp>('1.0'),[aug,setAug]=useState<Aug>('sin aumento'),r=data.results[aug][t];
 const color=(v:number)=>v<.2?'var(--viz-1)':v<.5?'var(--viz-4)':v<.8?'var(--viz-5)':'var(--viz-2)';
 return <Widget locale={locale} layout="bottom" hint={en ? "Three-unit tanh network, full-batch SGLD, and 500 draws per condition. Augmentation adds two copies with fixed noise and counts each in the likelihood. The short chains give no proof of convergence. Blue to orange indicates increasing probability." : "Red tanh de tres neuronas, SGLD de lote completo y 500 muestras por estado. El aumento duplica dos veces con ruido fijo y cuenta cada copia en la verosimilitud. Cadenas cortas, sin demostrar convergencia; azul a naranja indica probabilidad creciente."} onReset={()=>{setT('1.0');setAug('sin aumento')}} controls={<><Segmented label={en ? "Temperature" : "Temperatura"} value={t} onChange={setT} options={['0.1','0.2','0.5','1.0','2.0'].map(v=>({value:v as Temp,label:v}))}/><Segmented label={en ? "Data" : "Datos"} value={aug} onChange={setAug} options={[{value:'sin aumento',label:(en ? "Without augmentation" : "Sin aumento")},{value:'aumento',label:(en ? "With augmentation" : "Con aumento")}]}/></>} readouts={<><Readout label={en ? "Test NLL" : "NLL en test"} value={num(r.nll,3)}/><Readout label={en ? "Test accuracy" : "Exactitud en test"} value={num(r.accuracy,3)}/></>}>
 <Plot x={[-2.2,2.2]} y={[-2.2,2.2]} height={280} xLabel="x₁" yLabel="x₂" equal={false} grid={false} ticks={false} ariaLabel={en ? "Tempered classifier" : "Clasificador templado"}>{data.grid.map((v,i)=><PointMark key={i} at={[v[0],v[1]]} r={3} color={color(r.grid[i])}/>)}{data.x.map((v,i)=><PointMark key={`t${i}`} at={[v[0],v[1]]} r={2.5} color={data.y[i]?'var(--ink)':'var(--viz-surface)'}/>)}</Plot>
 </Widget>
}
