import { useMemo, useState } from 'react';
import { Legend, Player, Readout, Select, Widget, r2, useStepper, useWidth } from '@/widgets/kit';
import { identify, renderExpression, type Edge, type Graph } from './id-engine';

type Example='frontdoor'|'backdoor'|'bow'|'instrument'|'chain';
type Case={label:string;graph:Graph;positions:Record<string,[number,number]>;simplified?:string;note:string};
export const GALLERY:Record<Example,Case>={
  frontdoor:{label:'Frontdoor',graph:{nodes:['X','M','Y'],directed:[['X','M'],['M','Y']],bidirected:[['X','Y']]},positions:{X:[.14,105],M:[.5,48],Y:[.86,105]},simplified:"Σ_m P(m|x) Σ_x′ P(y|m,x′)P(x′)",note:'La confusión oculta X↔Y impide el ajuste directo, pero M satisface frontdoor.'},
  backdoor:{label:'Confusor observado',graph:{nodes:['Z','X','Y'],directed:[['Z','X'],['Z','Y'],['X','Y']],bidirected:[]},positions:{Z:[.5,40],X:[.18,120],Y:[.82,120]},simplified:'Σ_z P(y|x,z)P(z)',note:'Z bloquea el camino trasero X←Z→Y.'},
  bow:{label:'Bow: no identificado',graph:{nodes:['X','Y'],directed:[['X','Y']],bidirected:[['X','Y']]},positions:{X:[.23,70],Y:[.77,70]},note:'Hay simultáneamente X→Y y X↔Y: son dos aristas distintas.'},
  instrument:{label:'Causa previa de X',graph:{nodes:['Z','X','Y'],directed:[['Z','X'],['X','Y']],bidirected:[]},positions:{Z:[.15,80],X:[.5,80],Y:[.85,80]},simplified:'P(y|x)',note:'Z deja de ser ancestro de Y tras fijar X: ID activa la línea 3.'},
  chain:{label:'Cadena mediada',graph:{nodes:['X','M','Y'],directed:[['X','M'],['M','Y']],bidirected:[]},positions:{X:[.15,80],M:[.5,80],Y:[.85,80]},simplified:'Σ_m P(m|x)P(y|m)',note:'La fórmula simplificada usa las independencias de la cadena.'},
};
const LINES=[
  '1. Si X está vacío, marginaliza.',
  '2. Conserva los ancestros de Y.',
  '3. Añade intervenciones que no afectan a Y.',
  '4. Separa los distritos de G sin X.',
  '5. Si G entero es un distrito, falla.',
  '6. Si S es distrito de G, factoriza.',
  '7. Si S está en un distrito mayor, recurre.',
];

