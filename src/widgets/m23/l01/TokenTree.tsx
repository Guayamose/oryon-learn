import { useState } from 'react';
import { Widget, Slider, Select, Button, BarChart, Readout, rng, num, useNarrow, useWidth, r2 } from '@/widgets/kit';

// Qwen2.5-0.5B-Instruct, snapshot 7ae557604adf67be50417f59c2c2f167def9a775,
// bf16, prompt y script de extracción documentados en la lección.
const first = [25,22.625,20.125,19.125,18.75];
const second = [[21.625,17.125,16.375,13.4375,10.9375],[21.375,17.375,16.75,13.6875,11.5],[18.875,17.75,16.5,15.75,14.125],[19.875,15.8125,15.125,14.375,13.875],[21,19,16.25,13.75,13.25]];
const labels = ['4','3','2','1','Four'];
const child = [['fin','.','salto doble','salto','punto y salto'],['fin','.','salto doble','salto','punto y salto'],['espacio +','fin','.','+','salto doble'],['fin','.','salto doble','2','0'],['fin','.','salto doble','teen','espacio (']];

function policy(logits: number[], temperature: number, topP: number) {
  const z = logits.map(x => Math.exp((x - logits[0]) / temperature));
  const sum = z.reduce((a,b) => a+b,0);
  const base = z.map(x => x/sum);
  let mass = 0;
  const kept = base.map(p => {const take = mass < topP; mass += p; return take ? p : 0;});
  const norm = kept.reduce((a,b) => a+b,0);
  return kept.map(x => x/norm);
}

/** Distribución de dos pasos bajo top-5 seguido de temperatura y top-p. */
export default function TokenTree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const childLabel = (label: string) => en ? ({ 'fin': 'end', 'salto doble': 'double newline', 'salto': 'newline', 'punto y salto': 'period + newline', 'espacio +': 'space +', 'espacio (': 'space (' } as Record<string, string>)[label] ?? label : label;
  const shortLabel = (label: string) => narrow ? (en ? childLabel(label).replace('double newline', '2 newlines').replace('period + newline', '. + newline') : label.replace('salto doble','2 saltos').replace('punto y salto','p. y salto')) : childLabel(label);
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>();
  const [temperature, setTemperature] = useState(1);
  const [topP, setTopP] = useState(1);
  const [branch, setBranch] = useState('0');
  const [draw, setDraw] = useState(0);
  const i = Number(branch);
  const p1 = policy(first, temperature, topP);
  const p2 = policy(second[i], temperature, topP);
  const sample = rng(1000 + draw);
  const pick = (p: number[]) => {const u = sample.uniform(); let s = 0; return p.findIndex((x,j) => {s += x; return u < s || j === p.length - 1;});};
  const a = pick(p1), b = pick(policy(second[a], temperature, topP));
  const pathProb = p1[a] * policy(second[a], temperature, topP)[b];
  return <Widget locale={locale} layout="bottom" hint={en ? "Adjust temperature and top-p, then choose a first branch or sample another path. Probability follows the policy truncated to five candidates at each node." : "Mueve temperatura y top-p; después elige una primera rama o genera otra trayectoria. La probabilidad corresponde a la política truncada a cinco candidatos en cada nodo."} onReset={() => {setTemperature(1); setTopP(1); setBranch('0'); setDraw(0);}}
    controls={<><Slider label={en ? "Temperature" : "Temperatura"} value={temperature} min={0.25} max={2} step={0.05} onChange={setTemperature} /><Slider label={en ? "Top-p after top-5" : "Top-p después de top-5"} value={topP} min={0.5} max={1} step={0.05} onChange={setTopP} /><Select label={en ? "First branch" : "Primera rama"} value={branch} onChange={setBranch} options={labels.map((label,j) => ({value:String(j),label}))} /><Button onClick={() => setDraw(draw + 1)}>{en ? "Another path" : "Otra trayectoria"}</Button></>}
    readouts={<><Readout label={en ? "Sampled path" : "Trayectoria muestreada"} value={`${labels[a]} → ${childLabel(child[a][b])}`} /><Readout label={en ? "Cumulative log probability" : "Log-probabilidad acumulada"} value={num(Math.log(pathProb),4)} /><Readout label={en ? "Selected branch probability" : "Probabilidad de la rama elegida"} value={num(p1[i],4)} /></>}>
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width={width} height={190} viewBox={`0 0 ${width} 190`} role="img" aria-label={en ? `Two-decision tree; branch ${labels[i]} selected` : `Árbol de dos decisiones; rama ${labels[i]} seleccionada`}>
        {labels.map((label,j) => <g key={label}>
          <line x1={r2(width*0.18)} y1={95} x2={r2(width*0.44)} y2={25+j*35} stroke={j === i ? 'var(--viz-1)' : 'var(--line-strong)'} strokeWidth={j === i ? 2 : 1} />
          <circle cx={r2(width*0.44)} cy={25+j*35} r={4} fill={j === i ? 'var(--viz-1)' : 'var(--ink-3)'} />
          <text x={r2(width*0.46)} y={29+j*35} fill="var(--ink)" fontSize="12">{label}</text>
        </g>)}
        {child[i].map((label,j) => <g key={j}>
          <line x1={r2(width*0.44)} y1={25+i*35} x2={r2(width*0.75)} y2={25+j*35} stroke="var(--line-strong)" strokeWidth="1" />
          <circle cx={r2(width*0.75)} cy={25+j*35} r={4} fill="var(--viz-5)" />
          <text x={r2(width*0.77)} y={29+j*35} fill="var(--ink)" fontSize="12">{shortLabel(label)}</text>
        </g>)}
        <circle cx={r2(width*0.44)} cy={25+i*35} r={4} fill="var(--viz-1)" />
        <text x={r2(width*0.46)} y={29+i*35} fill="var(--ink)" fontSize="12" style={{paintOrder:'stroke',stroke:'var(--viz-surface)',strokeWidth:4}}>{labels[i]}</text>
        <circle cx={r2(width*0.18)} cy={95} r={5} fill="var(--ink-2)" />
        <text x={r2(width*0.02)} y={99} fill="var(--ink)" fontSize="12">prompt</text>
      </svg>
    </div>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "First token after" : "Primer token tras"} «What is 2 + 2? Answer with one number.»</p>
    <BarChart data={labels.map((label,j) => ({label,value:p1[j]}))} format={narrow ? (v) => v > 0 && v < 0.005 ? '<.01' : num(v, 2) : undefined} />
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Second token after" : "Segundo token tras"} «{labels[i]}»</p>
    <BarChart data={child[i].map((label,j) => ({label: shortLabel(label),value:p2[j]}))} format={narrow ? (v) => v > 0 && v < 0.005 ? '<.01' : num(v, 2) : undefined} />
    <div style={{padding:'0.6rem 1rem',color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>
      <strong>{en ? "Log probability of each path in the selected branch" : "Log-probabilidad de cada camino de la rama elegida"}</strong>
      {child[i].map((label,j) => <div key={j}>{labels[i]} → {childLabel(label)}: {p1[i] * p2[j] > 0 ? num(Math.log(p1[i] * p2[j]), 4) : (en ? 'excluded by the filter' : 'excluido por el filtro')}</div>)}
    </div>
  </Widget>;
}
