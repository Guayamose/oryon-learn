import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,Plot,Curve,Arrow,PointMark,Legend} from '@/widgets/kit';
import {ellipse} from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';
const P=[[2,.8],[.8,1]];
export default function GainGeometry({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [angle,setAngle]=useState(30),[r,setR]=useState(.5),a=angle*Math.PI/180,h=[Math.cos(a),Math.sin(a)],ph=P.map(row=>row[0]*h[0]+row[1]*h[1]),S=h[0]*ph[0]+h[1]*ph[1]+r,K=ph.map(x=>x/S),post=P.map((row,i)=>row.map((v,j)=>v-ph[i]*ph[j]/S));
 const stripe=(v:number):[number,number][]=>{const c=[v*h[0],v*h[1]],d=[-h[1],h[0]];return [[c[0]-5*d[0],c[1]-5*d[1]],[c[0]+5*d[0],c[1]+5*d[1]]];};
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Rotate the observed direction and change R. Innovation is 1; the arrow is the correction K for that innovation.':'Rota la dirección observada y cambia R. La innovación es 1; la flecha es la corrección K por esa innovación.'} onReset={()=>{setAngle(30);setR(.5);}} controls={<><Slider label={en?'Observation angle':'Ángulo de observación'} min={0} max={180} step={1} value={angle} onChange={setAngle}/><Slider label={en?'Measurement variance R':'Varianza de medida R'} min={.05} max={4} step={.05} value={r} onChange={setR}/></>} readouts={<><Readout label={en?'Gain K':'Ganancia K'} value={K.map(x=>x.toFixed(3)).join(' · ')}/><Readout label={en?'Innovation variance':'Varianza de innovación'} value={S.toFixed(3)}/></>}>
 <Plot x={[-4,4]} y={[-4,4]} height={300} grid axes ariaLabel={en?'State ellipses and observation strip':'Elipses de estado y franja de observación'}><Curve points={ellipse(0,0,P)} color="var(--ink-2)" dashed/><Curve points={ellipse(K[0],K[1],post)} color="var(--viz-1)" width={3}/>{[1-Math.sqrt(r),1+Math.sqrt(r)].map((v,i)=><Curve key={i} points={stripe(v)} color="var(--viz-2)" dashed/>)}<Arrow from={[0,0]} to={[K[0],K[1]]} color="var(--viz-5)" width={3}/><PointMark at={[K[0],K[1]]} color="var(--viz-1)" r={5}/></Plot>
 <Legend items={[{label:'prior 95 %',color:'var(--ink-2)',kind:'dash'},{label:'posterior 95 %',color:'var(--viz-1)',kind:'line'},{label:en?'measurement ±1 σ':'medida ±1 σ',color:'var(--viz-2)',kind:'dash'},{label:en?'correction K':'corrección K',color:'var(--viz-5)',kind:'line'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Zero-mean prior with covariance [[2,0.8],[0.8,1]]. A scalar projection with value 1 is observed, so the measurement produces a strip, not a closed two-dimensional ellipse.':'Prior medio cero y covarianza [[2,0.8],[0.8,1]]. Se observa una proyección escalar con valor 1, de modo que la medida produce una franja, no una elipse bidimensional cerrada.'}</p>
 </Widget>;
}
