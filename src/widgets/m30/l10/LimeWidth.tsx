import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Draggable, PointMark, Slider, Readout, Legend, rng, num, r2, type Vec2 } from '@/widgets/kit';

const sigmoid=(v:number)=>1/(1+Math.exp(-v));
const predict=(x:number,y:number)=>sigmoid(2*(x+.6*y*y-.5));
function solve(A:number[][], b:number[]) {
  const x=A.map((r,i)=>[...r,b[i]]);
  for(let k=0;k<3;k++){let p=k;for(let i=k+1;i<3;i++)if(Math.abs(x[i][k])>Math.abs(x[p][k]))p=i;[x[k],x[p]]=[x[p],x[k]];const d=x[k][k];if(Math.abs(d)<1e-9)return [0,0,0];for(let j=k;j<4;j++)x[k][j]/=d;for(let i=0;i<3;i++)if(i!==k){const q=x[i][k];for(let j=k;j<4;j++)x[i][j]-=q*x[k][j]}}
  return x.map(r=>r[3]);
}
/** Ajusta un sustituto lineal ponderado a muestras locales de un clasificador explícito. */
export default function LimeWidth({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const [x,setX]=useState<Vec2>([.2,.7]),[width,setWidth]=useState(.7),[seed,setSeed]=useState(1);
  const result=useMemo(()=>{const random=rng(seed),pts=Array.from({length:150},()=>[x[0]+random.normal(),x[1]+random.normal()] as Vec2),A=Array.from({length:3},()=>[0,0,0]),b=[0,0,0];
    for(const [u,v] of pts){const z=[1,u,v],w=Math.exp(-((u-x[0])**2+(v-x[1])**2)/(2*width**2));for(let i=0;i<3;i++){b[i]+=w*z[i]*predict(u,v);for(let j=0;j<3;j++)A[i][j]+=w*z[i]*z[j]}}
    return {pts,coef:solve(A,b)};
  },[x,width,seed]);
  const [a,b,c]=result.coef;
  const frontier=Array.from({length:81},(_,i)=>{const t=-2+4*i/80;return [.5-.6*t*t,t] as Vec2});
  const line:Vec2[]=Math.abs(c)>1e-6?[[-2,(.5-a+2*b)/c],[2,(.5-a-2*b)/c]]:[];
  return <Widget layout="bottom" hint={en?"Drag the point and change width or seed. Sample size represents its weight; the line is the surrogate boundary.":"Arrastra el punto y cambia ancho o semilla. El tamaño de cada muestra representa su peso; la recta es la frontera del sustituto."}
    onReset={()=>{setX([.2,.7]);setWidth(.7);setSeed(1)}} controls={<><Slider label={en?"Kernel width":"Ancho del kernel"} value={width} min={.15} max={2} step={.05} onChange={setWidth}/><Slider label={en?"Seed":"Semilla"} value={seed} min={1} max={20} step={1} onChange={setSeed}/></>}
    readouts={<><Readout label={en?"Model probability":"Probabilidad del modelo"} value={num(predict(...x),3)}/><Readout label={en?"Coefficient x1":"Coeficiente x1"} value={num(b,3)}/><Readout label={en?"Coefficient x2":"Coeficiente x2"} value={num(c,3)}/></>}>
    <Legend items={[{label:en?'Samples':'Muestras',color:'var(--viz-1)',kind:'dot'},{label:en?'True boundary':'Frontera real',color:'var(--viz-2)',kind:'line'},{label:en?'Surrogate':'Sustituto',color:'var(--viz-3)',kind:'line'}]}/>
    <Plot x={[-2,2]} y={[-2,2]} height={280} equal={false} ariaLabel={en?"Samples and model and surrogate boundaries":"Muestras y fronteras de modelo y sustituto"}>
      {result.pts.map((p,i)=><PointMark key={i} at={[r2(p[0]),r2(p[1])]} color="var(--viz-1)" r={r2(1.5+3*Math.exp(-((p[0]-x[0])**2+(p[1]-x[1])**2)/(4*width**2)))}/>)}
      <Curve points={frontier} color="var(--viz-2)" width={2.5}/>{line.length>0&&<Curve points={line} color="var(--viz-3)" width={2.5}/>}
      <Draggable value={x} onChange={setX} constrain={p=>[Math.max(-1.8,Math.min(1.8,p[0])),Math.max(-1.8,Math.min(1.8,p[1]))]} name={en?"applicant":"solicitante"} color="var(--viz-5)"/>
    </Plot>
  </Widget>;
}