function Diagram({example,active,y,x}:{example:Case;active:Graph;y:string[];x:string[]}) {
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const point=(node:string):[number,number]=>[example.positions[node][0]*width,example.positions[node][1]];
  const visible=(edge:Edge)=>active.nodes.includes(edge[0])&&active.nodes.includes(edge[1]);
  const segment=([a,b]:Edge)=>{
    const [x1,y1]=point(a),[x2,y2]=point(b),dx=x2-x1,dy=y2-y1,length=Math.hypot(dx,dy);
    return [x1+20*dx/length,y1+20*dy/length,x2-20*dx/length,y2-20*dy/length];
  };
  return <div ref={ref} style={{width:'100%',minWidth:0}}>
    <svg width="100%" height="180" viewBox={'0 0 '+width+' 180'} role="img" aria-label="Grafo original con subgrafo activo resaltado">
      <defs>
        <marker id="id-arrow-dir" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="var(--viz-1)" /></marker>
        <marker id="id-arrow-bi" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="var(--viz-2)" /></marker>
      </defs>
      {example.graph.directed.map((edge,i)=>{const [x1,y1,x2,y2]=segment(edge);return <line key={'d'+i} x1={r2(x1)} y1={r2(y1)} x2={r2(x2)} y2={r2(y2)} stroke="var(--viz-1)" strokeWidth="2.2" opacity={visible(edge)?1:.17} markerEnd="url(#id-arrow-dir)" />;})}
      {example.graph.bidirected.map((edge,i)=>{
        const [x1,y1]=point(edge[0]),[x2,y2]=point(edge[1]),cy=Math.max(y1,y2)+58;
        return <path key={'b'+i} d={'M '+r2(x1+17)+' '+r2(y1+10)+' Q '+r2((x1+x2)/2)+' '+r2(cy)+' '+r2(x2-17)+' '+r2(y2+10)} fill="none" stroke="var(--viz-2)" strokeWidth="2.2" strokeDasharray="5 3" opacity={visible(edge)?1:.17} markerStart="url(#id-arrow-bi)" markerEnd="url(#id-arrow-bi)" />;
      })}
      {example.graph.nodes.map(node=>{const [px,py]=point(node),enabled=active.nodes.includes(node),stroke=x.includes(node)?'var(--viz-2)':y.includes(node)?'var(--viz-3)':'var(--viz-1)';return <g key={node} opacity={enabled?1:.22}><circle cx={r2(px)} cy={r2(py)} r="19" fill="var(--surface)" stroke={stroke} strokeWidth="2.5" /><text x={r2(px)} y={r2(py+4)} textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--ink)">{node}</text></g>;})}
    </svg>
  </div>;
}

/** Traza ejecutada del algoritmo ID sobre una galería de ADMG. */
export default function IDTrace() {
  const [choice,setChoice]=useState<Example>('frontdoor');
  const current=GALLERY[choice];
  const run=useMemo(()=>identify(current.graph,['Y'],['X']),[current]);
  const stepper=useStepper(run.frames.length,{interval:1900});
  const frame=run.frames[Math.min(stepper.step,run.frames.length-1)];
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  const codeStyle={fontFamily:'var(--font-mono)',fontSize:'.76rem',overflowWrap:'anywhere' as const,color:'var(--ink)',lineHeight:1.5};
  return <Widget layout="bottom" hint="Reproduce las llamadas y sigue el subgrafo, la línea y el núcleo de cada paso."
    onReset={()=>{setChoice('frontdoor');stepper.setPlaying(false);stepper.setStep(0);}}
    controls={<Select label="Grafo" value={choice} onChange={(v:Example)=>{setChoice(v);stepper.setPlaying(false);stepper.setStep(0);}} options={Object.entries(GALLERY).map(([value,c])=>({value:value as Example,label:c.label}))} />}
    readouts={<>
      <Readout label="Línea activa" value={String(frame.line)} emphasis />
      <Readout label="Profundidad de llamada" value={String(frame.depth)} />
      <Readout label="Resultado global" value={run.failure?'No identificado':'Identificado'} />
    </>}>
    <p style={paragraph}>Elige un ADMG y sigue una ejecución real de ID para P(Y|do(X)). El dibujo conserva el grafo original; los nodos y aristas atenuados no pertenecen al subgrafo de la llamada actual. {current.note}</p>
    <Diagram example={current} active={frame.graph} y={frame.y} x={frame.x} />
    <Legend items={[{label:'Intervención en la llamada',color:'var(--viz-2)',kind:'dot'},{label:'Resultado de la llamada',color:'var(--viz-3)',kind:'dot'},{label:'Flecha dirigida',color:'var(--viz-1)'},{label:'Confusión latente',color:'var(--viz-2)',kind:'dash'}]} />
    <Player stepper={stepper} label={s=>'Paso '+(s+1)+' de '+run.frames.length} />
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))',gap:'.8rem',margin:'.75rem 0',minWidth:0}}>
      <div style={{minWidth:0}}>
        <p style={paragraph}><strong>Llamada:</strong> ID(Y={'{'+frame.y.join(', ')+'}'}, X={'{'+frame.x.join(', ')+'}'}); profundidad {frame.depth}. {frame.action}</p>
        <div style={{fontWeight:600,fontSize:'var(--text-sm)',margin:'.4rem 0'}}>Núcleo entrante</div>
        <div style={codeStyle}>{renderExpression(frame.kernel)}</div>
        {frame.output&&<><div style={{fontWeight:600,fontSize:'var(--text-sm)',margin:'.6rem 0 .4rem'}}>Expresión construida en esta línea</div><div style={codeStyle}>{renderExpression(frame.output)}</div></>}
      </div>
      <div style={{minWidth:0}}>{LINES.map((line,i)=><div key={i} style={{padding:'.28rem .4rem',fontSize:'var(--text-sm)',color:'var(--ink)',background:frame.line===i+1?'var(--surface-3)':'transparent',borderLeft:frame.line===i+1?'3px solid var(--viz-1)':'3px solid transparent'}}>{line}</div>)}</div>
    </div>
    {run.expression?<p style={paragraph}><strong>Una forma equivalente simplificada:</strong> {current.simplified}. La expresión construida por las llamadas puede contener sumas y cocientes adicionales; para simplificar se usan las independencias del grafo y soporte positivo.</p>:
      <p style={paragraph}><strong>Fallo en la línea 5:</strong> la llamada devuelve el grafo con nodos {'{'+run.failure!.graph.nodes.join(', ')+'}'} y el distrito S={'{'+run.failure!.district.join(', ')+'}'}. {choice==='bow'?'Aquí sí podemos exhibir el hedge explícito: F contiene X→Y y X↔Y, F′ contiene solo Y; ambos tienen raíz Y, F contiene X y F′ no.':'En general hay que extraer los bosques adecuados antes de afirmar que el par devuelto es un hedge.'}</p>}
    <p style={paragraph}>El algoritmo opera con el núcleo de la llamada, que puede depender de variables externas al subgrafo. Cada factor de cadena se construye como un cociente de marginales de ese núcleo. La línea 3 puede introducir valores de intervención auxiliares: bajo el grafo supuesto el resultado no depende de ellos.</p>
    <p style={paragraph}>Procedimiento y numeración: <a href="https://aaai.org/Papers/AAAI/2006/AAAI06-191.pdf" target="_blank" rel="noreferrer">Shpitser y Pearl, Identification of Joint Interventional Distributions, figura 3</a>. La identificación depende del grafo y de las probabilidades observacionales necesarias; no implica precisión estadística ni prueba los supuestos causales.</p>
  </Widget>;
}
