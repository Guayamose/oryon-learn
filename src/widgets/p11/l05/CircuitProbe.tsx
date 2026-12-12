import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Slider, Select, Readout, Legend, num, r2 } from '@/widgets/kit';
import data from './circuit-heldout.json';

const heads = ['5.5','7.9','8.6','8.10','9.9','10.0'] as const;
type Head = typeof heads[number];
const point: Record<Head,[number,number]> = {'5.5':[45,130],'7.9':[135,130],'8.6':[235,75], '8.10':[235,185], '9.9':[340,130], '10.0':[445,130]};
const name = (x: number[]) => `${x[0]}.${x[1]}` as Head;

/** Caminos medidos y ablaciones por media sobre las mismas parejas retenidas. */
export default function CircuitProbe({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [removed,setRemoved] = useState<Head | null>(null);
  const [edgeIndex,setEdgeIndex] = useState('1');
  const [threshold,setThreshold] = useState(0.03);
  const selected=data.edges[Number(edgeIndex)];
  const metric=removed ? data.remove[removed] : data.circuit;
  const fidelity=(metric-data.mean_all)/(data.full-data.mean_all);
  return <Widget locale={localeOverride} layout="bottom" hint={en?'Choose a pathway and replace a head with its mean; change the edge threshold.':'Elige un camino y sustituye una cabeza por su media; cambia el umbral de aristas.'} onReset={()=>{setRemoved(null);setEdgeIndex('1');setThreshold(0.03);}}
    controls={<>
      <Select label={en?'Measured pathway':'Camino medido'} value={edgeIndex} onChange={setEdgeIndex} options={data.edges.map((e,i)=>({value:String(i),label:`${name(e.sender)} → ${name(e.receiver)}`}))} />
      <Slider label={en?'Absolute edge threshold':'Umbral absoluto de aristas'} value={threshold} min={0} max={0.15} step={0.01} onChange={setThreshold} />
    </>}
    readouts={<>
      <Readout label={en?'Pathway: fraction recovered':'Camino: fracción recuperada'} value={num(selected.recovered,3)} />
      <Readout label={en?'Circuit metric':'Métrica del circuito'} value={num(metric,3)} emphasis />
      <Readout label={en?'Normalized fidelity':'Fidelidad normalizada'} value={num(fidelity,3)} />
      <Readout label={en?'Head replaced by mean':'Cabeza sustituida por media'} value={removed ?? (en?'none':'ninguna')} />
    </>}>
    <Legend items={[{label:en?'Positive effect (solid)':'Efecto positivo (continuo)',color:'var(--div-pos)',kind:'line'},{label:en?'Negative effect (dashed)':'Efecto negativo (discontinuo)',color:'var(--div-neg)',kind:'dash'}]} />
    <div style={{overflowX:'auto',minWidth:0}}>
      <svg viewBox="0 0 490 260" width="100%" style={{display:'block'}} role="img" aria-label={en?'Measured pathways among six heads, with weights per intervention':'Caminos medidos entre seis cabezas, con pesos por intervención'}>
        <defs>
          <marker id="path-pos" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--div-pos)" /></marker>
          <marker id="path-neg" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--div-neg)" /></marker>
        </defs>
        {data.edges.map((edge,i)=>{
          const from=name(edge.sender),to=name(edge.receiver),weight=edge.recovered;
          if (removed===from || removed===to || (Math.abs(weight)<threshold && i!==Number(edgeIndex))) return null;
          const [x1,y1]=point[from], [x2,y2]=point[to];
          const dx=x2-x1,dy=y2-y1,dist=Math.hypot(dx,dy), ux=dx/dist,uy=dy/dist;
          const a:[number,number]=[x1+ux*22,y1+uy*22],b:[number,number]=[x2-ux*25,y2-uy*25];
          const curve=Math.min(45,Math.max(8,(x2-x1)*0.12));
          const cx=(a[0]+b[0])/2-uy*curve,cy=(a[1]+b[1])/2+ux*curve;
          return <path key={i} d={`M ${r2(a[0])} ${r2(a[1])} Q ${r2(cx)} ${r2(cy)} ${r2(b[0])} ${r2(b[1])}`} fill="none"
            stroke={weight<0?'var(--div-neg)':'var(--div-pos)'} strokeDasharray={weight<0?'5 3':undefined} strokeWidth={i===Number(edgeIndex)?3:1.5+Math.min(2,Math.abs(weight)*10)}
            opacity={i===Number(edgeIndex)?1:0.65} markerEnd={weight<0?'url(#path-neg)':'url(#path-pos)'}>
            <title>{`${from} → ${to}: ${num(weight,3)}`}</title>
          </path>;
        })}
        {heads.map(head=><g key={head} opacity={head===removed?0.3:1}>
          <circle cx={point[head][0]} cy={point[head][1]} r="21" fill="var(--viz-surface)" stroke="var(--viz-1)" strokeWidth="2" />
          <text x={point[head][0]} y={point[head][1]+5} textAnchor="middle" fill="var(--ink)" fontSize="16">{head}</text>
        </g>)}
      </svg>
    </div>
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.35rem',justifyContent:'center'}}>
      {heads.map(head=><button key={head} type="button" aria-pressed={head===removed} onClick={()=>setRemoved(head===removed?null:head)}
        style={{border:'1px solid var(--line-strong)',background:head===removed?'var(--surface-3)':'var(--surface)',color:'var(--ink)',borderRadius:'var(--r-xs)',padding:'0.4rem 0.65rem',cursor:'pointer'}}>{head===removed?(en?'Restore':'Restaurar'):(en?'Ablate':'Ablacionar')} {head}</button>)}
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'0.8rem'}}>{en?'Edges measure a QKV intervention with other writes frozen; their values are not recomputed when ablating. The metric comes from a separate test: heads outside the set and the chosen head are replaced by their mean, with MLPs intact.':'Las aristas miden una intervención QKV con otras escrituras congeladas; sus valores no se recalculan al ablacionar. La métrica procede de un ensayo distinto: cabezas ajenas al conjunto y la elegida se sustituyen por la media, con MLP intactas.'}</p>
  </Widget>;
}
