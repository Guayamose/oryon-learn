import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Toggle, Widget, num } from '@/widgets/kit';

const LABELS = ['O', 'B-PER', 'I-PER'];
const EMISSIONS = [[2, 0, 0], [0, 0, 3], [0, 3, 0]];
const INITIAL = [[0, 0, -1], [0, 0, 1], [0, 0, 1]];
type LabelId = '0' | '1' | '2';
const options = LABELS.map((label, i) => ({ label, value: String(i) as LabelId }));

export default function CrfViterbiLattice({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [ban, setBan] = useState(true), [shown, setShown] = useState(3);
  const [from, setFrom] = useState<LabelId>('1'), [to, setTo] = useState<LabelId>('2');
  const [matrix, setMatrix] = useState(INITIAL);
  const model = useMemo(() => {
    const transition = matrix.map(row => [...row]);
    if (ban) transition[0][2] = -Infinity;
    const scores = [EMISSIONS[0].slice()], parents: number[][] = [];
    for (let t = 1; t < EMISSIONS.length; t++) {
      const back: number[] = [], row: number[] = [];
      for (let j = 0; j < LABELS.length; j++) {
        let best = -Infinity, prev = 0;
        for (let i = 0; i < LABELS.length; i++) {
          const candidate = scores[t - 1][i] + transition[i][j];
          if (candidate > best) { best = candidate; prev = i; }
        }
        row.push(best + EMISSIONS[t][j]); back.push(prev);
      }
      scores.push(row); parents.push(back);
    }
    let state = scores[2].indexOf(Math.max(...scores[2]));
    const path = [state];
    for (let t = 2; t > 0; t--) { state = parents[t - 1][state]; path.unshift(state); }
    return { scores, path };
  }, [ban, matrix]);
  return <Widget layout="bottom" ariaLabel={en?"Viterbi versus local argmax":"Viterbi frente a argmax local"} onReset={() => { setBan(true); setMatrix(INITIAL); setFrom('1'); setTo('2'); setShown(3); }}
    hint={en?"Forbid the O to I-PER transition and edit each transition matrix entry.":"Impide la transición O a I-PER y edita cada entrada de la matriz de transiciones."}
    controls={<><Toggle label={en?"Forbid O → I-PER":"Prohibir O → I-PER"} checked={ban} onChange={setBan} />
      <Segmented<LabelId> label={en?"Previous label":"Etiqueta anterior"} value={from} onChange={setFrom} options={options} />
      <Segmented<LabelId> label={en?"Next label":"Etiqueta siguiente"} value={to} onChange={setTo} options={options} />
      <Slider label={en?"Selected transition score":"Puntuación de la transición seleccionada"} min={-4} max={4} step={.5} value={matrix[Number(from)][Number(to)]} onChange={value => setMatrix(old => old.map((row, i) => row.map((x, j) => i === Number(from) && j === Number(to) ? value : x)))} />
      <Slider label={en?"Visible positions":"Posiciones visibles"} min={1} max={3} step={1} value={shown} onChange={setShown} /></>}
    readouts={<><Readout label={en?"Local argmax":"Argmax local"} value="O, I-PER, B-PER" /><Readout label={en?"Global Viterbi":"Viterbi global"} value={model.path.map(i => LABELS[i]).join(', ')} /><Readout label={en?"Viterbi score":"Puntuación Viterbi"} value={num(Math.max(...model.scores[2]), 1)} /></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? <>Fixed emissions per position: [2,0,0], [0,0,3], [0,3,0]. Start and end scores are zero. The matrix starts with rows [0,0,−1], [0,0,1], [0,0,1]; the switch replaces O → I-PER with negative infinity without erasing its editable value. Ties follow O, B-PER, I-PER order.</> : <>Emisiones fijas por posición: [2,0,0], [0,0,3], [0,3,0]. Inicio y fin valen cero. La matriz parte de filas [0,0,−1], [0,0,1], [0,0,1]; el interruptor sustituye O → I-PER por menos infinito sin borrar su valor editable. Empates por orden O, B-PER, I-PER.</>}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{en ? <>Current matrix (previous rows, next columns): {matrix.map((row, i) => `[${row.map((value, j) => i === 0 && j === 2 && ban ? "−∞" : num(value, 1)).join(", ")}]`).join(" · ")}</> : <>Matriz actual (filas anterior, columnas siguiente): {matrix.map((row, i) => `[${row.map((value, j) => i === 0 && j === 2 && ban ? '−∞' : num(value, 1)).join(', ')}]`).join(' · ')}</>}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? <>The lattice connects labels at consecutive positions. The blue path is the full optimum, shown up to the visible position; dashed orange lines highlight the selected transition when allowed.</> : <>La rejilla conecta etiquetas de posiciones consecutivas. El camino azul es el óptimo completo, mostrado hasta la posición visible; las líneas discontinuas naranjas destacan la transición seleccionada cuando está permitida.</>}</p>
    <svg viewBox="0 0 440 220" role="img" aria-label={en ? `Lattice of ${shown} positions; complete optimal path ${model.path.map(i => LABELS[i]).join(", ")}` : `Rejilla de ${shown} posiciones; camino óptimo completo ${model.path.map(i => LABELS[i]).join(', ')}`} style={{display:'block',width:'100%',height:'auto',maxWidth:650}}>
      {LABELS.map((label,j)=><text key={label} x="66" y={50+65*j} textAnchor="end" dominantBaseline="middle" fontSize="13" fill="var(--ink-2)">{label}</text>)}
      {Array.from({length:shown},(_,t)=><text key={t} x={90+150*t} y="18" textAnchor="middle" fontSize="13" fill="var(--ink-2)">{`t=${t+1}`}</text>)}
      {Array.from({length:Math.max(0,shown-1)},(_,t)=>LABELS.flatMap((_,i)=>LABELS.map((__,j)=>{
        if(ban&&i===0&&j===2)return null;
        const selected=i===Number(from)&&j===Number(to);
        return <line key={`${t}-${i}-${j}`} x1={90+150*t} y1={50+65*i} x2={240+150*t} y2={50+65*j} stroke={selected?'var(--viz-2)':'var(--line)'} strokeWidth={selected?2:1} strokeDasharray={selected?'5 4':undefined}/>;
      })))}
      {shown>1&&<polyline points={model.path.slice(0,shown).map((j,t)=>`${90+150*t},${50+65*j}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="4"/>}
      {Array.from({length:shown},(_,t)=>LABELS.map((label,j)=><g key={`${t}-${label}`}><circle cx={90+150*t} cy={50+65*j} r="9" fill={model.path[t]===j?'var(--viz-1)':'var(--surface)'} stroke={model.path[t]===j?'var(--viz-1)':'var(--ink-2)'} strokeWidth="2"/><title>{en ? `${label}, position ${t+1}: best prefix ${num(model.scores[t][j],1)}` : `${label}, posición ${t+1}: mejor prefijo ${num(model.scores[t][j],1)}`}</title></g>))}
    </svg>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', textAlign: 'center', borderCollapse: 'collapse', fontSize: 'var(--text-sm)' }}><thead><tr><th>{en?"Label":"Etiqueta"}</th>{Array.from({ length: shown }, (_, t) => <th key={t}>t={t + 1}</th>)}</tr></thead><tbody>{LABELS.map((label, j) => <tr key={label}><th>{label}</th>{Array.from({ length: shown }, (_, t) => <td key={t} style={{ padding: 8, border: '1px solid var(--line)', background: model.path[t] === j ? 'var(--viz-1)' : 'var(--surface-2)', color: model.path[t] === j ? 'var(--surface)' : 'var(--ink)' }}>{num(model.scores[t][j], 1)}</td>)}</tr>)}</tbody></table></div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{en ? <>Each cell shows the best score for a prefix ending in that label. Color traces the complete optimal path, even before all columns are shown. The example illustrates just one BIO constraint, not a trained model.</> : <>Cada celda muestra la mejor puntuación de un prefijo que termina en esa etiqueta. El color traza el camino óptimo completo, incluso cuando aún no se han mostrado todas las columnas. El ejemplo ilustra solo una restricción BIO, no un modelo entrenado.</>}</p>
  </Widget>;
}
