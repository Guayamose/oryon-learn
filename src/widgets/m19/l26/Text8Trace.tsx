import { useState } from 'react';
import { Player, Segmented, num, useStepper } from '@/widgets/kit';
import data from './text8-quick.json';

type Criterion='random'|'confidence';
type Count='1'|'4'|'8';
type Trace={nfe:number;text:string;positions?:number[]};
const strings:Record<Criterion,Record<Count,Trace[]>>={
 random:{'1':data.generation.random_1,'4':data.generation.random_4,'8':data.generation.random_8},
 confidence:{'1':data.generation.confidence_1,'4':data.generation.confidence_4,'8':data.generation.confidence_8},
};
const pane={border:'1px solid var(--line)',borderRadius:'.5rem',padding:'.7rem',marginTop:'.7rem'};
const textStyle={display:'block',whiteSpace:'pre-wrap' as const,overflowWrap:'anywhere' as const,fontSize:'var(--text-sm)',margin:'.5rem 0',padding:'.5rem',background:'var(--surface-2)',borderRadius:'.3rem'};
export function Text8Generation(){
 const [criterion,setCriterion]=useState<Criterion>('random'),[count,setCount]=useState<Count>('4');
 const trace=strings[criterion][count],player=useStepper(trace.length,{interval:850}),item=trace[Math.min(player.step,trace.length-1)];
 return <div style={pane}><strong>Experimento real breve en text8</strong>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.45rem 0'}}>Traza precomputada de una red bidireccional entrenada, no inferencia en directo. «·» representa un carácter oculto; el prompt permanece fijo. La red es diminuta y no ha aprendido a producir texto coherente.</p>
  <div style={{display:'flex',flexWrap:'wrap',gap:'.65rem'}}><Segmented label="Pasadas reales" value={count} onChange={v=>{player.reset();setCount(v);}} options={(['1','4','8'] as Count[]).map(value=>({value,label:value}))}/><Segmented label="Orden real" value={criterion} onChange={v=>{player.reset();setCriterion(v);}} options={[{value:'random',label:'Aleatorio'},{value:'confidence',label:'Confianza'}]}/></div>
  <code style={textStyle}>{item.text}</code>
  <Player stepper={player} label={i=>`NFE ${trace[Math.min(i,trace.length-1)].nfe}`}/>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.55rem 0 0'}}>Mismo prompt «{data.prompt}», semilla de generación {data.generation_seed}; se revelan 15 caracteres, una llamada de la red por pasada. El transformer tiene {data.model.masked_parameters.toLocaleString('es-ES')} parámetros, longitud {data.model.length}, {data.model.layers} capas y solo {data.training.masked.effective_updates} actualizaciones con lote {data.training.masked.batch}. La traza depende de la estrategia y del consumo de aleatoriedad. Procedencia: <code>text8-quick.json</code> y <code>masked_language_lab.py</code>.</p>
 </div>;
}
export function Text8Ordering(){
 const player=useStepper(33,{interval:500}),step=player.step,block=data.first_block,seq=block.sequence,mask=step===0?'·'.repeat(seq.length):block.masked_order_trace[step-1].text;
 const ar=seq.slice(0,step)+'·'.repeat(seq.length-step),evals=data.evaluation;
 return <div style={pane}><strong>Medición real en text8: el mismo bloque de test</strong>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.45rem 0'}}>Reconstrucción con teacher forcing: un orden de 32 caracteres para cada red. «·» indica máscara; espacios preservados.</p>
  <span style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>AR, prefijo izquierdo</span><code style={textStyle}>{ar}</code>
  <span style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Enmascarado, orden fijo aleatorio</span><code style={textStyle}>{mask}</code>
  <Player stepper={player} label={i=>`${i} / 32 caracteres`}/>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>En este bloque, NLL AR exacta {num(block.ar_exact_nll,3)} nats; NLL del orden enmascarado mostrado {num(block.masked_order_nll,3)} nats. Esa última es una trayectoria concreta, no la NLL marginal ni la cota promediada.</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>En {evals.blocks} bloques de test separados del entrenamiento, con contexto AR reiniciado con BOS, NLL AR exacta media {num(evals.ar_nll_per_token,4)} nats/carácter y perplejidad {num(evals.ar_ppl_per_token,3)}. El objetivo enmascarado se estimó con {evals.mc_repetitions} sorteos por bloque: {num(evals.masked_nelbo_per_token_mc,4)} ± {num(evals.masked_conditional_mc_standard_error,4)} nats/carácter, error estándar Monte Carlo condicional a esos bloques. Su exponencial estimada es {num(evals.masked_exp_nelbo_mc,3)}; no es una cota determinista en cada ejecución ni la perplejidad exacta del sampler paralelo.</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>Dos redes del mismo tamaño, {data.model.ar_parameters.toLocaleString('es-ES')} parámetros cada una, entrenadas {data.training.ar.effective_updates} actualizaciones con lote {data.training.ar.batch}; los datos de entrenamiento son los {data.split.train} de text8 y el test empieza en el carácter 95 000 000. Es una prueba diminuta, no una conclusión sobre modelos de lenguaje. Fuente y semillas: <code>text8-quick.json</code> y <code>masked_language_lab.py</code>.</p>
 </div>;
}
