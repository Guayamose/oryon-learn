import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';
import { localJump, modelAt, rdData } from './rd-model';

type Method='linear'|'quadratic'|'global';
const z=1.959963984540054;
export default function RDLocalFit(){
  const [h,setH]=useState(.6),[jump,setJump]=useState(1),[method,setMethod]=useState<Method>('linear');
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const result=useMemo(()=>localJump(jump,h,method==='linear'?1:method==='quadratic'?2:5,method==='global'),[jump,h,method]);
  const span=method==='global'?1:h;
  const fitValues=([-1,1] as const).flatMap(side=>Array.from({length:51},(_,i)=>modelAt(side===-1?result.left:result.right,side===-1?-span+span*i/50:span*i/50)));
  const low=Math.min(...result.y,...fitValues)-.4,high=Math.max(...result.y,...fitValues)+.4,left=46,right=width-14,top=18,bottom=234;
  const x=(v:number)=>left+(v+1)/2*(right-left),y=(v:number)=>bottom-(v-low)/(high-low)*(bottom-top);
  const path=(side:-1|1)=>Array.from({length:51},(_,i)=>{const v=side===-1?-span+span*i/50:span*i/50;return r2(x(v))+','+r2(y(modelAt(side===-1?result.left:result.right,v)));}).join(' ');
  const selected=result.corrected??result.raw,selectedSE=result.correctedSE??result.se;
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget layout="bottom" hint="Modifica el ancho, el salto verdadero o el método y compara el ajuste con el umbral." onReset={()=>{setH(.6);setJump(1);setMethod('linear');}}
    controls={<><Slider label="Ancho de banda h" min={.2} max={1} step={.05} value={h} onChange={setH}/><Slider label="Salto verdadero" min={-2} max={2} step={.1} value={jump} onChange={setJump}/><Segmented label="Ajuste" value={method} onChange={setMethod} options={[{value:'linear' as const,label:'Local lineal'},{value:'quadratic' as const,label:'Local cuadrático'},{value:'global' as const,label:'Global grado 5'}]}/></>}
    readouts={<><Readout label="Salto del ajuste" value={num(result.raw,3)}/>{method==='linear'&&<Readout label="Salto corregido" value={num(selected,3)} emphasis/>}<Readout label="IC puntual 95 %" value={'['+num(selected-z*selectedSE,3)+'; '+num(selected+z*selectedSE,3)+']'}/></>}>
    <p style={paragraph}>Los puntos son una muestra fija; los más visibles entran en el ajuste local. Las curvas son los polinomios estimados por separado a cada lado. El salto es la diferencia de sus interceptos en cero.</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="270" viewBox={'0 0 '+width+' 270'} role="img" aria-label="Datos y ajustes de regresión discontinua a ambos lados del umbral">
      {method!=='global'&&<rect x={r2(x(-h))} y={top} width={r2(x(h)-x(-h))} height={bottom-top} fill="var(--viz-1)" fillOpacity=".08"/>}
      <line x1={x(0)} x2={x(0)} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="4 4"/>
      {rdData.x.map((v,i)=><circle key={i} cx={r2(x(v))} cy={r2(y(result.y[i]))} r="2.5" fill="var(--viz-1)" fillOpacity={method==='global'||Math.abs(v)<h?.85:.38}/>)}
      <polyline points={path(-1)} fill="none" stroke="var(--viz-2)" strokeWidth="3"/><polyline points={path(1)} fill="none" stroke="var(--viz-2)" strokeWidth="3"/>
      {[result.left.beta[0],result.right.beta[0]].map((v,i)=><circle key={i} cx={x(0)} cy={r2(y(v))} r="4" fill="var(--viz-2)"/>)}
      <text x={left-6} y={top+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(high,1)}</text><text x={left-6} y={bottom} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(low,1)}</text>
      {[-1,-.5,0,.5,1].map(v=><text key={v} x={x(v)} y="251" textAnchor="middle" fill="var(--ink-2)" fontSize="10">{num(v,1)}</text>)}<text x={(left+right)/2} y="269" textAnchor="middle" fill="var(--ink)" fontSize="12">Variable de asignación X</text>
    </svg></div>
    <Legend items={[{label:'Observaciones',color:'var(--viz-1)',kind:'dot'},{label:'Ajuste por lado',color:'var(--viz-2)'},...(method==='global'?[]:[{label:'Ventana local',color:'var(--viz-1)',kind:'area' as const}])]}/>
    <p style={paragraph}>DGP reproducible: 240 valores fijos uniformemente espaciados en [−1,1], Y=0,5+0,4X+1{'{'}X≥0{'}'}(τ+6X²)+ε, ε independiente normal con σ=1; semilla 2721. El deslizador cambia τ sin regenerar el ruido. Los ajustes locales usan núcleo triangular. El global de grado 5 usa pesos uniformes y toda la muestra, de modo que no depende de h.</p>
    {method==='linear'?<p style={paragraph}>El intervalo usa el salto lineal corregido mediante un ajuste cuadrático piloto con ancho b=1. Su error estándar incorpora toda la combinación de pesos, incluida la covarianza entre estimación y corrección, y usa σ conocida. Con esta CEF cuadrática y errores gaussianos, es un intervalo normal condicional exacto para τ en este modelo. Las líneas naranjas muestran el ajuste sin corregir: su salto puede diferir del centro del intervalo.</p>:<p style={paragraph}>El intervalo usa el salto del ajuste mostrado y σ conocida, sin corrección de sesgo. Su interpretación nominal depende de que la forma polinómica especificada describa las medias; usar un polinomio global puede ser sensible a observaciones lejanas o al grado elegido.</p>}
    <p style={paragraph}>Esta demostración de varianza conocida no implementa la varianza heterocedástica de rdrobust. Para la inferencia robusta con corrección de sesgo y anchos elegidos a partir de datos, véase <a href="https://doi.org/10.3982/ECTA11757" target="_blank" rel="noreferrer">Calonico, Cattaneo y Titiunik (2014)</a>.</p>
  </Widget>;
}
