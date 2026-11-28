import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Widget, num, r2 } from '@/widgets/kit';
import { metaArena, type MetaBase, type MetaEffect } from './MetaEngine';

function Panel({name,grid,truth,values,mse,minY,maxY,effect,english}: {
  name:string; grid:number[]; truth:number[]; values:number[]; mse:number;
  minY:number; maxY:number; effect:MetaEffect; english:boolean;
}) {
  const sx=(x:number)=>42+(x+1)*129;
  const sy=(y:number)=>145-(y-minY)/(maxY-minY)*125;
  const points=(v:number[])=>grid.map((x,i)=>`${r2(sx(x))},${r2(sy(v[i]))}`).join(' ');
  const truePoints:string[]=[];
  grid.forEach((x,i)=>{
    if(effect==='step' && i>0 && x===0) truePoints.push(`${r2(sx(0))},${r2(sy(truth[i-1]))}`);
    truePoints.push(`${r2(sx(x))},${r2(sy(truth[i]))}`);
  });
  return <div style={{minWidth:0}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:'.5rem',fontSize:'var(--text-sm)',color:'var(--ink)'}}>
      <strong>{name}-learner</strong><span>{english ? 'MSE' : 'ECM'}: {num(mse,3)}</span>
    </div>
    <svg viewBox="0 0 320 172" width="100%" role="img" aria-label={english ? `${name}-learner: estimated versus true effect, mean squared error ${num(mse,3)}` : `${name}-learner: efecto estimado frente al efecto verdadero, error cuadrático medio ${num(mse,3)}`}>
      {[0,.5,1].map(f=>{
        const v=minY+(maxY-minY)*f;
        return <g key={f}>
          <line x1="42" x2="300" y1={r2(sy(v))} y2={r2(sy(v))} stroke="var(--viz-grid)" />
          <text x="37" y={r2(sy(v)+3)} textAnchor="end" fill="var(--viz-text)" fontSize="9">{num(v,1)}</text>
        </g>;
      })}
      {[-1,0,1].map(x=><text key={x} x={r2(sx(x))} y="160" textAnchor="middle" fill="var(--viz-text)" fontSize="10">{x}</text>)}
      <polyline points={truePoints.join(' ')} fill="none" stroke="var(--viz-text)" strokeWidth="2" strokeDasharray="5 3" />
      <polyline points={points(values)} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" />
      <text x="300" y="171" textAnchor="end" fill="var(--viz-text)" fontSize="10">X</text>
    </svg>
  </div>;
}

export default function MetaLearnerArena({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [n,setN]=useState('400');
  const [p,setP]=useState('0.5');
  const [effect,setEffect]=useState<MetaEffect>('linear');
  const [base,setBase]=useState<MetaBase>('complex');
  const arena=useMemo(()=>metaArena(Number(n),Number(p),effect,base),[n,p,effect,base]);
  const all=[...arena.truth,...arena.curves.flatMap(c=>c.values)];
  const lo=Math.min(...all),hi=Math.max(...all),pad=Math.max(.15,(hi-lo)*.08);
  const minY=lo-pad,maxY=hi+pad;
  const textStyle={color:'var(--ink-2)',fontSize:'var(--text-sm)',lineHeight:1.5};
  const reset=()=>{setN('400');setP('0.5');setEffect('linear');setBase('complex');};
  return <Widget layout="bottom" onReset={reset}
    hint={english ? "Change heterogeneity, baseline response and balance to compare the five fits." : "Cambia la heterogeneidad, la respuesta base y el equilibrio para comparar los cinco ajustes."}
    controls={<div style={{display:'grid',gridColumn:'1 / -1',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',gap:'0.8rem 1rem'}}>
      <Segmented label={english ? "True effect" : "Efecto verdadero"} value={effect} onChange={setEffect} options={[
        {value:'constant',label:english ? 'Constant' : 'Constante'},{value:'linear',label:english ? 'Linear' : 'Lineal'},{value:'step',label:english ? 'Step' : 'Escalón'}]} />
      <Segmented label={english ? "Baseline response" : "Respuesta base"} value={base} onChange={setBase} options={[
        {value:'simple',label:'Simple'},{value:'complex',label:english ? 'Wavy' : 'Sinuosa'}]} />
      <Segmented label={english ? "Randomized treatment" : "Tratamiento aleatorizado"} value={p} onChange={setP} options={[
        {value:'0.2',label:'20 %'},{value:'0.5',label:'50 %'}]} />
      <Segmented label={english ? "Sample size" : "Tamaño muestral"} value={n} onChange={setN} options={['160','400','1000'].map(value=>({value,label:value}))} />
    </div>}
    readouts={<>
      <Readout label={english ? "Treated" : "Tratados"} value={`${arena.nTreated}`} />
      <Readout label={english ? "Controls" : "Controles"} value={`${arena.nControl}`} />
      <Readout label={english ? "Penalty λ" : "Penalización λ"} value={num(arena.lambda,2)} />
      <Readout label={english ? "Seed" : "Semilla"} value="2727" />
    </>}>
    <p style={textStyle}>{english ? "Simulate X uniform on [−1,1], random treatment with probability p, and Y = m₀(X) + T·τ(X) + ε, with normal ε of standard deviation 0.65. Baseline response is 0.5X, with or without sin(3πX). The same seed is used in all scenarios." : <> Simulamos X uniforme en [−1,1], tratamiento aleatorio con probabilidad p y resultado Y = m₀(X) + T·τ(X) + ε, con ε normal de desviación 0,65. La respuesta base es 0,5X, con o sin sen(3πX). Usamos la misma semilla en todos los escenarios.</>}</p>
    <Legend items={[{label:english ? 'True CATE' : 'CATE verdadero',color:'var(--viz-text)',kind:'dash'}, {label:english ? 'Estimated CATE' : 'CATE estimado',color:'var(--viz-1)',kind:'line'}]} />
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',gap:'1rem'}}>
      {arena.curves.map(c=><Panel english={english} key={c.name} name={c.name} grid={arena.grid} truth={arena.truth} values={c.values} mse={c.mse} minY={minY} maxY={maxY} effect={effect} />)}
    </div>
    <p style={textStyle}>{english ? "All five use a common radial basis and penalized regression. S penalizes interactions with T, including its intercept; T fits each arm separately. X combines pseudo-effects with weights p and 1−p. R and DR use out-of-fold nuisance models; propensity p is known by design." : <> Los cinco usan una base común de funciones radiales y regresión penalizada. En S se penalizan las interacciones con T, incluido su intercepto; T ajusta cada brazo por separado. X combina pseudoefectos con pesos p y 1−p. R y DR usan modelos auxiliares ajustados fuera de pliegue; la propensión p es conocida por el diseño.</>}</p>
    <p style={textStyle}>{english ? "MSE averages error against true CATE at 101 grid points without using training outcomes for evaluation. Truth is known only because the mechanism is simulated. The chosen basis may smooth the step; none of these comparisons makes one method a universal winner." : <> El ECM promedia el error frente al CATE verdadero en 101 puntos de una rejilla, sin emplear resultados de entrenamiento para evaluarlo. Esta verdad se conoce solo porque simulamos el mecanismo. El escalón puede quedar suavizado por la base elegida; ninguna de estas comparaciones convierte un método en ganador universal.</>}</p>
  </Widget>;
}
