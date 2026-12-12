import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';
import { combinations, mean } from './lib';

const N=12;
type Allocation='3'|'4'|'6';
type Experiment={difference:number[];ancova:number[];lin:number[];ate:number};
type Summary={bias:number;variance:number;mse:number};

/** Comparación exacta de asignaciones en una población finita dada. */
export function linExperiment(n1:number,heterogeneity:number):Experiment {
  const x=Array.from({length:N},(_,i)=>-1.5+3*i/(N-1));
  const m2=mean(x.map(v=>v*v));
  const y0=x.map(v=>2*v+.4*(v*v-m2));
  const y1=x.map(v=>1+(2-4*heterogeneity)*v+.2*(v*v-m2)+.15*v*v*v);
  const difference:number[]=[],ancova:number[]=[],lin:number[]=[];
  for(const indices of combinations(N,n1)) {
    const treated=new Set(indices), xt:number[]=[],xc:number[]=[],yt:number[]=[],yc:number[]=[];
    for(let i=0;i<N;i++) {
      if(treated.has(i)) {xt.push(x[i]);yt.push(y1[i]);} else {xc.push(x[i]);yc.push(y0[i]);}
    }
    const mxt=mean(xt),mxc=mean(xc),myt=mean(yt),myc=mean(yc);
    const moments=(xs:number[],ys:number[],mx:number,my:number)=>{
      let xx=0,xy=0;
      xs.forEach((v,i)=>{xx+=(v-mx)**2;xy+=(v-mx)*(ys[i]-my);});
      return {xx,xy};
    };
    const a=moments(xt,yt,mxt,myt), b=moments(xc,yc,mxc,myc);
    const diff=myt-myc, common=(a.xy+b.xy)/(a.xx+b.xx);
    difference.push(diff);
    ancova.push(diff-common*(mxt-mxc));
    lin.push(diff-(a.xy/a.xx)*mxt+(b.xy/b.xx)*mxc);
  }
  return {difference,ancova,lin,ate:mean(y1.map((y,i)=>y-y0[i]))};
}

export function summarize(values:number[],ate:number):Summary {
  const m=mean(values), bias=m-ate;
  return {bias,variance:mean(values.map(v=>(v-m)**2)),mse:mean(values.map(v=>(v-ate)**2))};
}

