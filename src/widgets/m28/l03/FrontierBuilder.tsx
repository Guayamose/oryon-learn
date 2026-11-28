import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, MatrixInput, Slider, Select, Toggle, Readout, Legend, Callout, rng, pct, type Vec2 } from '@/widgets/kit';

const M0 = [0.05, 0.07, 0.09, 0.11, 0.13];
const S0 = [0.10, 0.14, 0.18, 0.22, 0.26];
const R0 = Array.from({length:5},(_,i)=>Array.from({length:5},(_,j)=>i===j ? 1 : 0.2));
function solve(a: number[][], b: number[]): number[] | null {
  const m=a.map((row,i)=>[...row,b[i]]), n=b.length;
  for(let k=0;k<n;k++) {
    let p=k;
    for(let i=k+1;i<n;i++) if(Math.abs(m[i][k])>Math.abs(m[p][k])) p=i;
    if(Math.abs(m[p][k])<1e-12) return null;
    [m[k],m[p]]=[m[p],m[k]];
    const d=m[k][k];
    for(let j=k;j<=n;j++) m[k][j]/=d;
    for(let i=0;i<n;i++) if(i!==k) {const f=m[i][k]; for(let j=k;j<=n;j++) m[i][j]-=f*m[k][j];}
  }
  return m.map(row=>row[n]);
}
function positive(r: number[][]) {
  const n=r.length, l=Array.from({length:n},()=>Array(n).fill(0));
  for(let i=0;i<n;i++) for(let j=0;j<n;j++) if(!Number.isFinite(r[i][j]) || Math.abs(r[i][j]-r[j][i])>1e-8 || (i===j && Math.abs(r[i][j]-1)>1e-8) || Math.abs(r[i][j])>1) return false;
  for(let i=0;i<n;i++) for(let j=0;j<=i;j++) {
    let v=r[i][j]; for(let k=0;k<j;k++) v-=l[i][k]*l[j][k];
    if(i===j) {if(v<=1e-10) return false; l[i][j]=Math.sqrt(v);} else l[i][j]=v/l[j][j];
  }
  return true;
}
function moments(w:number[],mu:number[],cov:number[][]):Vec2 {
  const mean=w.reduce((s,x,i)=>s+x*mu[i],0);
  const variance=w.reduce((s,x,i)=>s+x*cov[i].reduce((t,c,j)=>t+c*w[j],0),0);
  return [Math.sqrt(Math.max(0,variance)),mean];
}
function weights(mu:number[],cov:number[][],target:number,mask:number):number[] | null {
  const ids=mu.map((_,i)=>i).filter(i=>mask & (1<<i));
  if(ids.length===1) return Math.abs(mu[ids[0]]-target)<1e-10 ? mu.map((_,i)=>i===ids[0]?1:0) : null;
  const sub=ids.map(i=>ids.map(j=>cov[i][j]));
  const x=solve(sub,ids.map(()=>1)), y=solve(sub,ids.map(i=>mu[i]));
  if(!x || !y) return null;
  const A=x.reduce((a,b)=>a+b,0), B=y.reduce((a,b)=>a+b,0), C=ids.reduce((s,i,k)=>s+mu[i]*y[k],0), D=A*C-B*B;
  if(D<1e-12) {
    if(ids.some(i=>Math.abs(mu[i]-target)>1e-9)) return null;
    const out=mu.map(()=>0); ids.forEach((id,k)=>out[id]=x[k]/A); return out;
  }
  const subw=x.map((v,k)=>((C-B*target)*v+(A*target-B)*y[k])/D);
  const out=mu.map(()=>0); ids.forEach((id,k)=>out[id]=subw[k]); return out;
}
/** Fronteras de cinco activos calculadas mediante sistemas lineales y conjuntos activos. */
export default function FrontierBuilder({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mu,setMu]=useState<number[]>(M0), [vol,setVol]=useState<number[]>(S0), [corr,setCorr]=useState<number[][]>(R0);
  const [selected,setSelected]=useState('0'), [longOnly,setLongOnly]=useState(false), [rf,setRf]=useState(.02);
  const valid=positive(corr);
  const data=useMemo(()=>{
    if(!valid) return null;
    const cov=corr.map((row,i)=>row.map((r,j)=>r*vol[i]*vol[j]));
    const targets=Array.from({length:61},(_,i)=>Math.min(...mu)+(Math.max(...mu)-Math.min(...mu))*i/60);
    const curve:Vec2[]=[];
    for(const m of targets) {
      let candidates: number[][]=[];
      if(longOnly) {
        for(let mask=1;mask<32;mask++) {const w=weights(mu,cov,m,mask); if(w && w.every(x=>x>=-1e-8)) candidates.push(w);}
      } else {const w=weights(mu,cov,m,31); if(w) candidates=[w];}
      if(candidates.length) {candidates.sort((a,b)=>moments(a,mu,cov)[0]-moments(b,mu,cov)[0]); curve.push(moments(candidates[0],mu,cov));}
    }
    const gen=rng(2803), cloud:Vec2[]=[];
    for(let k=0;k<100;k++) {const v=mu.map(()=>-Math.log(Math.max(gen.uniform(),1e-12))); const s=v.reduce((a,b)=>a+b,0); cloud.push(moments(v.map(x=>x/s),mu,cov));}
    const inv1=solve(cov,mu.map(()=>1)), inva=solve(cov,mu.map(x=>x-rf));
    const gmv=inv1 ? moments(inv1.map(v=>v/inv1.reduce((a,b)=>a+b,0)),mu,cov) : null;
    const sum=inva?.reduce((a,b)=>a+b,0) ?? 0;
    const tangency=inva && sum>0 ? moments(inva.map(v=>v/sum),mu,cov) : null;
    return {curve,cloud,gmv,tangency};
  },[mu,vol,corr,rf,longOnly,valid]);
  const idx=Number(selected);
  const update=(arr:number[],setter:(x:number[])=>void,v:number)=>setter(arr.map((x,i)=>i===idx?v:x));
  return <Widget locale={locale} layout="bottom" hint={en ? "Edit an asset or the correlation matrix, which must be symmetric and positive definite. Compare the long-only and unconstrained frontiers." : "Edita un activo o la matriz; la matriz debe ser simétrica y definida positiva. Compara la frontera sin cortos con la libre."} onReset={()=>{setMu(M0);setVol(S0);setCorr(R0);setSelected('0');setLongOnly(false);setRf(.02);}}
    controls={<><Select label={en ? "Asset to edit" : "Activo editable"} value={selected} onChange={setSelected} options={mu.map((_,i)=>({value:String(i),label:`${en ? 'Asset' : 'Activo'} ${i+1}`}))} /><Slider label={en ? "Annual mean" : "Media anual"} value={mu[idx]} min={0.01} max={0.2} step={0.005} onChange={v=>update(mu,setMu,v)} format={pct} /><Slider label={en ? "Annual volatility" : "Volatilidad anual"} value={vol[idx]} min={0.05} max={0.3} step={0.01} onChange={v=>update(vol,setVol,v)} format={pct} /><Slider label={en ? "Risk-free rate" : "Tipo sin riesgo"} value={rf} min={0} max={0.04} step={0.005} onChange={setRf} format={pct} /><Toggle label={en ? "Long only" : "Sin cortos"} checked={longOnly} onChange={setLongOnly} /><div>{en ? "Correlation matrix" : "Matriz de correlación"}</div><MatrixInput value={corr} onChange={setCorr} step={0.05} name={en ? "Correlations" : "Correlaciones"} />{!valid && <Callout tone="warn">{en ? "The matrix must be symmetric and positive definite, with ones on its diagonal." : "La matriz debe ser simétrica, con diagonal uno y definida positiva."}</Callout>}</>}
    readouts={data ? <><Readout label={en ? "Unconstrained GMV: volatility" : "GMV libre: volatilidad"} value={data.gmv ? pct(data.gmv[0]) : (en ? "Undefined" : "No definida")} /><Readout label={en ? "Unconstrained tangency: mean" : "Tangente libre: media"} value={data.tangency ? pct(data.tangency[1]) : (en ? "Undefined" : "No definida")} /></> : undefined}>
    <Legend items={[{label:(en ? "Long-only portfolios" : "Carteras sin cortos"),color:'var(--ink-3)',kind:'dot'},{label:longOnly?(en ? "Long-only frontier" : "Frontera sin cortos"):(en ? "Unconstrained frontier" : "Frontera libre"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Unconstrained GMV" : "GMV libre"),color:'var(--viz-2)',kind:'dot'},{label:(en ? "Unconstrained tangency portfolio and line" : "Tangente y línea libres"),color:'var(--viz-5)',kind:'line'}]} />
    <Plot x={[-0.05,0.45]} y={[-0.02,0.22]} equal={false} height={300} xLabel={en ? "Volatility σ" : "Volatilidad σ"} yLabel={en ? "Mean μ" : "Media μ"} ariaLabel={en ? "Efficient frontier and portfolio sample" : "Frontera y nube de carteras"}>
      {data?.cloud.map((p,i)=><PointMark key={i} at={p} color="var(--ink-3)" r={4} />)}
      {data && <Curve points={data.curve} color="var(--viz-1)" width={2.5} />}
      {data?.gmv && <PointMark at={data.gmv} color="var(--viz-2)" r={5} />}
      {data?.tangency && <Segment from={[0,rf]} to={[.45,rf+.45*(data.tangency[1]-rf)/data.tangency[0]]} color="var(--viz-5)" dashed />}
      {data?.tangency && <PointMark at={data.tangency} color="var(--viz-5)" r={5} />}
    </Plot>
  </Widget>;
}
