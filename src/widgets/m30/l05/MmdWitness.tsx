import {useMemo, useState} from 'react';
import {Widget, Plot, HeatmapImage, PointMark, Draggable, Slider, Readout, LineChart, Legend, rng, num, r2, useThemeTokens, type Vec2} from '@/widgets/kit';

const random = rng(21);
const P: Vec2[] = Array.from({length:16},()=>[r2(random.normal(0,.5)),r2(random.normal(0,.5))]);
const Q: Vec2[] = Array.from({length:16},()=>[r2(random.normal(0,.5)),r2(random.normal(0,.5))]);

/** Testigo empírico y distribución por permutación del estadístico MMD insesgado. */
export default function MmdWitness({ locale = 'es' }: { locale?: 'es' | 'en' }) {
 const en = locale === 'en';
  const [shift,setShift]=useState<Vec2>([1.1,.6]);
  const [sigma,setSigma]=useState(.8);
  const t=useThemeTokens();
  const result=useMemo(()=>{
    const q=Q.map(([x,y])=>[r2(x+shift[0]),r2(y+shift[1])] as Vec2), z=[...P,...q], n=P.length;
    const K=z.map(a=>z.map(b=>Math.exp(-((a[0]-b[0])**2+(a[1]-b[1])**2)/(2*sigma*sigma))));
    const stat=(a:number[],b:number[])=>{
      let aa=0,bb=0,ab=0;
      for(let i=0;i<n;i++) for(let j=0;j<n;j++) {if(i!==j){aa+=K[a[i]][a[j]];bb+=K[b[i]][b[j]];} ab+=K[a[i]][b[j]];}
      return (aa+bb)/(n*(n-1))-2*ab/(n*n);
    };
    const observed=stat(z.map((_,i)=>i).slice(0,n),z.map((_,i)=>i).slice(n));
    const r=rng(19), vals=[] as number[];
    for(let k=0;k<99;k++){const ids=z.map((_,i)=>i);for(let i=ids.length-1;i>0;i--){const j=r.int(0,i);[ids[i],ids[j]]=[ids[j],ids[i]];}vals.push(stat(ids.slice(0,n),ids.slice(n)));}
    return {q, observed, vals, p:(1+vals.filter(v=>v>=observed).length)/100};
  },[shift,sigma]);
  const witness=useMemo(()=> (x:number,y:number)=>{
    const k=(a:Vec2)=>Math.exp(-((x-a[0])**2+(y-a[1])**2)/(2*sigma*sigma));
    return P.reduce((s,a)=>s+k(a),0)/P.length-result.q.reduce((s,a)=>s+k(a),0)/result.q.length;
  },[result.q,sigma]);
  const color=useMemo(()=> (v:number)=>v>.12?t.divPos:v<-.12?t.divNeg:t.divMid,[t]);
  const bins=useMemo(()=>{
    const lo=r2(Math.min(...result.vals,result.observed)-.01), hi=r2(Math.max(...result.vals,result.observed)+.01);
    const counts=Array(12).fill(0);for(const v of result.vals) counts[Math.min(11,Math.floor((v-lo)/(hi-lo)*12))]++;
    return {points:counts.map((v,i)=>[r2(lo+(i+.5)*(hi-lo)/12),v] as [number,number]), domain:[lo,hi] as [number,number]};
  },[result]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Drag the center of Q and change bandwidth. Red indicates more P mass, blue more Q mass." : "Arrastra el centro de Q y cambia el ancho. La región roja indica más masa de P, la azul más masa de Q."} onReset={()=>{setShift([1.1,.6]);setSigma(.8);}} controls={<Slider label={en ? "Kernel bandwidth" : "Ancho del kernel"} min={.2} max={4} step={.1} value={sigma} onChange={setSigma}/>} readouts={<><Readout label={en ? "Unbiased MMD²" : "MMD² insesgado"} value={num(result.observed,3)}/><Readout label={en ? "p from 99 permutations" : "p por 99 permutaciones"} value={num(result.p,2)}/></>}>
    <Legend items={[{label:'P',color:'var(--viz-1)',kind:'dot'},{label:'Q',color:'var(--viz-8)',kind:'dot'}]}/>
    <div style={{maxWidth:480,margin:'0 auto'}}><Plot x={[-3,3]} y={[-3,3]} ariaLabel={en ? "Two samples and their witness function" : "Dos muestras y su función testigo"}>
      <HeatmapImage f={witness} color={color} resolution={55} opacity={.25}/>
      {P.map((p,i)=><PointMark key={'p'+i} at={p} color="var(--viz-1)" r={4}/>)}
      {result.q.map((p,i)=><PointMark key={'q'+i} at={p} color="var(--viz-8)" r={4}/>)}
      <Draggable name={en ? "Center of Q" : "Centro de Q"} value={shift} onChange={setShift} constrain={p=>[Math.max(-2,Math.min(2,p[0])),Math.max(-2,Math.min(2,p[1]))]} color="var(--viz-8)" r={8}/>
    </Plot></div>
    <LineChart series={[{name:(en ? 'Frequency per interval' : 'Frecuencia por intervalo'),points:bins.points,color:'var(--viz-1)'}]} marker={r2(result.observed)} x={{label:'MMD²',domain:bins.domain}} y={{label:(en ? 'Frequency' : 'Frecuencia')}} height={180}/>
    <p>{en ? "The vertical line marks the observed value. The distribution preserves sample sizes and recalculates the same statistic; the unbiased estimator may be negative." : "La línea vertical marca el valor observado. La distribución conserva los tamaños de muestra y recalcula el mismo estadístico; el estimador insesgado puede ser negativo."}</p>
  </Widget>;
}