/** Diferencia de medias, ANCOVA y Lin sobre las mismas asignaciones. */
export default function LinAdjustment({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [allocation,setAllocation]=useState<Allocation>('3'),[heterogeneity,setHeterogeneity]=useState(1);
  const [ref,width]=useWidth<HTMLDivElement>(650,260);
  const experiment=useMemo(()=>linExperiment(Number(allocation),heterogeneity),[allocation,heterogeneity]);
  const series=[experiment.difference,experiment.ancova,experiment.lin];
  const stats=series.map(values=>summarize(values,experiment.ate));
  const all=series.flat();
  const lo=Math.floor(Math.min(...all,experiment.ate)*2)/2-.1, hi=Math.ceil(Math.max(...all,experiment.ate)*2)/2+.1;
  const bins=32;
  const histograms=series.map(values=>Array.from({length:bins},(_,i)=>
    values.filter(v=>v>=lo+i*(hi-lo)/bins && v<lo+(i+1)*(hi-lo)/bins).length/values.length));
  const ymax=Math.max(.01,...histograms.flat())*1.1;
  const left=40,right=width-12,top=20,bottom=190;
  const sx=(x:number)=>left+(x-lo)/(hi-lo)*(right-left);
  const sy=(y:number)=>bottom-y/ymax*(bottom-top);
  const path=(data:number[])=>data.map((v,i)=>(i?'L':'M')+r2(sx(lo+(i+.5)*(hi-lo)/bins))+' '+r2(sy(v))).join(' ');
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget locale={locale} layout="bottom" hint={en ? "Change imbalance and heterogeneity; compare variance and bias, not just one estimate." : "Cambia el desequilibrio y la heterogeneidad; compara varianza y sesgo, no solo una estimación."}
    onReset={()=>{setAllocation('3');setHeterogeneity(1);}}
    controls={<>
      <Segmented label={en ? "Number treated out of 12" : "Número de tratados de 12"} value={allocation} onChange={setAllocation} options={[
        {value:'3',label:'3'},{value:'4',label:'4'},{value:'6',label:'6'}]} />
      <Slider label={en ? "Linear heterogeneity h" : "Heterogeneidad lineal h"} min={0} max={1} step={.05} value={heterogeneity} onChange={setHeterogeneity} />
    </>}
    readouts={<>
      <Readout label={en ? "Finite-population ATE" : "ATE finito"} value={num(experiment.ate,3)} />
      <Readout label={en ? "Difference variance" : "Varianza diferencia"} value={num(stats[0].variance,3)} />
      <Readout label={en ? "ANCOVA variance" : "Varianza ANCOVA"} value={num(stats[1].variance,3)} />
      <Readout label={en ? "Lin variance" : "Varianza Lin"} value={num(stats[2].variance,3)} emphasis />
    </>}>
    <p style={paragraph}>{en ? <>The figure covers the {experiment.difference.length} possible assignments with that fixed number treated. Each curve shows the fraction per bin; the vertical line indicates the known ATE of the simulated population.</> : <>La figura recorre las {experiment.difference.length} asignaciones posibles con ese número fijo de tratados. Cada curva muestra la fracción por intervalo; la línea vertical indica el ATE conocido de la población simulada.</>}</p>
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width="100%" height="230" viewBox={'0 0 '+width+' 230'} role="img" aria-label={en ? "Distributions of difference in means, ANCOVA and Lin over all assignments" : "Distribuciones de diferencia de medias, ANCOVA y Lin en todas las asignaciones"}>
        <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--line)" />
        <line x1={left} x2={left} y1={top} y2={bottom} stroke="var(--line)" />
        <line x1={r2(sx(experiment.ate))} x2={r2(sx(experiment.ate))} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="5 4" />
        {histograms.map((hist,i)=><path key={i} d={path(hist)} fill="none" stroke={['var(--viz-1)','var(--viz-2)','var(--viz-3)'][i]} strokeWidth="2.3" strokeDasharray={i===0 ? undefined : i===1 ? '7 4' : '2 4'} />)}
        <text x={left-4} y={top+4} textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(ymax,2)}</text>
        <text x={left-4} y={bottom} textAnchor="end" fontSize="10" fill="var(--ink-2)">0</text>
        {[lo,(lo+hi)/2,hi].map((v,i)=><text key={i} x={r2(sx(v))} y={bottom+16} textAnchor="middle" fontSize="10" fill="var(--ink-2)">{num(v,1)}</text>)}
        <text x={r2((left+right)/2)} y="226" textAnchor="middle" fontSize="11" fill="var(--ink-2)">{en ? "ATE estimate" : "Estimación del ATE"}</text>
      </svg>
    </div>
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem 1rem',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>
      {[en ? 'Difference in means' : 'Diferencia de medias', en ? 'ANCOVA without interaction' : 'ANCOVA sin interacción', en ? 'Lin with interaction' : 'Lin con interacción'].map((label,i)=><span key={label} style={{display:'inline-flex',alignItems:'center',gap:'0.35rem'}}><span aria-hidden="true" style={{width:'1.8rem',borderTop:`3px ${i===0 ? 'solid' : i===1 ? 'dashed' : 'dotted'} ${['var(--viz-1)','var(--viz-2)','var(--viz-3)'][i]}`}} />{label}</span>)}
    </div>
    <div style={{overflowX:'auto'}}>
      <table aria-label={en ? "Bias, variance and mean squared error across all assignments" : "Sesgo, varianza y error cuadrático medio sobre todas las asignaciones"} style={{width:'100%',fontSize:'var(--text-sm)',fontVariantNumeric:'tabular-nums'}}>
        <thead><tr><th>{en ? "Method" : "Método"}</th><th>{en ? "Bias" : "Sesgo"}</th><th>{en ? "Variance" : "Varianza"}</th><th>{en ? "Mean squared error" : "Error cuadrático medio"}</th></tr></thead>
        <tbody>{[(en ? 'Difference' : 'Diferencia'),'ANCOVA','Lin'].map((name,i)=><tr key={name}><th scope="row">{name}</th><td>{num(stats[i].bias,3)}</td><td>{num(stats[i].variance,3)}</td><td>{num(stats[i].mse,3)}</td></tr>)}</tbody>
      </table>
    </div>
    <p style={paragraph}>{en ? <>The population is explicit: X takes 12 equally spaced values from −1.5 to 1.5; q=X²−mean(X²). Define Y(0)=2X+0.4q and Y(1)=1+(2−4h)X+0.2q+0.15X³. Both potential outcomes are known here only because they are simulated. {allocation} treatments are assigned randomly without replacement and the remaining units are controls.</> : <>La población es explícita: X toma 12 valores equiespaciados entre −1,5 y 1,5; q=X²−media(X²). Define Y(0)=2X+0,4q y Y(1)=1+(2−4h)X+0,2q+0,15X³. Ambos resultados potenciales se conocen aquí solo porque son simulados. Se asignan aleatoriamente {allocation} tratamientos sin reemplazo y las demás unidades son controles.</>}</p>
    <p style={paragraph}>{en ? "ANCOVA estimates a common slope for X. Lin centers X at the mean of the whole experimental population and includes a treatment-by-X interaction, equivalent to fitting a line in each group and comparing predictions at that mean. Both adjustments can have finite-sample bias. Equal or improved precision for Lin is an asymptotic result under suitable conditions, not a guarantee for every finite sample or assignment. The table shows both bias and variance; mean squared error is variance plus squared bias." : "ANCOVA estima una pendiente común de X. Lin centra X en la media de toda la población experimental e incluye interacción tratamiento por X, equivalente a ajustar una recta en cada grupo y comparar predicciones en esa media. Ambos ajustes pueden tener sesgo finito. La igualdad o mejora de precisión de Lin es una conclusión asintótica bajo las condiciones apropiadas, no una garantía para cada muestra finita ni cada asignación. La tabla muestra tanto sesgo como varianza; su error cuadrático medio es varianza más sesgo al cuadrado."}</p>
  </Widget>;
}
