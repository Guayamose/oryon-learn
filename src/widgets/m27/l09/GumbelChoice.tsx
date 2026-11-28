import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, pct, r2, rng } from '@/widgets/kit';

type Noise='gumbel'|'normal';
const NAMES=['A','B','C'], COLORS=['var(--viz-1)','var(--viz-2)','var(--viz-3)'];
const Z=1.959963984540054;

/** P(j) para Gumbel independiente con escala común positiva. */
export function softmax(values:number[],scale:number):number[] {
  const max=Math.max(...values), weights=values.map(v=>Math.exp((v-max)/scale)), sum=weights.reduce((a,b)=>a+b,0);
  return weights.map(v=>v/sum);
}

function wilson(k:number,n:number):[number,number] {
  const p=k/n,z2=Z*Z,den=1+z2/n,center=(p+z2/(2*n))/den;
  const half=Z*Math.sqrt(p*(1-p)/n+z2/(4*n*n))/den;
  return [center-half,center+half];
}

/** Elecciones de N decisores con perturbaciones independientes y semilla fija. */
export function simulateChoice(values:number[],scale:number,n:number,seed:number,kind:Noise) {
  const random=rng(seed), counts=[0,0,0], sigma=scale*Math.PI/Math.sqrt(6);
  for(let i=0;i<n;i++) {
    let best=-Infinity,chosen=0;
    for(let j=0;j<3;j++) {
      let noise:number;
      if(kind==='normal') noise=sigma*random.normal();
      else {
        let u=0;while(u===0)u=random.uniform();
        noise=-scale*Math.log(-Math.log(u));
      }
      const utility=values[j]+noise;
      if(utility>best) {best=utility;chosen=j;}
    }
    counts[chosen]++;
  }
  return counts.map(count=>({count,prob:count/n,interval:wilson(count,n)}));
}

