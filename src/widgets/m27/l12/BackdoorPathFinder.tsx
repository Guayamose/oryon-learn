import { useMemo, useState } from 'react';
import { Legend, Readout, Select, Widget, r2, useWidth } from '@/widgets/kit';

type Edge = [string, string];
type Graph = { id:string; name:string; nodes:string[]; hidden:string[]; edges:Edge[]; positions:Record<string,[number,number]>; note:string };

export const graphs:Graph[] = [
  { id:'conf', name:'Confusor y mediador', nodes:['C','X','M','Y'], hidden:[],
    edges:[['C','X'],['C','Y'],['X','M'],['M','Y'],['X','Y']],
    positions:{C:[.13,40],X:[.16,164],M:[.54,193],Y:[.87,164]},
    note:'C es confusor de X e Y. M media una parte del efecto de X y es descendiente de X.' },
  { id:'m', name:'M-bias', nodes:['A','B','X','Z','Y'], hidden:['A','B'],
    edges:[['A','X'],['A','Z'],['B','Z'],['B','Y'],['X','Y']],
    positions:{A:[.13,38],B:[.86,38],X:[.13,165],Z:[.5,102],Y:[.86,165]},
    note:'A y B son latentes. Z es un colisionador previo al tratamiento: ajustarlo abre el camino trasero.' },
  { id:'desc', name:'Descendiente de colisionador', nodes:['A','B','X','K','D','Y'], hidden:['A','B'],
    edges:[['A','X'],['A','K'],['B','K'],['B','Y'],['K','D'],['X','Y']],
    positions:{A:[.12,36],B:[.88,36],X:[.12,165],K:[.5,65],D:[.5,125],Y:[.88,165]},
    note:'Condicionar en D activa K, aunque K no esté en el conjunto de ajuste.' },
  { id:'proxy', name:'Confusor latente y proxy', nodes:['U','P','X','Y'], hidden:['U'],
    edges:[['U','X'],['U','Y'],['U','P'],['X','Y']],
    positions:{U:[.5,35],P:[.5,100],X:[.13,165],Y:[.87,165]},
    note:'P es un proxy observado de U. Ajustar P no bloquea el camino X←U→Y.' },
  { id:'butterfly', name:'Mariposa', nodes:['I','C','P','X','Y','D'], hidden:[],
    edges:[['I','X'],['C','X'],['C','Y'],['P','Y'],['X','Y'],['Y','D']],
    positions:{I:[.1,35],C:[.5,35],P:[.9,35],X:[.19,130],Y:[.72,130],D:[.9,190]},
    note:'C es confusor, I es instrumento, P causa Y y D desciende de Y.' },
];

const arrow = (g:Graph,a:string,b:string) => g.edges.some(([u,v]) => u===a && v===b);
export function descendants(g:Graph, node:string):Set<string> {
  const out=new Set<string>(), todo=[node];
  while(todo.length){const next=todo.pop()!; for(const [a,b] of g.edges) if(a===next&&!out.has(b)){out.add(b);todo.push(b);}}
  return out;
}
export function allPaths(g:Graph, from:string, to:string):string[][] {
  const result:string[][]=[];
  const visit=(path:string[]) => {
    const last=path[path.length-1];
    if(last===to){result.push(path);return;}
    for(const n of g.nodes) if(!path.includes(n)&&(arrow(g,last,n)||arrow(g,n,last)))visit([...path,n]);
  };
  visit([from]); return result;
}
export function inspectPath(g:Graph,path:string[],adjust:string[],locale: 'es' | 'en' = 'es') {
  const en = locale === 'en';
  const z=new Set(adjust), blockers:string[]=[], activators:string[]=[];
  for(let i=1;i<path.length-1;i++){
    const prev=path[i-1],n=path[i],next=path[i+1];
    const collider=arrow(g,prev,n)&&arrow(g,next,n);
    if(collider){
      const activated=adjust.filter(a=>a===n||descendants(g,n).has(a));
      if(activated.length) activators.push(`${n} ${en ? "activated by" : "activado por"} ${activated.join(', ')}`);
      else blockers.push(`${n} ${en ? "is an unconditioned collider with no conditioned descendant" : "es colisionador sin condicionar ni descendiente condicionado"}`);
    } else if(z.has(n)) blockers.push(`${n} ${en ? "is a conditioned non-collider" : "es no colisionador condicionado"}`);
  }
  return {open:blockers.length===0, blockers, activators, backdoor:arrow(g,path[1],path[0])};
}

