import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Plot,PointMark,Segmented,Readout,num} from '@/widgets/kit';
import data from './abc_fig.json';
type Stats='seis'|'uno';type Eps='2'|'5'|'10'|'20';
export default function ABCExplorer({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [stat,setStat]=useState<Stats>('seis'),[eps,setEps]=useState<Eps>('5'),r=data.cases[stat][eps];
 return <Widget locale={locale} layout="bottom" hint={en ? "40,000 Lotka–Volterra simulations with known Gaussian noise. Filled blue points show up to 220 accepted ABC draws. Hollow orange points show 220 reference draws from a grid using the full likelihood. There is one synthetic observation." : "40 000 simulaciones de Lotka-Volterra con ruido gaussiano conocido. Puntos azules rellenos: hasta 220 aceptados ABC; puntos naranjas huecos: 220 muestras de una rejilla de referencia con la verosimilitud completa. Un único dato observado sintético."} onReset={()=>{setStat('seis');setEps('5')}} controls={<><Segmented label={en ? "Summary statistic" : "Resumen"} value={stat} onChange={setStat} options={[{value:'seis',label:(en ? "Six measurements" : "Seis medidas")},{value:'uno',label:(en ? "One measurement" : "Una medida")}]}/><Segmented label={en ? "Tolerance ε" : "Tolerancia ε"} value={eps} onChange={setEps} options={['2','5','10','20'].map(v=>({value:v as Eps,label:v}))}/></>} readouts={<><Readout label={en ? "Accepted" : "Aceptadas"} value={`${r.count} / ${data.simulations}`}/><Readout label={en ? "Acceptance rate" : "Tasa"} value={`${num(100*r.count/data.simulations,2)} %`}/></>}>
 <Plot x={[.35,1.65]} y={[.25,1.35]} height={270} equal={false} xLabel="α" yLabel="γ" ariaLabel={en ? "Filled points: accepted parameters; hollow points: reference posterior" : "Puntos rellenos: parámetros aceptados; puntos huecos: posterior de referencia"}>{r.points.map((p,i)=><PointMark key={`a${i}`} at={[p[0],p[1]]} r={2} color="var(--viz-1)"/>)}{data.reference.map((p,i)=><PointMark key={`r${i}`} at={[p[0],p[1]]} r={3} hollow color="var(--viz-2)"/>)}</Plot>
 </Widget>
}