export default function GumbelChoice({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [a,setA]=useState(.8),[b,setB]=useState(.2),[c,setC]=useState(-.3);
  const [scale,setScale]=useState(1),[n,setN]=useState(8000),[seed,setSeed]=useState(1);
  const [kind,setKind]=useState<Noise>('gumbel');
  const values=[a,b,c];
  const theoretical=useMemo(()=>softmax(values,scale),[a,b,c,scale]);
  const sim=useMemo(()=>simulateChoice(values,scale,n,270900+seed,kind),[a,b,c,scale,n,seed,kind]);
  return <Widget layout="bottom" hint={english ? "Compare frequencies and intervals with softmax; then change the noise distribution." : "Compara las frecuencias y sus intervalos con la softmax; cambia después la distribución del ruido."}
    onReset={()=>{setA(.8);setB(.2);setC(-.3);setScale(1);setN(8000);setSeed(1);setKind('gumbel');}}
    controls={<>
      <Segmented label={english ? "Noise distribution" : "Distribución del ruido"} value={kind} onChange={setKind} options={[
        {value:'gumbel',label:'Gumbel iid'},{value:'normal',label:'Normal iid'}]} />
      <Slider label={english ? "Utility A" : "Utilidad A"} value={a} min={-2} max={2} step={.1} onChange={setA} />
      <Slider label={english ? "Utility B" : "Utilidad B"} value={b} min={-2} max={2} step={.1} onChange={setB} />
      <Slider label={english ? "Utility C" : "Utilidad C"} value={c} min={-2} max={2} step={.1} onChange={setC} />
      <Slider label={english ? "Gumbel scale s" : "Escala Gumbel s"} value={scale} min={.25} max={2} step={.25} onChange={setScale} format={v=>num(v,2)} />
      <Slider label={english ? "Simulated choices" : "Decisiones simuladas"} value={n} min={2000} max={16000} step={2000} onChange={setN} />
      <Slider label={english ? "Seed" : "Semilla"} value={seed} min={1} max={5} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={english ? "Gumbel scale s" : "Escala Gumbel s"} value={num(scale,2)} />
      <Readout label={english ? "Equivalent normal standard deviation" : "Desviación típica normal equivalente"} value={num(scale*Math.PI/Math.sqrt(6),3)} />
      <Readout label={english ? "Choices" : "Decisiones"} value={String(n)} />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "Each decision maker chooses the largest utility Vⱼ+εⱼ. Bars are simulated frequencies; marks show exact softmax for the Gumbel model. Segments show 95% Wilson intervals for individual frequencies, not simultaneous intervals." : <> Cada decisor elige la mayor utilidad Vⱼ+εⱼ. Las barras son las frecuencias simuladas; las marcas indican la softmax exacta del modelo Gumbel. Los segmentos señalan intervalos Wilson del 95 % para cada frecuencia, no intervalos simultáneos.</>}</p>
    <div aria-label={english ? "Choice frequencies, intervals and logit probabilities" : "Frecuencias de elección, intervalos y probabilidades logit"}>
      {sim.map((row,i)=>{
        const [lo,hi]=row.interval,reference=theoretical[i];
        return <div key={NAMES[i]} style={{margin:'.9rem 0'}}>
          <div style={{display:'flex',flexWrap:'wrap',justifyContent:'space-between',gap:'.3rem',color:'var(--ink)',fontSize:'var(--text-sm)'}}>
            <strong>{english ? 'Alternative' : 'Alternativa'} {NAMES[i]}</strong><span>{pct(row.prob,2)}; {english ? 'CI' : 'IC'} [{pct(lo,2)}, {pct(hi,2)}]</span>
          </div>
          <div style={{height:'1.6rem',position:'relative',marginTop:'.2rem'}}>
            <div style={{position:'absolute',top:'50%',left:0,right:0,height:3,background:'var(--line)',transform:'translateY(-50%)'}} />
            <div style={{position:'absolute',top:'50%',left:0,width:`${r2(100*row.prob)}%`,height:7,background:COLORS[i],opacity:.5,transform:'translateY(-50%)'}} />
            <div style={{position:'absolute',top:'50%',left:`${r2(100*lo)}%`,width:`${r2(100*(hi-lo))}%`,height:4,background:COLORS[i],transform:'translateY(-50%)'}} />
            <div style={{position:'absolute',top:'50%',left:`${r2(100*row.prob)}%`,width:10,height:10,borderRadius:'50%',background:COLORS[i],transform:'translate(-50%, -50%)'}} />
            <div style={{position:'absolute',top:'5%',left:`${r2(100*reference)}%`,height:'90%',width:2,background:'var(--ink)',transform:'translateX(-50%)'}} />
          </div>
          <div style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{english ? 'Exact logit' : 'Logit exacto'}: {pct(reference,2)} · {english ? 'simulated choices' : 'elecciones simuladas'}: {row.count}</div>
        </div>;
      })}
      <div style={{display:'flex',justifyContent:'space-between',color:'var(--ink-2)',fontSize:'var(--text-xs)'}}><span>0 %</span><span>100 %</span></div>
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "For iid Gumbel location 0 and scale s, P(j)=exp(Vⱼ/s)/Σₖexp(Vₖ/s). Simulation uses ε=−s log(−log U), with independent uniform U. The common utility level is irrelevant: only differences relative to scale matter." : <> Con Gumbel iid de localización 0 y escala s, P(j)=exp(Vⱼ/s)/Σₖexp(Vₖ/s). La simulación usa ε=−s log(−log U), con U uniforme independiente. El nivel común de utilidad es irrelevante: solo importan diferencias en relación con la escala.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "With iid zero-mean normal noise, σ=πs/√6 matches Gumbel marginal variance π²s²/6. Bars then estimate multinomial probit probabilities; marks remain the logit reference, not exact probabilities for the normal model. Matching variances does not match distributions or choice probabilities." : <> Con ruido normal iid de media cero, σ=πs/√6 iguala la varianza marginal de Gumbel, π²s²/6. Las barras entonces estiman probabilidades de un probit multinomial; las marcas siguen siendo la referencia logit, no probabilidades exactas del modelo normal. Igualar varianzas no iguala las distribuciones ni sus probabilidades de elección.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "The simulation assumes disturbances independent across alternatives and decision makers with the same scale for each alternative. Changing seed changes Monte Carlo error; an individual interval can miss its probability in a particular sample." : <> La simulación supone perturbaciones independientes entre alternativas y decisores, con la misma escala en cada alternativa. Cambiar la semilla altera el error de Monte Carlo; un intervalo individual puede no cubrir su probabilidad en una muestra concreta.</>}</p>
  </Widget>;
}