/** Detecta caminos activos y aplica el criterio backdoor clásico. */
export default function BackdoorPathFinder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [graphId,setGraphId]=useState('conf');
  const [treatment,setTreatment]=useState('X');
  const [outcome,setOutcome]=useState('Y');
  const [adjust,setAdjust]=useState<string[]>([]);
  const [ref,width]=useWidth<HTMLDivElement>(640,300);
  const graph=graphs.find(g=>g.id===graphId)!;
  const observed=graph.nodes.filter(n=>!graph.hidden.includes(n));
  const candidates=observed.filter(n=>n!==treatment&&n!==outcome);
  const paths=useMemo(()=>allPaths(graph,treatment,outcome).map(path=>({path,...inspectPath(graph,path,adjust,locale)})),[graph,treatment,outcome,adjust,locale]);
  const activeBackdoors=paths.filter(p=>p.backdoor&&p.open);
  const forbidden=adjust.filter(n=>descendants(graph,treatment).has(n));
  const valid=activeBackdoors.length===0&&forbidden.length===0;
  const updateEndpoint=(which:'x'|'y',v:string)=>{
    if(which==='x'){if(v===outcome)setOutcome(treatment);setTreatment(v);}
    else {if(v===treatment)setTreatment(outcome);setOutcome(v);}
    setAdjust([]);
  };
  const reset=()=>{setGraphId('conf');setTreatment('X');setOutcome('Y');setAdjust([]);};
  const pos=(n:string):[number,number]=>[18+graph.positions[n][0]*(width-36),graph.positions[n][1]];
  return <Widget locale={locale} layout="bottom" onReset={reset} hint={en ? "Change the graph or select covariates and observe which paths open." : "Cambia el grafo o marca covariables y observa qué caminos se abren."}
    controls={<>
      <Select label={en ? "Graph" : "Grafo"} value={graphId} options={graphs.map(g=>({value:g.id,label:en ? ({conf:'Confounder and mediator',m:'M-bias',desc:'Collider descendant',proxy:'Latent confounder and proxy',butterfly:'Butterfly'} as Record<string,string>)[g.id] : g.name}))} onChange={v=>{setGraphId(v);setTreatment('X');setOutcome('Y');setAdjust([]);}} />
      <Select label={en ? "Treatment" : "Tratamiento"} value={treatment} options={observed.map(n=>({value:n,label:n}))} onChange={v=>updateEndpoint('x',v)} />
      <Select label={en ? "Outcome" : "Resultado"} value={outcome} options={observed.map(n=>({value:n,label:n}))} onChange={v=>updateEndpoint('y',v)} />
    </>}
    readouts={<><Readout label={en ? "Open backdoor paths" : "Caminos traseros abiertos"} value={String(activeBackdoors.length)} /><Readout label={en ? "Classical criterion" : "Criterio clásico"} value={valid?(en ? 'Satisfied' : 'Satisfecho'):(en ? 'Not satisfied' : 'No satisfecho')} emphasis /></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? ({conf:'C confounds X and Y. M mediates part of the effect of X and descends from X.',m:'A and B are latent. Z is a pretreatment collider: adjusting for it opens the backdoor path.',desc:'Conditioning on D activates K, even when K is not in the adjustment set.',proxy:'P is an observed proxy for U. Adjusting for P does not block X←U→Y.',butterfly:'C is a confounder, I is an instrument, P causes Y, and D descends from Y.'} as Record<string,string>)[graph.id] : graph.note} {en ? 'This description uses X as treatment and Y as outcome, although you can choose other endpoints below. Dashed outlines mark latent nodes, which cannot be included in the adjustment.' : 'Esta descripción usa X como tratamiento e Y como resultado, aunque puedes elegir otros extremos abajo. Las líneas discontinuas rodean nodos latentes, que no puedes incluir en el ajuste.'}</p>
    <Legend items={[{label:(en ? 'Treatment' : 'Tratamiento'),color:'var(--viz-1)',kind:'dot'},{label:(en ? 'Outcome' : 'Resultado'),color:'var(--viz-2)',kind:'dot'},{label:(en ? 'Adjustment' : 'Ajuste'),color:'var(--viz-3)',kind:'dot'}]} />
    <div ref={ref} style={{width:'100%',minWidth:0}}><svg width="100%" height="218" viewBox={`0 0 ${width} 218`} role="img" aria-label={(en ? `Graph: treatment ${treatment}, outcome ${outcome}, adjustment ${adjust.length?adjust.join(', '):'empty'}.` : `Grafo: tratamiento ${treatment}, resultado ${outcome}, ajuste ${adjust.length?adjust.join(', '):'vacío'}.`)}>
      <defs><marker id="backdoor-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="var(--ink-2)" /></marker></defs>
      {graph.edges.map(([a,b])=>{const [x1,y1]=pos(a),[x2,y2]=pos(b),d=Math.hypot(x2-x1,y2-y1),dx=(x2-x1)/d,dy=(y2-y1)/d;return <line key={a+b} x1={r2(x1+19*dx)} y1={r2(y1+19*dy)} x2={r2(x2-22*dx)} y2={r2(y2-22*dy)} stroke="var(--ink-2)" strokeWidth="1.7" markerEnd="url(#backdoor-arrow)" />;})}
      {graph.nodes.map(n=>{const [x,y]=pos(n),color=n===treatment?'var(--viz-1)':n===outcome?'var(--viz-2)':adjust.includes(n)?'var(--viz-3)':'var(--ink-2)';return <g key={n}><circle cx={r2(x)} cy={y} r="19" fill="var(--surface)" stroke={color} strokeWidth={n===treatment||n===outcome||adjust.includes(n)?'3':'1.6'} strokeDasharray={graph.hidden.includes(n)?'4 3':undefined} /><text x={r2(x)} y={y+5} textAnchor="middle" fill="var(--ink)" fontSize="14" fontWeight="700">{n}</text></g>;})}
    </svg></div>
    <p style={{color:'var(--ink)',fontSize:'var(--text-sm)',fontWeight:600}}>{en ? "Adjustment set" : "Conjunto de ajuste"} {adjust.length?`{${adjust.join(', ')}}`:'∅'}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:'.5rem'}}>{candidates.length?candidates.map(n=><label key={n} style={{color:'var(--ink)',fontSize:'var(--text-sm)',display:'flex',gap:'.3rem',alignItems:'center'}}><input type="checkbox" checked={adjust.includes(n)} onChange={e=>setAdjust(e.target.checked?[...adjust,n]:adjust.filter(a=>a!==n))} /> {n}</label>):<span style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? "No observed covariates are available." : "No hay covariables observadas disponibles."}</span>}</div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',marginTop:'1rem'}}>{en ? <>Simple paths between {treatment} and {outcome}. Only those entering {treatment} count for the backdoor criterion.</> : <>Caminos simples entre {treatment} y {outcome}. Solo los que entran en {treatment} cuentan para el criterio backdoor.</>}</p>
    <div style={{display:'grid',gap:'.6rem'}}>{paths.length?paths.map(({path,open,backdoor,blockers,activators})=><div key={path.join('-')} style={{borderLeft:`3px solid ${open?'var(--viz-2)':'var(--viz-3)'}`,paddingLeft:'.6rem',color:'var(--ink)',fontSize:'var(--text-sm)'}}>
      <strong>{path.map((n,i)=>i===0?n:` ${arrow(graph,path[i-1],n)?'→':'←'} ${n}`).join('')}</strong> <span> · {backdoor?(en ? 'backdoor' : 'trasero'):(en ? 'not backdoor' : 'no trasero')} · {open?(en ? 'open' : 'abierto'):(en ? 'blocked' : 'bloqueado')}</span>
      <div style={{color:'var(--ink-2)'}}>{[...blockers,...activators].join('; ')||(en ? 'No internal nodes block the path.' : 'Sin nodos internos que bloqueen el camino.')}</div>
    </div>):<p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? "There are no paths between these nodes." : "No hay caminos entre estos nodos."}</p>}</div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',marginTop:'1rem'}}>{en ? <>{forbidden.length?`The adjustment includes descendants of ${treatment}: ${forbidden.join(', ')}. `:''}The classical criterion requires blocking all backdoor paths and excluding treatment descendants. It is sufficient, not necessary, for identification by adjustment; the graph’s causal structure is an assumption.</> : <>{forbidden.length?`El ajuste incluye descendientes de ${treatment}: ${forbidden.join(', ')}. `:''}El criterio clásico exige bloquear todos los caminos traseros y no ajustar descendientes del tratamiento. Es suficiente, no necesario, para identificar por ajuste; la estructura causal del grafo es un supuesto.</>}</p>
  </Widget>;
}
