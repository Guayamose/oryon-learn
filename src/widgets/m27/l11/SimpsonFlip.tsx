import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, pct } from '@/widgets/kit';

type Graph='confounder'|'mediator';
type Inputs={pT:number;z0:number;z1:number;easy:number;hard:number;effect:number};
type Result={pZ:number;observed:number[];intervened:number[];rates:number[][];support:boolean[][];positivity:boolean};

/** Una misma ley observada con dos modelos causales y cirugías distintas. */
export function simpsonModel({pT,z0,z1,easy,hard,effect}:Inputs,graph:Graph):Result {
  const pZ=(1-pT)*z0+pT*z1;
  const rates=[[easy,hard],[easy+effect,hard+effect]];
  const observed=[(1-z0)*rates[0][0]+z0*rates[0][1],(1-z1)*rates[1][0]+z1*rates[1][1]];
  const intervened=graph==='mediator'?observed:[
    (1-pZ)*rates[0][0]+pZ*rates[0][1],(1-pZ)*rates[1][0]+pZ*rates[1][1]];
  const support=[[z0<1,z0>0],[z1<1,z1>0]];
  const positivity=(!(pZ<1)||support[0][0]&&support[1][0])&&(!(pZ>0)||support[0][1]&&support[1][1]);
  return {pZ,observed,intervened,rates,support,positivity};
}

function Bars({label,values}:{label:string;values:number[]}) {
  return <div style={{display:'grid',gridTemplateColumns:'minmax(5.2rem, 1fr) minmax(0, 3fr)',gap:'.3rem .7rem',alignItems:'center',margin:'.5rem 0'}}>
    <div style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}>{label}</div>
    <div style={{display:'grid',gap:'.25rem',minWidth:0}}>
      {values.map((v,i)=><div key={i} style={{display:'flex',alignItems:'center',gap:'.5rem'}}>
        <div style={{height:'.55rem',flex:'1 1 auto',background:'var(--surface-3)',minWidth:0,borderRadius:'.25rem'}}>
          <div style={{width:`${Math.round(v*10000)/100}%`,height:'100%',background:i===0?'var(--viz-1)':'var(--viz-2)',borderRadius:'.25rem'}} />
        </div>
        <span style={{fontVariantNumeric:'tabular-nums',fontSize:'.75rem',color:'var(--ink)',width:'3.6rem',textAlign:'right'}}>{pct(v,1)}</span>
      </div>)}
    </div>
  </div>;
}

