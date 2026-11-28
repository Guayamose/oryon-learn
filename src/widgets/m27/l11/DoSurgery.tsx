import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Select, Widget, num, r2, useWidth } from '@/widgets/kit';

type Node = 'C' | 'X' | 'M' | 'Y' | 'S';
type State = Record<Node, number>;
type Intervention = { node: Node; value: number };
const nodes: Node[] = ['C', 'X', 'M', 'Y', 'S'];
const edges: [Node, Node][] = [['C','X'], ['C','Y'], ['X','M'], ['X','Y'], ['M','Y'], ['X','S'], ['Y','S']];
const equations: Record<Node, string> = {
  C: 'C = 1[U_C < 0,5]',
  X: 'X = 1[U_X < 0,2 + 0,6 C]',
  M: 'M = 1[U_M < 0,1 + 0,6 X]',
  Y: 'Y = 1[U_Y < 0,1 + 0,2 C + 0,35 X + 0,2 M]',
  S: 'S = 1[U_S < 0,1 + 0,35 X + 0,35 Y]',
};

/** Enumeración exacta de la factorización observacional o mutilada. */
export function distribution(intervention?: Intervention) {
  const rows: { state: State; probability: number }[] = [];
  for (let mask = 0; mask < 32; mask++) {
    const state = Object.fromEntries(nodes.map((node, i) => [node, (mask >> i) & 1])) as State;
    const probabilities: Record<Node, number> = {
      C: 0.5, X: 0.2 + 0.6 * state.C, M: 0.1 + 0.6 * state.X,
      Y: 0.1 + 0.2 * state.C + 0.35 * state.X + 0.2 * state.M,
      S: 0.1 + 0.35 * state.X + 0.35 * state.Y,
    };
    const probability = nodes.reduce((p, node) => {
      if (intervention?.node === node) return p * Number(state[node] === intervention.value);
      const q = probabilities[node];
      return p * (state[node] ? q : 1 - q);
    }, 1);
    rows.push({ state, probability });
  }
  return rows;
}
const marginal = (rows: ReturnType<typeof distribution>, node: Node) =>
  rows.reduce((sum, row) => sum + row.probability * row.state[node], 0);

