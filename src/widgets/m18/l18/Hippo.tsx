import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, useWidth, r2, num } from '@/widgets/kit';

function signal(i:number) {return .6*Math.sin(i*.065)+.25*Math.cos(i*.17);}
function basis(x:number,n:number) {
  const p=[1]; if(n>1)p.push(x);
  for(let i=2;i<n;i++)p.push(((2*i-1)*x*p[i-1]-(i-1)*p[i-2])/i);
  return p.map((v,i)=>v*Math.sqrt(2*i+1));
}
function reconstruct(n:number,T:number) {
  let c=Array(n).fill(0) as number[], ema=0;
  const A=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?i+1:i>j?Math.sqrt((2*i+1)*(2*j+1)):0));
  for(let t=1;t<=T;t++) {
    const u=signal(t-1), r=1/(2*t), rhs=c.map((v,i)=>v-r*A[i].reduce((sum,a,j)=>sum+a*c[j],0)+Math.sqrt(2*i+1)*u/t);
    const next=Array(n).fill(0) as number[];
    for(let i=0;i<n;i++) {let v=rhs[i];for(let j=0;j<i;j++)v-=r*A[i][j]*next[j];next[i]=v/(1+r*A[i][i]);}
    c=next;ema=.95*ema+.05*u;
  }
  const original=Array.from({length:T},(_,i)=>signal(i));
  const estimate=original.map((_,i)=>basis(2*(i+.5)/T-1,n).reduce((sum,v,j)=>sum+v*c[j],0));
  const mse=estimate.reduce((sum,v,i)=>sum+(v-original[i])**2,0)/T;
  const emaMse=original.reduce((sum,v)=>sum+(ema-v)**2,0)/T;
  return {original,estimate,ema,mse,emaMse};
}

/** HiPPO-LegS discretizado por regla bilineal, reconstrucción polinómica y EMA. */
export default function Hippo({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (spanish: string, english: string) => en ? english : spanish;

  const [n,setN]=useState(6),[T,setT]=useState(128);
  const [ref,w]=useWidth<HTMLDivElement>(300);
  const {original,estimate,ema,mse,emaMse}=reconstruct(n,T);
  const max=Math.max(...original.map(Math.abs),...estimate.map(Math.abs),Math.abs(ema),.1)*1.05;
  const left=35,right=Math.max(140,w-12),mid=91,scale=65/max;
  const X=(i:number)=>r2(left+(right-left)*i/(T-1)),Y=(v:number)=>r2(mid-v*scale);
  return <Widget locale={locale} hint={tr("LegS usa toda la historia con peso uniforme; aquí se aproxima la dinámica variable en el tiempo mediante regla bilineal. La EMA ofrece un único valor constante, no una reconstrucción con N coeficientes.","LegS uses the full history with uniform weight; here its time-varying dynamics are approximated with the bilinear rule. The EMA offers a single constant value, not a reconstruction with N coefficients.")} onReset={()=>{setN(6);setT(128);}}
    controls={<><Slider label={tr("Coeficientes N","Coefficients N")} min={1} max={12} step={1} value={n} onChange={setN} /><Slider label={tr("Muestras observadas","Observed samples")} min={16} max={128} step={16} value={T} onChange={setT} /></>}
    readouts={<><Readout label={tr("Error cuadrático de reconstrucción","Squared reconstruction error")} value={num(mse,4)} emphasis /><Readout label={tr("Error de la EMA constante","Constant EMA error")} value={num(emaMse,4)} /></>}>
    <div ref={ref} style={{width:'100%'}}><svg width={w} height={182} role="img" aria-label={tr("Señal original, reconstrucción LegS aproximada y media exponencial","Original signal, approximate LegS reconstruction and exponential moving average")}>
      <line x1={left} x2={right} y1={mid} y2={mid} stroke="var(--viz-axis)" />
      <polyline points={original.map((v,i)=>`${X(i)},${Y(v)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2" />
      <polyline points={estimate.map((v,i)=>`${X(i)},${Y(v)}`).join(' ')} fill="none" stroke="var(--viz-2)" strokeWidth="2" />
      <line x1={left} x2={right} y1={Y(ema)} y2={Y(ema)} stroke="var(--viz-3)" strokeDasharray="4 3" />
      <text x={left} y="176" fill="var(--ink-2)" fontSize="10">{tr("inicio","start")}</text><text x={right} y="176" textAnchor="end" fill="var(--ink-2)" fontSize="10">{tr("actual","current")}</text>
    </svg><p><span style={{color:'var(--viz-1)'}}>■</span> {tr(" Señal "," Signal ")}<span style={{color:'var(--viz-2)'}}>■</span> LegS <span style={{color:'var(--viz-3)'}}>■</span> EMA</p></div>
  </Widget>;
}
