import { useMemo, useState } from 'react';
import { Legend, Plot, Readout, Slider, Widget, num, pct, r2, rng, usePlot } from '@/widgets/kit';

const N=1600,SEED=271102;
type Point={x:number;y:number};
const mean=(v:number[])=>v.reduce((s,x)=>s+x,0)/v.length;
export function berksonCorrelation(points:Point[]) {
  if(points.length<2)return NaN;
  const mx=mean(points.map(p=>p.x)),my=mean(points.map(p=>p.y));
  let xx=0,yy=0,xy=0;
  for(const p of points){xx+=(p.x-mx)**2;yy+=(p.y-my)**2;xy+=(p.x-mx)*(p.y-my);}
  return xx>0&&yy>0?xy/Math.sqrt(xx*yy):NaN;
}
const phi=(x:number)=>Math.exp(-x*x/2)/Math.sqrt(2*Math.PI);
// Aproximación de la cola normal utilizada para la comparación poblacional.
function normalTail(x:number) {
  const z=Math.abs(x),t=1/(1+.2316419*z);
  const tail=phi(z)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return x>=0?tail:1-tail;
}

/** La población conocida es simulada, no una colección real de artículos. */
export function berksonSample():Point[] {
  const random=rng(SEED);
  return Array.from({length:N},()=>({x:random.normal(),y:random.normal()}));
}

/** Correlación exacta condicional para gaussianas independientes y selección por suma. */
export function berksonTheory(threshold:number) {
  const a=threshold/Math.sqrt(2), mills=phi(a)/normalTail(a);
  const varZ=1+a*mills-mills*mills;
  return (varZ-1)/(varZ+1);
}

function Points({points,threshold,limit}:{points:Point[];threshold:number;limit:number}) {
  const {sx,sy}=usePlot();
  return <g>
    {points.filter(p=>p.x+p.y<=threshold).map((p,i)=><circle key={'no'+i} cx={r2(sx(p.x))} cy={r2(sy(p.y))} r="2.1" fill="var(--viz-4)" opacity=".22" />)}
    {points.filter(p=>p.x+p.y>threshold).map((p,i)=><circle key={'si'+i} cx={r2(sx(p.x))} cy={r2(sy(p.y))} r="2.2" fill="var(--viz-1)" opacity=".65" />)}
    <line x1={r2(sx(-limit))} y1={r2(sy(threshold+limit))} x2={r2(sx(limit))} y2={r2(sy(threshold-limit))} stroke="var(--viz-2)" strokeWidth="2.4" strokeDasharray="6 4" />
  </g>;
}

/** Un filtro en un colisionador crea asociación entre causas independientes. */
export default function BerksonSelection() {
  const [threshold,setThreshold]=useState(.8);
  const points=useMemo(berksonSample,[]);
  const selected=useMemo(()=>points.filter(p=>p.x+p.y>threshold),[points,threshold]);
  const before=useMemo(()=>berksonCorrelation(points),[points]);
  const after=berksonCorrelation(selected),theory=berksonTheory(threshold);
  const limit=Math.max(4,Math.ceil(Math.max(...points.flatMap(p=>[Math.abs(p.x),Math.abs(p.y)]))*1.05));
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget layout="bottom" hint="Sube el umbral y compara la nube completa con la nube seleccionada."
    onReset={()=>setThreshold(.8)}
    controls={<Slider label="Umbral de selección X+Y" min={-2} max={2.5} step={.1} value={threshold} onChange={setThreshold} />}
    readouts={<>
      <Readout label="Seleccionados" value={selected.length+' / '+N} />
      <Readout label="Fracción seleccionada" value={pct(selected.length/N,1)} />
      <Readout label="Correlación en muestra completa" value={num(before,3)} />
      <Readout label="Correlación entre seleccionados" value={Number.isFinite(after)?num(after,3):'No definida'} emphasis />
      <Readout label="Correlación teórica aproximada" value={num(theory,3)} />
    </>}>
    <p style={paragraph}>Cada punto representa un artículo ficticio, con novedad X y rigor Y generados de forma independiente. El filtro acepta cuando X+Y supera el umbral: los aceptados están en azul y el resto queda desvanecido. La línea marca la frontera.</p>
    <Plot x={[-limit,limit]} y={[-limit,limit]} equal={false} height={290} xLabel="Novedad X" yLabel="Rigor Y" ariaLabel="Nube de rasgos independientes filtrada por la suma">
      <Points points={points} threshold={threshold} limit={limit} />
    </Plot>
    <div style={{marginTop:'1rem'}}><Legend items={[{label:'Seleccionados',color:'var(--viz-1)',kind:'dot'},{label:'No seleccionados',color:'var(--viz-4)',kind:'dot'},{label:'X+Y = umbral',color:'var(--viz-2)',kind:'dash'}]} /></div>
    <p style={paragraph}>Modelo reproducible: {N} pares de normales estándar independientes, semilla {SEED}; C=X+Y y S=1 si C&gt;umbral. En la población completa la correlación es cero, aunque la muestra finita no tiene por qué dar exactamente cero. Al condicionar en S, una X pequeña exige una Y mayor para superar el filtro. S es un descendiente del colisionador C en X→C←Y; seleccionar sobre él abre asociación, no una flecha causal entre X e Y.</p>
    <p style={paragraph}>Para comparar con la población, toma a=umbral/√2 y λ=φ(a)/[1−Φ(a)]. Como (X+Y)/√2 y (X−Y)/√2 son normales estándar independientes, al truncar la primera su varianza es v=1+aλ−λ². La correlación condicional es (v−1)/(v+1), con Φ evaluada mediante una aproximación numérica. La fracción y la correlación muestrales fluctúan; con pocos seleccionados son más inciertas. El ejemplo es simulado y no demuestra una relación en artículos reales.</p>
  </Widget>;
}
