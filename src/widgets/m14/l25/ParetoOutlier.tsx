import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget,Plot,Curve,PointMark,Draggable,Slider,Readout,num,type Vec2 } from '@/widgets/kit';
import data from './outlier_results.json';
export default function ParetoOutlier({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [index,setIndex]=useState(10),r=data.results[index];const change=(v:number)=>setIndex(Math.max(0,Math.min(data.results.length-1,Math.round((v+1)/.2))));
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Drag the orange point vertically or use the slider. PSIS uses a GPD fit by maximum likelihood to 4000 weights; exact LOO is conjugate.':'Arrastra el punto naranja verticalmente o usa el deslizador. PSIS usa una GPD ajustada por máxima verosimilitud a 4000 pesos; el LOO exacto es conjugado.'} onReset={()=>setIndex(10)} controls={<Slider label={en?'Influential point value':'Valor del punto influyente'} min={-1} max={5} step={.2} value={r.outlier} onChange={change}/>} readouts={<><Readout label={en?'Estimated k':'k estimado'} value={num(r.k,3)}/><Readout label={en?'PSIS LOO for this point':'LOO PSIS de este punto'} value={num(r.psis,2)}/><Readout label={en?'Exact LOO for this point':'LOO exacto de este punto'} value={num(r.exact,2)}/></>}>
 <Plot x={[-1.3,1.4]} y={[-1.5,5.5]} equal={false} height={280} xLabel="x" yLabel="y" ariaLabel={en?'Influential point and regression':'Punto influyente y regresión'}>{data.base_y.map((v,i)=><PointMark key={i} at={[data.x[i],v]} color="var(--viz-1)" r={4}/>)}<Curve points={[[-1.3,r.intercept-1.3*r.slope],[1.4,r.intercept+1.4*r.slope]]} color="var(--viz-1)"/><Draggable name={en?'Influential observation':'Observación influyente'} value={[1.1,r.outlier]} onChange={(p:Vec2)=>change(p[1])} constrain={p=>[1.1,p[1]]} color="var(--viz-2)" r={7}/></Plot>
 </Widget>;
}
