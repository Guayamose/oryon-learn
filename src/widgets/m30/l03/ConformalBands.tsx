import {useState} from 'react';
import {Widget,Plot,Curve,PointMark,BarChart,Segmented,Readout,Legend,num,type Vec2} from '@/widgets/kit';
import data from './bands.json';
type Mode='residuo'|'normalizado'|'cqr';
export default function ConformalBands({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const [mode,setMode]=useState<Mode>('residuo'),r=data.cases[mode];const line=(v:number[]):Vec2[]=>data.grid.map((x,i)=>[x,v[i]]);
 return <Widget locale={locale} layout="bottom" hint={en ? "Sine signal with heteroscedastic noise, 500 training, 500 calibration, and 5,000 synthetic test points. Each bar number a denotes [a,a+1). Normalized scale is known; CQR fits gradient-boosting quantiles." : "Señal seno con ruido heterocedástico, 500 puntos de entrenamiento, 500 de calibración y 5000 test sintéticos. En barras, cada número a indica el tramo [a,a+1). La escala normalizada es conocida; CQR ajusta cuantiles de gradient boosting."} onReset={()=>setMode('residuo')} controls={<Segmented label={en ? "Score" : "Puntuación"} value={mode} onChange={setMode} options={[{value:'residuo',label:(en ? 'Residual' : 'Residuo')},{value:'normalizado',label:(en ? 'Normalized' : 'Normalizado')},{value:'cqr',label:'CQR'}]}/>} readouts={<><Readout label={en ? "Test coverage" : "Cobertura test"} value={num(r.coverage,3)}/><Readout label={en ? "Mean width" : "Anchura media"} value={num(r.width,3)}/></>}>
 <Plot x={[-3.2,3.2]} y={[-2.8,2.8]} height={250} equal={false} xLabel="x" yLabel="y" ariaLabel={en ? "Conformal band" : "Banda conformal"}><Curve points={line(data.mean)} color="var(--ink)" dashed/><Curve points={line(r.lower)} color="var(--viz-1)"/><Curve points={line(r.upper)} color="var(--viz-1)"/>{data.points.map((p,i)=><PointMark key={i} at={[p[0],p[1]]} r={2} color="var(--viz-2)"/>)}</Plot>
 <Legend items={[{label:en?'mean prediction':'predicción media',color:'var(--ink)',kind:'dash'},{label:en?'band limits':'límites de la banda',color:'var(--viz-1)',kind:'line'},{label:en?'sample points':'puntos de muestra',color:'var(--viz-2)',kind:'dot'}]}/>
 <BarChart data={r.local.map((value,i)=>({label:String(i-3),value}))} y={{label:(en ? 'Coverage per interval' : 'Cobertura por tramo')}} format={v=>num(v,2)} height={220}/>
 </Widget>
}
