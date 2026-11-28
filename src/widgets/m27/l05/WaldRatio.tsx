import { useMemo, useState } from 'react';
import { Readout, Slider, Widget, num, r2, rng, useWidth } from '@/widgets/kit';

const N=50;
const T_MEAN=2.0095752371292392; // t(49), cuantil 0,975
const T_FIELLER=1.9844674545084815; // t(98), cuantil 0,975
type Group = { x:number[]; y:number[] };
type Stats = { x:number; y:number; vx:number; vy:number; cov:number };

function moments(g:Group):Stats {
  const x=g.x.reduce((a,b)=>a+b,0)/N, y=g.y.reduce((a,b)=>a+b,0)/N;
  let vx=0,vy=0,cov=0;
  for(let i=0;i<N;i++) { const dx=g.x[i]-x,dy=g.y[i]-y; vx+=dx*dx; vy+=dy*dy; cov+=dx*dy; }
  return {x,y,vx:vx/(N-1),vy:vy/(N-1),cov:cov/(N-1)};
}

/** Inversión exacta del test t de ΔY−bΔX, con varianza común entre grupos. */
export function fieller(dx:number,dy:number,vx:number,vy:number,cov:number):string {
  const t2=T_FIELLER*T_FIELLER, a=dx*dx-t2*vx, b=-2*dx*dy+2*t2*cov, c=dy*dy-t2*vy;
  const eps=1e-12;
  if(Math.abs(a)<eps) {
    if(Math.abs(b)<eps) return c<=0?'Toda la recta real':'Conjunto vacío';
    const root=-c/b;
    return b>0?`(−∞, ${num(root,2)}]`:`[${num(root,2)}, +∞)`;
  }
  const disc=b*b-4*a*c;
  if(disc<0) return a<0?'Toda la recta real':'Conjunto vacío';
  const low=(-b-Math.sqrt(disc))/(2*a), high=(-b+Math.sqrt(disc))/(2*a);
  const lo=Math.min(low,high),hi=Math.max(low,high);
  return a>0?`[${num(lo,2)}, ${num(hi,2)}]`:`(−∞, ${num(lo,2)}] ∪ [${num(hi,2)}, +∞)`;
}