/** Simpson: la tabla es la misma, el grafo cambia el cálculo causal. */
export default function SimpsonFlip() {
  const [graph,setGraph]=useState<Graph>('confounder');
  const [pT,setPT]=useState(.5),[z0,setZ0]=useState(.1),[z1,setZ1]=useState(.9);
  const [easy,setEasy]=useState(.9),[hard,setHard]=useState(.5),[effect,setEffect]=useState(.05);
  const model=useMemo(()=>simpsonModel({pT,z0,z1,easy,hard,effect},graph),[pT,z0,z1,easy,hard,effect,graph]);
  const observedDifference=model.observed[1]-model.observed[0];
  const causalDifference=model.intervened[1]-model.intervened[0];
  const identified=graph==='mediator'||model.positivity;
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  const cell={padding:'.35rem .2rem',whiteSpace:'nowrap' as const};
  return <Widget layout="bottom" hint="Mueve la composición de cada grupo y cambia el grafo; observa qué pesos usa cada intervención."
    onReset={()=>{setGraph('confounder');setPT(.5);setZ0(.1);setZ1(.9);setEasy(.9);setHard(.5);setEffect(.05);}}
    controls={<>
      <Segmented label="Papel causal de Z" value={graph} onChange={setGraph} options={[
        {value:'confounder',label:'Confusor previo'},{value:'mediator',label:'Mediador posterior'}]} />
      <Slider label="Fracción con T=1" min={.05} max={.95} step={.05} value={pT} onChange={setPT} />
      <Slider label="Fracción Z=1 entre T=0" min={0} max={1} step={.05} value={z0} onChange={setZ0} />
      <Slider label="Fracción Z=1 entre T=1" min={0} max={1} step={.05} value={z1} onChange={setZ1} />
      <Slider label="Éxito base con Z=0" min={.7} max={.9} step={.05} value={easy} onChange={setEasy} />
      <Slider label="Éxito base con Z=1" min={.3} max={.5} step={.05} value={hard} onChange={setHard} />
      <Slider label="Efecto de T en cada estrato" min={-.1} max={.1} step={.01} value={effect} onChange={setEffect} />
    </>}
    readouts={<>
      <Readout label="Diferencia observada" value={num(observedDifference,3)} />
      <Readout label={identified?'Diferencia causal identificada':'Diferencia en este SCM'} value={num(causalDifference,3)} emphasis />
      <Readout label="Fracción global Z=1" value={pct(model.pZ,1)} />
    </>}>
    <p style={paragraph}>Z=0 y Z=1 representan dos tipos de caso. La tabla se mantiene al cambiar de grafo: las tasas condicionadas y la mezcla observada no dicen por sí solas si Z es anterior al tratamiento o una consecuencia de él.</p>
    <div style={{overflowX:'auto'}}><table aria-label="Tasas de éxito y composición observada" style={{width:'100%',fontSize:'.75rem',fontVariantNumeric:'tabular-nums'}}>
      <thead><tr><th style={cell}>Grupo</th><th style={cell}>Éxito T=0</th><th style={cell}>Éxito T=1</th><th style={cell}>P(Z|T=0)</th><th style={cell}>P(Z|T=1)</th></tr></thead>
      <tbody>{[0,1].map(z=><tr key={z}><th scope="row" style={cell}>Z={z}</th>
        {[0,1].map(t=><td key={t} style={cell}>{model.support[t][z]?pct(model.rates[t][z],0):'Sin datos'}</td>)}
        <td style={cell}>{pct(z===0?1-z0:z0,0)}</td><td style={cell}>{pct(z===0?1-z1:z1,0)}</td></tr>)}
        <tr><th scope="row" style={cell}>Total</th><td style={cell}>{pct(model.observed[0],1)}</td><td style={cell}>{pct(model.observed[1],1)}</td><td style={cell}>100 %</td><td style={cell}>100 %</td></tr>
      </tbody>
    </table></div>
    <Bars label="Observado" values={model.observed} />
    <Bars label={identified?'Intervención':'Intervención del SCM'} values={model.intervened} />
    <Legend items={[{label:'T=0',color:'var(--viz-1)'},{label:'T=1',color:'var(--viz-2)'}]} />
    <p style={paragraph}>Modelo: primero fija P(T=1) y las dos mezclas P(Z=1|T). Las tasas de éxito son {pct(easy,1)} y {pct(hard,1)} con T=0; con T=1 se suma {num(effect,2)} en cada estrato. Cada Y es Bernoulli con la tasa correspondiente. El agregado observado usa P(Z|T=t), por eso puede invertir el signo común de los estratos.</p>
    {graph==='confounder'?<p style={paragraph}>Grafo Z→T, Z→Y, T→Y. La intervención corta Z→T y mantiene P(Z=1)={(pct(model.pZ,1))}. Con positividad y ausencia de confusión adicional, P(Y|do(T=t)) es la media de las tasas de ese tratamiento con los mismos pesos P(Z), no los observados P(Z|T=t). Se reconstruye P(T|Z) con la regla de Bayes para que la tabla conjunta sea la misma.</p>:
      <p style={paragraph}>Grafo T→Z→Y y T→Y. La intervención corta las causas de T, pero conserva el mecanismo P(Z|T=t): el efecto total promedia con esos pesos propios de cada tratamiento. En este SCM no hay confusión de T con Y, así que coincide con el agregado observado; ajustar ambos grupos a P(Z) respondería a otra pregunta, no al efecto total.</p>}
    {!model.positivity && graph==='confounder' && <p style={paragraph}><strong>Falta positividad:</strong> algún estrato con población no tiene observaciones de ambos tratamientos. Mostramos la intervención del SCM completo porque conocemos su mecanismo incluso en las celdas vacías; la tabla por sí sola no identifica el efecto sin restricciones adicionales, como suponer el mismo efecto en todos los estratos. Las celdas vacías se marcan «Sin datos».</p>}
    {graph==='mediator' && !model.positivity && <p style={paragraph}>Algunos pares T,Z no aparecen. La falta de positividad dentro de un mediador no impide aquí calcular el efecto total: en este modelo T está no confundido y los estratos imposibles tienen peso cero bajo el tratamiento correspondiente.</p>}
    <p style={paragraph}>Las dos construcciones suponen ruidos independientes y el mecanismo de Y indicado. Comparten toda la distribución observacional, pero pueden producir efectos causales distintos. Identificar qué grafo representa el problema exige conocimiento temporal y sustantivo, no solo la tabla.</p>
  </Widget>;
}