/** Cirugía de un SCM binario: corta padres y compara las leyes exactas. */
export default function DoSurgery({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [node, setNode] = useState<Node>('X');
  const [value, setValue] = useState('1');
  const [ref, width] = useWidth<HTMLDivElement>(640, 300);
  const observational = useMemo(() => distribution(), []);
  const intervened = useMemo(() => distribution({ node, value: Number(value) }), [node, value]);
  const conditionalDenominator = observational.reduce((sum, row) => sum + row.probability * Number(row.state[node] === Number(value)), 0);
  const conditionalY = observational.reduce((sum, row) => sum + row.probability * Number(row.state[node] === Number(value)) * row.state.Y, 0) / conditionalDenominator;
  const doY = marginal(intervened, 'Y');
  const positions: Record<Node, [number, number]> = {
    C: [width * .10, 48], X: [width * .37, 48], M: [width * .68, 48],
    Y: [width * .68, 160], S: [width * .90, 160],
  };
  const radius = 20;
  return <Widget locale={locale} layout="bottom" hint={en ? "Choose a node and a value; observe which mechanisms remain and which change." : "Elige un nodo y un valor; observa qué mecanismos se conservan y cuáles cambian."}
    onReset={() => { setNode('X'); setValue('1'); }}
    controls={<>
      <Select label={en ? "Intervened node" : "Nodo intervenido"} value={node} onChange={(v) => setNode(v as Node)} options={nodes.map(n => ({ value:n, label:n }))} />
      <Segmented label={en ? "Fixed value" : "Valor fijado"} value={value} onChange={setValue} options={[{value:'0',label:'0'},{value:'1',label:'1'}]} />
    </>}
    readouts={<>
      <Readout label={`P(Y=1 | ${node}=${value})`} value={num(conditionalY, 3)} />
      <Readout label={`P(Y=1 | do(${node}=${value}))`} value={num(doY, 3)} emphasis />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? "Tap a node or select it below. The intervention replaces its mechanism with a constant and cuts only its incoming arrows; the other mechanisms remain unchanged." : "Toca un nodo o selecciónalo abajo. La intervención sustituye su mecanismo por una constante y corta solo sus flechas entrantes; los demás mecanismos permanecen iguales."}</p>
    <Legend items={[{label:(en ? 'Active arrow' : 'Flecha activa'),color:'var(--ink-2)',kind:'line'},{label:(en ? 'Cut arrow' : 'Flecha cortada'),color:'var(--viz-2)',kind:'line'},{label:(en ? 'Fixed node' : 'Nodo fijado'),color:'var(--viz-1)',kind:'dot'}]} />
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width="100%" height="205" viewBox={`0 0 ${width} 205`} role="group" aria-label={(en ? `Intervened graph: ${node} fixed to ${value}. Incoming arrows are cut.` : `Grafo intervenido: ${node} fijado a ${value}. Las flechas entrantes están cortadas.`)}>
        <defs><marker id="surgery-arrow-active" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="var(--ink-2)" /></marker><marker id="surgery-arrow-cut" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="var(--viz-2)" /></marker></defs>
        {edges.map(([from,to]) => {
          const [x1,y1]=positions[from], [x2,y2]=positions[to];
          const d=Math.hypot(x2-x1,y2-y1), ux=(x2-x1)/d, uy=(y2-y1)/d, cut=to===node;
          return <line key={`${from}${to}`} x1={r2(x1+radius*ux)} y1={r2(y1+radius*uy)} x2={r2(x2-(radius+2)*ux)} y2={r2(y2-(radius+2)*uy)} stroke={cut?'var(--viz-2)':'var(--ink-2)'} strokeWidth="2" strokeDasharray={cut?'4 4':undefined} opacity={cut?.65:1} markerEnd={`url(#surgery-arrow-${cut?'cut':'active'})`} style={{transition:'opacity 250ms'}} />;
        })}
        {nodes.map(n => <g key={n} role="button" tabIndex={0} aria-label={`${en ? "Intervene on" : "Intervenir"} ${n}`} onClick={() => setNode(n)} onKeyDown={e => { if(e.key==='Enter'||e.key===' '){e.preventDefault();setNode(n);} }} style={{cursor:'pointer'}}>
          <circle cx={r2(positions[n][0])} cy={positions[n][1]} r={radius} fill={n===node?'var(--viz-1)':'var(--surface)'} stroke={n===node?'var(--viz-1)':'var(--ink-2)'} strokeWidth="2" />
          <text x={r2(positions[n][0])} y={positions[n][1]+5} textAnchor="middle" fontSize="15" fontWeight="700" fill={n===node?'var(--surface)':'var(--ink)'}>{n}</text>
        </g>)}
      </svg>
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? "Model equations: each U is uniform on [0,1] and independent of the others. The bracketed expression equals 1 if true and 0 otherwise." : "Ecuaciones del modelo: cada U es uniforme en [0,1] e independiente de los demás. La expresión entre corchetes vale 1 si se cumple y 0 en caso contrario."}</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',gap:'0.35rem',fontSize:'var(--text-sm)'}}>
      {nodes.map(n => <div key={n} style={{color:'var(--ink)',minWidth:0}}>{n===node?`${n} = ${value} (${en ? "intervened" : "intervenida"})`:equations[n]}</div>)}
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? "Marginals P(variable = 1), calculated by summing exactly over the 32 binary states:" : "Marginales P(variable = 1), calculadas sumando exactamente los 32 estados binarios:"}</p>
    <Legend items={[{label:(en ? 'Observational' : 'Observacional'),color:'var(--viz-3)',kind:'line'},{label:(en ? 'Intervention' : 'Intervención'),color:'var(--viz-1)',kind:'line'}]} />
    <div style={{display:'grid',gap:'0.45rem'}}>{nodes.map(n => {
      const obs=marginal(observational,n), act=marginal(intervened,n);
      return <div key={n} style={{display:'grid',gridTemplateColumns:'1.2rem minmax(0,1fr) 6.5rem',alignItems:'center',gap:'0.4rem',fontSize:'var(--text-sm)',color:'var(--ink)'}}>
        <strong>{n}</strong><div aria-hidden="true"><div style={{height:7,width:`${r2(obs*100)}%`,background:'var(--viz-3)'}} /><div style={{height:7,width:`${r2(act*100)}%`,background:'var(--viz-1)',marginTop:3}} /></div><span>{num(obs,2)} / {num(act,2)}</span>
      </div>;
    })}</div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',marginTop:'1rem'}}>{en ? "The bars show population marginals, not conditional distributions. The comparison below contrasts conditioning on the chosen node with fixing it by intervention. This model is an example: a graph alone does not determine these probabilities." : "Las barras muestran las marginales de toda la población, no las distribuciones condicionadas. La comparación inferior sí contrasta condicionar en el nodo elegido con fijarlo por intervención. Este modelo es un ejemplo: un grafo por sí solo no determina estas probabilidades."}</p>
  </Widget>;
}