export default function WaldRatio({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [pi,setPi]=useState(.5), [seed,setSeed]=useState(1);
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const base=useMemo(()=>{
    const random=rng(270500+seed);
    return Array.from({length:2},()=>Array.from({length:N},()=>({v:random.normal(),e:random.normal()})));
  },[seed]);
  const groups:Group[]=base.map((group,z)=>({x:group.map(({v})=>pi*z+v),y:group.map(({v,e})=>pi*z+1.8*v+e)}));
  const s=groups.map(moments), dx=s[1].x-s[0].x, dy=s[1].y-s[0].y;
  const vx=(s[0].vx+s[1].vx)/N,vy=(s[0].vy+s[1].vy)/N,cov=(s[0].cov+s[1].cov)/N;
  const ratio=Math.abs(dx)<1e-9?(english ? 'Undefined' : 'No definido'):num(dy/dx,3);
  const confidenceRaw=fieller(dx,dy,vx,vy,cov);
  const confidence=english ? confidenceRaw.replace('Toda la recta real', 'Entire real line').replace('Conjunto vacío', 'Empty set') : confidenceRaw;
  const firstIncludesZero=Math.abs(dx)<=T_FIELLER*Math.sqrt(vx);

  const panel=(title:string,key:'x'|'y',variance:'vx'|'vy')=>{
    const data=s.map(v=>({mean:v[key],se:Math.sqrt(v[variance]/N)}));
    const lower=Math.min(...data.map(d=>d.mean-T_MEAN*d.se)), upper=Math.max(...data.map(d=>d.mean+T_MEAN*d.se));
    const padding=Math.max(.2,(upper-lower)*.12), min=lower-padding, max=upper+padding;
    const left=55,right=width-22, x=(v:number)=>left+(v-min)/(max-min)*(right-left);
    return <div key={key}>
      <p style={{color:'var(--ink)',fontWeight:600,fontSize:'var(--text-sm)',marginBottom:'.1rem'}}>{title}</p>
      <svg width="100%" height="105" viewBox={`0 0 ${width} 105`} role="img" aria-label={english ? `${title}, group means and t intervals` : `${title}, medias por grupo e intervalos t`}>
        {data.map((d,i)=>{
          const y=25+i*36, lo=d.mean-T_MEAN*d.se, hi=d.mean+T_MEAN*d.se;
          return <g key={i}>
            <text x="48" y={y+4} textAnchor="end" fontSize="11" fill="var(--ink-2)">Z={i}</text>
            <line x1={r2(x(lo))} x2={r2(x(hi))} y1={y} y2={y} stroke={i?'var(--viz-2)':'var(--viz-1)'} strokeWidth="3" />
            <line x1={r2(x(lo))} x2={r2(x(lo))} y1={y-5} y2={y+5} stroke={i?'var(--viz-2)':'var(--viz-1)'} />
            <line x1={r2(x(hi))} x2={r2(x(hi))} y1={y-5} y2={y+5} stroke={i?'var(--viz-2)':'var(--viz-1)'} />
            <circle cx={r2(x(d.mean))} cy={y} r="5" fill={i?'var(--viz-2)':'var(--viz-1)'} />
          </g>;
        })}
        <line x1={left} x2={right} y1="81" y2="81" stroke="var(--line)" />
        <text x={left} y="98" fontSize="10" fill="var(--ink-2)">{num(min,2)}</text>
        <text x={right} y="98" textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(max,2)}</text>
      </svg>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',marginTop:0}}>{english ? <> Means Z=0 and Z=1: {num(data[0].mean,3)} and {num(data[1].mean,3)}. Each bar is an individual 95% t interval.</> : <> Medias Z=0 y Z=1: {num(data[0].mean,3)} y {num(data[1].mean,3)}. Cada barra es un intervalo t individual del 95 %.</>}</p>
    </div>;
  };
  return <Widget layout="bottom" hint={english ? "Reduce the first stage and observe the ratio and its confidence set." : "Reduce la primera etapa y observa qué ocurre con el cociente y su conjunto de confianza."}
    onReset={()=>{setPi(.5);setSeed(1);}}
    controls={<>
      <Slider label={english ? "Population first stage π" : "Primera etapa poblacional π"} min={-.5} max={1} step={.01} value={pi} onChange={setPi} />
      <Slider label={english ? "Seed" : "Semilla"} min={1} max={5} step={1} value={seed} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={english ? "Sample first stage ΔX" : "Primera etapa muestral ΔX"} value={num(dx,3)} />
      <Readout label={english ? "Sample reduced form ΔY" : "Forma reducida muestral ΔY"} value={num(dy,3)} />
      <Readout label="Wald ΔY/ΔX" value={ratio} emphasis />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? <> Two groups of {N} observations: X=πZ+V and Y=X+0.8V+ε, with standard normal V and ε independent of Z and each other. The structural slope is 1. The same disturbances remain when π changes; the observed first stage can differ from π by chance.</> : <> Dos grupos de {N} observaciones: X=πZ+V e Y=X+0,8V+ε, con V y ε normales estándar independientes de Z y entre sí. La pendiente estructural es 1. Las mismas perturbaciones se conservan al mover π; por azar, la primera etapa observada puede diferir de π.</>}</p>
    <div ref={ref} style={{width:'100%',minWidth:0}}>{panel(english ? 'First stage: means of X' : 'Primera etapa: medias de X','x','vx')}{panel(english ? 'Reduced form: means of Y' : 'Forma reducida: medias de Y','y','vy')}</div>
    <p style={{color:'var(--ink)',fontWeight:600,fontSize:'var(--text-sm)'}}>{english ? <> 95% Fieller set for the ratio: {confidence}.</> : <> Conjunto de Fieller al 95 % para el cociente: {confidence}.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? (firstIncludesZero ? 'The difference in X means is compatible with zero at 95% under the model; the ratio set cannot be a bounded interval.' : 'The 95% t interval for the difference in X means excludes zero; that alone does not guarantee that a strong-instrument approximation is adequate.') : firstIncludesZero?'La diferencia de medias de X es compatible con cero al 95 % bajo el modelo; el conjunto para el cociente no puede ser un intervalo acotado.':'La diferencia de medias de X no incluye cero en su intervalo t al 95 %; esto por sí solo no garantiza que la aproximación de instrumento fuerte sea adecuada.'}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "Fieller inverts the two-sided t test of ΔY−bΔX for each b; here it is exact under normality and common group variance. The set may consist of two rays or the entire real line. If ΔX is zero Wald is undefined; near zero it can be huge. Mean bars are not intervals for the ratio." : <> Fieller invierte el contraste t bilateral de ΔY−bΔX para cada b; aquí es exacto bajo normalidad y varianza común entre grupos. El conjunto puede constar de dos rayos o de toda la recta. Si ΔX es cero, Wald no está definido; cerca de cero puede ser enorme. Las barras de las medias no son intervalos del cociente.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "In this generator Z is independent of disturbances and affects Y only through X. These conditions are imposed in simulation; observing a first stage does not establish exclusion or exogeneity in real data." : <> En este generador Z es independiente de las perturbaciones y solo afecta Y a través de X. Estas condiciones se imponen al simular; observar una primera etapa no demuestra exclusión ni exogeneidad en datos reales.</>}</p>
  </Widget>;
}
