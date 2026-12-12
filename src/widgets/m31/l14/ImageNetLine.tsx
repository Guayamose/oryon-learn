import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Plot,PointMark,FunctionGraph,Toggle,Readout,Legend,usePlot} from '@/widgets/kit';
import data from './imagenetv2.json';

function PatternLine({f,color,pattern}:{f:(x:number)=>number;color:string;pattern:string}){
 const {sx,sy}=usePlot();
 return <line x1={sx(20)} y1={sy(f(20))} x2={sx(85)} y2={sy(f(85))} stroke={color} strokeWidth={2} strokeDasharray={pattern}/>;
}
/** Las puntuaciones de la tabla 14 comparan validación original y MatchedFrequency. */
export default function ImageNetLine({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [shift,setShift]=useState(false),[adaptive,setAdaptive]=useState(false);
 const xbar=data.reduce((s,d)=>s+d.original,0)/data.length,ybar=data.reduce((s,d)=>s+d.v2,0)/data.length;
 const slope=data.reduce((s,d)=>s+(d.original-xbar)*(d.v2-ybar),0)/data.reduce((s,d)=>s+(d.original-xbar)**2,0),intercept=ybar-slope*xbar;
 return <Widget locale={locale} layout="bottom" controls={<><Toggle label={tr("Ejemplo hipotético: caída constante")} checked={shift} onChange={setShift}/><Toggle label={tr("Ejemplo hipotético: ventaja menguante")} checked={adaptive} onChange={setAdaptive}/></>} readouts={<><Readout label={tr("Modelos de tabla 14")} value={String(data.length)}/><Readout label={tr("Pendiente del ajuste a cifras redondeadas")} value={slope.toFixed(2)}/></>} onReset={()=>{setShift(false);setAdaptive(false)}} hint={tr("Los puntos son cifras publicadas redondeadas; las curvas hipotéticas no son ajustes causales.")}>
 <Legend items={[{label:tr("Modelos publicados"),color:'var(--viz-1)',kind:'dot'},{label:tr("Ajuste lineal descriptivo"),color:'var(--viz-2)',kind:'line'}]}/>
 <ul style={{listStyle:'none',padding:0,display:'flex',flexWrap:'wrap',gap:'1rem'}}>{[{label:en?'Equality':'Igualdad',color:'var(--ink-3)',pattern:'2 4'},...(shift?[{label:tr("Caída constante hipotética"),color:'var(--viz-3)',pattern:'8 4'}]:[]),...(adaptive?[{label:tr("Ventaja menguante hipotética"),color:'var(--viz-5)',pattern:'8 4 2 4'}]:[])].map(item=><li key={item.label}><svg width="36" height="12" aria-hidden="true"><line x1="1" y1="6" x2="35" y2="6" stroke={item.color} strokeWidth="2" strokeDasharray={item.pattern}/></svg> {item.label}</li>)}</ul>
 <div style={{paddingBottom:'1.5rem',maxWidth:440,margin:'0 auto'}}><Plot x={[20,85]} y={[10,85]} equal height={300} grid={false} xLabel="Original (%)" yLabel="ImageNetV2 (%)" ariaLabel={tr("Precisión original frente a MatchedFrequency")}><PatternLine f={x=>x} color="var(--ink-3)" pattern="2 4"/><FunctionGraph f={x=>slope*x+intercept} color="var(--viz-2)"/>{shift&&<PatternLine f={x=>x-12} color="var(--viz-3)" pattern="8 4"/>}{adaptive&&<PatternLine f={x=>.65*x+10} color="var(--viz-5)" pattern="8 4 2 4"/>}{data.map((d,i)=><PointMark key={i} at={[d.original,d.v2]} color="var(--viz-1)" r={3.5}/>)}</Plot></div>
 <p>{""}{tr("Línea gris: igualdad. Las líneas hipotéticas muestran patrones posibles, no identifican por sí mismas la causa. Los datos pertenecen a la tabla 14 de Recht y colaboradores.")}{""}</p></Widget>;
}
