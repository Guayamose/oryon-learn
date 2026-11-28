import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num } from '@/widgets/kit';
import { covariance, product, solve } from './lib';

type Modo='absoluta'|'relativa';
/** Actualización normal de Black-Litterman y pesos sin restricción presupuestaria. */
export default function Opiniones({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [modo,setModo]=useState<Modo>('relativa'),[q,setQ]=useState(.04),[conf,setConf]=useState(.5);
  const r=useMemo(()=>{
    const sigma=covariance([.14,.2,.18,.12,.22],.7), mercado=[.25,.25,.2,.15,.15],delta=3,tau=.05;
    const prior=product(sigma,mercado).map(x=>delta*x),p=modo==='absoluta'?[1,0,0,0,0]:[1,-1,0,0,0];
    const cp=product(sigma,p).map(x=>tau*x), pp=p.reduce((s,x,i)=>s+x*prior[i],0), varPrior=p.reduce((s,x,i)=>s+x*cp[i],0);
    const omega=varPrior*(1-conf)/conf;
    const post=prior.map((x,i)=>x+cp[i]*(q-pp)/(varPrior+omega));
    const naive=prior.map((x,i)=>x+p[i]*(q-pp)/(p.reduce((s,z)=>s+z*z,0)));
    const wb=solve(sigma,post).map(x=>x/delta),wn=solve(sigma,naive).map(x=>x/delta);
    return {prior,post,wb,wn,omega};
  },[modo,q,conf]);
  const maxAbs=Math.max(.01,...r.wb.map(Math.abs),...r.wn.map(Math.abs));
  const bar=(v:number,color:string)=>{const w=50*Math.abs(v)/maxAbs;return <div style={{position:'relative',height:16,background:'var(--surface-2)'}}><span style={{position:'absolute',left:'50%',height:'100%',width:1,background:'var(--viz-axis)'}} /><span style={{position:'absolute',left:`${v<0?50-w:50}%`,width:`${w}%`,height:'100%',background:color}} /></div>};
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the view and how much weight it receives. The positions use the same risk estimates and allow cash and short sales." : "Cambia la opinión y su confianza. Las posiciones usan el mismo riesgo y permiten caja y ventas en corto."} onReset={()=>{setModo('relativa');setQ(.04);setConf(.5)}}
    controls={<><Segmented label={en ? "View" : "Opinión"} value={modo} onChange={setModo} options={[{value:'absoluta',label:(en ? "Absolute view on A" : "A absoluta")},{value:'relativa',label:(en ? "A minus B" : "A menos B")}]} /><Slider label={en ? "Return in the view" : "Rendimiento de la opinión"} value={q} min={-.04} max={.12} step={.005} onChange={setQ} format={v=>`${num(100*v,1)} %`} /><Slider label={en ? "Relative confidence" : "Confianza relativa"} value={conf} min={.05} max={.95} step={.05} onChange={setConf} format={v=>`${num(100*v,0)} %`} /></>}
    readouts={<><Readout label={en ? "Posterior means A / B" : "Medias posteriores A / B"} value={`${num(100*r.post[0],2)} / ${num(100*r.post[1],2)} %`} /><Readout label={en ? "View error variance" : "Varianza del error de opinión"} value={num(r.omega,6)} /></>}>
    <p>{en ? "Annual model with five assets, risk aversion 3, prior uncertainty 0.05Σ, and equilibrium weights 25/25/20/15/15%. Confidence sets the share of the shift toward the view, with Ω = prior variance of the view × (1−confidence)/confidence. The unconstrained weights use Σ, so the remainder can stay in cash." : "Modelo anual con cinco activos, aversión 3, incertidumbre previa 0.05Σ y pesos de equilibrio 25/25/20/15/15 %. La confianza es la proporción de desplazamiento de la opinión, con Ω = varianza previa de la opinión × (1−confianza)/confianza. Se usa Σ para construir pesos sin restricciones, de modo que el resto puede quedar en caja."}</p>
    <Legend items={[{label:'Black-Litterman',color:'var(--viz-1)',kind:'area'},{label:(en ? "Direct substitution of the view" : "Opinión insertada directamente"),color:'var(--viz-2)',kind:'area'}]} />
    {r.wb.map((value,i)=><div key={i} style={{display:'grid',gridTemplateColumns:'2rem minmax(0, 1fr) 4.2rem',gap:'0.25rem 0.5rem',alignItems:'center',margin:'0.6rem 0'}}>
      <strong style={{gridRow:'span 2'}}>{'ABCDE'[i]}</strong>{bar(value,'var(--viz-1)')}<span style={{textAlign:'right'}}>{num(value*100,1)} %</span>
      {bar(r.wn[i],'var(--viz-2)')}<span style={{textAlign:'right'}}>{num(r.wn[i]*100,1)} %</span>
    </div>)}
  </Widget>;
}
