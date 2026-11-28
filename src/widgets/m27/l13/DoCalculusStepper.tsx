import { useState } from 'react';
import { Button, Readout, Segmented, Select, Widget, r2, useWidth } from '@/widgets/kit';
import { activePath, ancestors, examples, expand, mutilate } from './do-graph';

type Rule='1'|'2'|'3';
const expression=(actions:string[],obs:string[])=>`P(Y${actions.length||obs.length?' | '+[...actions.map(n=>`do(${n})`),...obs].join(', '):''})`;

/** Comprueba cada regla sobre la expansión latente del grafo mutilado. */
export default function DoCalculusStepper({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en = locale === 'en';
  const [graphId,setGraphId]=useState('frontdoor');
  const [actions,setActions]=useState<string[]>(['X']);
  const [obs,setObs]=useState<string[]>([]);
  const [z,setZ]=useState('X');
  const [rule,setRule]=useState<Rule>('2');
  const [history,setHistory]=useState<string[]>([]);
  const [ref,width]=useWidth<HTMLDivElement>(640,300);
  const graph=examples.find(g=>g.id===graphId)!, full=expand(graph);
  const chosenAction=actions.includes(z),chosenObs=obs.includes(z);
  const compatible=rule==='1'?!chosenAction:rule==='2'?(chosenAction||chosenObs):!chosenObs;
  const baseActions=rule==='1'?actions:actions.filter(n=>n!==z), w=obs.filter(n=>n!==z);
  const baseEdges=mutilate(full.edges,baseActions,[]);
  const zAncestor=ancestors(w,baseEdges).has(z);
  const bar=rule==='3'&&!zAncestor?[...baseActions,z]:baseActions;
  const under=rule==='2'?[z]:[];
  const tested=mutilate(full.edges,bar,under);
  const condition=[...baseActions,...w];
  const witness=activePath(full.nodes,tested,'Y',z,condition);
  const applies=compatible&&!witness;
  const formula=expression(actions,obs);
  const apply=()=>{
    if(!applies)return;
    let nextA=[...actions],nextO=[...obs];
    if(rule==='1')nextO=chosenObs?obs.filter(n=>n!==z):[...obs,z];
    if(rule==='2') {if(chosenAction){nextA=actions.filter(n=>n!==z);nextO=[...obs,z];}else{nextO=obs.filter(n=>n!==z);nextA=[...actions,z];}}
    if(rule==='3')nextA=chosenAction?actions.filter(n=>n!==z):[...actions,z];
    setHistory(h=>[...h,`${formula} = ${expression(nextA,nextO)} (${en ? "rule" : "regla"} ${rule})`]);setActions(nextA);setObs(nextO);
  };
  const reset=()=>{setGraphId('frontdoor');setActions(['X']);setObs([]);setZ('X');setRule('2');setHistory([]);};
  const changeGraph=(id:string)=>{setGraphId(id);setActions(['X']);setObs([]);setZ('X');setHistory([]);};
  const pos=(n:string):[number,number]=>{
    if(n.startsWith('U'))return [width*.5,28];
    if(n==='C')return [width*.13,35];
    if(n==='X')return [width*.13,150];
    if(n==='M')return [width*.5,88];
    return [width*.87,150];
  };
  return <Widget locale={locale} layout="bottom" onReset={reset} hint={en ? "Choose a variable and rule; inspect the mutilated graph before applying it." : "Elige variable y regla; inspecciona el grafo mutilado antes de aplicar."}
    controls={<><Select label={en ? "Graph" : "Grafo"} value={graphId} options={examples.map(g=>({value:g.id,label:en ? ({chain:'Unconfounded chain',frontdoor:'Frontdoor with latent confounding',conf:'Observed confounder',bow:'Bow: effect and confounding'} as Record<string,string>)[g.id] : g.name}))} onChange={changeGraph}/><Select label={en ? "Rule variable Z" : "Variable Z de la regla"} value={z} options={graph.nodes.filter(n=>n!=='Y').map(n=>({value:n,label:n}))} onChange={setZ}/><Segmented label={en ? "Rule" : "Regla"} value={rule} options={[{value:'1',label:'1'},{value:'2',label:'2'},{value:'3',label:'3'}]} onChange={setRule}/><Button onClick={apply} disabled={!applies} variant="primary">{en ? "Apply rule" : "Aplicar regla"}</Button></>}
    readouts={<><Readout label={en ? "Current expression" : "Expresión actual"} value={formula} emphasis/><Readout label={en ? "Graphical condition" : "Condición gráfica"} value={!compatible?(en ? 'Incompatible operation' : 'Operación incompatible'):witness?(en ? 'Not satisfied' : 'No se cumple'):(en ? 'Satisfied' : 'Se cumple')}/></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? "Start with P(Y | do(X)). Rule 1 inserts or removes an observation; rule 2 exchanges observation and intervention; rule 3 inserts or removes an intervention. The button changes only this conditional expression." : "Parte de P(Y | do(X)). La regla 1 inserta o elimina una observación; la 2 intercambia observar e intervenir; la 3 inserta o elimina una intervención. El botón modifica solo esta expresión condicional."}</p>
    <p style={{color:'var(--ink)',fontSize:'var(--text-sm)'}}>{en ? <>For rule {rule}: check Y ⟂ {z} | {condition.length?condition.join(', '):'∅'} in the graph with incoming edges cut at {bar.length?bar.join(', '):'∅'} and outgoing edges cut at {under.length?under.join(', '):'∅'}. {rule==='3'?`${z} ${zAncestor?'is':'is not'} an ancestor of W={${w.join(', ')}} in the graph with incoming edges of X cut.`:''}</> : <>Para la regla {rule}: comprobar Y ⟂ {z} | {condition.length?condition.join(', '):'∅'} en el grafo con entradas cortadas en {bar.length?bar.join(', '):'∅'} y salidas cortadas en {under.length?under.join(', '):'∅'}. {rule==='3'?`${z} ${zAncestor?'sí':'no'} es ancestro de W={${w.join(', ')}} en el grafo con las entradas de X cortadas.`:''}</>}</p>
    <div ref={ref} style={{width:'100%',minWidth:0}}><svg width="100%" height="190" viewBox={`0 0 ${width} 190`} role="img" aria-label={en ? "Expanded graph with latent variables. Dashed lines show cut edges; orange lines belong to the active path found." : "Grafo expandido con variables latentes. Las líneas discontinuas indican aristas cortadas; las naranjas pertenecen al camino activo encontrado."}>
      <defs><marker id="do-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0 L7 3.5 L0 7 Z" fill="var(--ink-2)" /></marker></defs>
      {full.edges.map(([a,b])=>{const [x1,y1]=pos(a),[x2,y2]=pos(b),d=Math.hypot(x2-x1,y2-y1),dx=(x2-x1)/d,dy=(y2-y1)/d;const cut=!tested.some(([u,v])=>u===a&&v===b);const active=!!witness&&witness.some((n,i)=>i>0&&((witness[i-1]===a&&n===b)||(witness[i-1]===b&&n===a)));return <line key={a+b} x1={r2(x1+18*dx)} y1={r2(y1+18*dy)} x2={r2(x2-21*dx)} y2={r2(y2-21*dy)} stroke={active?'var(--viz-2)':'var(--ink-2)'} strokeWidth={active?'3':'1.6'} strokeDasharray={cut?'4 4':undefined} opacity={cut?.4:1} markerEnd="url(#do-arrow)"/>;})}
      {full.nodes.map(n=>{const [x,y]=pos(n);return <g key={n}><circle cx={r2(x)} cy={y} r="18" fill="var(--surface)" stroke={n===z?'var(--viz-1)':n==='Y'?'var(--viz-2)':'var(--ink-2)'} strokeWidth="2" strokeDasharray={n.startsWith('U')?'3 3':undefined}/><text x={r2(x)} y={y+4} textAnchor="middle" fontSize="13" fill="var(--ink)">{n}</text></g>;})}
    </svg></div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? <>Each U is a latent common cause representing a bidirected edge. Dashed edges are cut; orange highlights an active path, if any. {witness?`Active witness: ${witness.join(' - ')}.`:'No active path remains between Y and the chosen variable.'}</> : <>Cada U es una causa común latente que representa una bidirigida. Las aristas discontinuas están cortadas; en naranja se resalta un camino activo, si existe. {witness?`Testigo activo: ${witness.join(' - ')}.`:(en ? 'No active path remains between Y and the chosen variable.' : 'No queda un camino activo entre Y y la variable elegida.')}</>}</p>
    {!compatible&&<p style={{color:'var(--ink)',fontSize:'var(--text-sm)'}}>{en ? <>The chosen rule cannot operate on the current state of {z}: rule 2 requires it already be observed or intervened on, and rules 1 and 3 do not change both forms at once.</> : <>La regla elegida no puede operar sobre el estado actual de {z}: la regla 2 requiere que ya esté observado o intervenido, y las reglas 1 y 3 no cambian a la vez ambas formas.</>}</p>}
    <div aria-live="polite" style={{color:'var(--ink)',fontSize:'var(--text-sm)'}}>{history.length?history.map((h,i)=><div key={i}>{h}</div>):(en ? 'No rule has been applied yet.' : 'Aún no has aplicado ninguna regla.')}</div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',marginTop:'1rem'}}>{en ? "The sufficient graphical conditions use the assumed graph and conditional equalities on their support. Total probability and the product rule are additional steps: this panel does not invent a sum or claim to derive frontdoor in one expression." : "Se usan las condiciones gráficas suficientes sobre el grafo asumido y las igualdades condicionales en su soporte. La probabilidad total y la regla del producto son pasos adicionales: este panel no inventa una suma ni pretende derivar frontdoor con una sola expresión."}</p>
  </Widget>;
}
