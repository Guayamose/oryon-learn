import { useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, pct } from '@/widgets/kit';

type Policy = 'independent' | 'exclude';
type Power = '1' | '0.75';
type Optimum = { label: string; value: number | null; explanation: string };
const W = ['w₁', 'w₂', 'w₃'];
const C = ['c₁', 'c₂', 'c₃'];
const cell = { borderBottom: '1px solid var(--line)', padding: '6px', textAlign: 'center' as const };
const sigmoid = (x: number) => x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x));
const softplus = (x: number) => Math.max(x, 0) + Math.log1p(Math.exp(-Math.abs(x)));

function optimum(a: number, b: number): Optimum {
  if (a === 0 && b === 0) return { label: 'Libre', value: null, explanation: 'Ningún término depende de esta celda.' };
  if (a === 0) return { label: '−∞', value: -Infinity, explanation: 'La pérdida se aproxima a su ínfimo cuando s tiende a menos infinito; no hay mínimo finito.' };
  if (b === 0) return { label: '+∞', value: Infinity, explanation: 'La pérdida se aproxima a su ínfimo cuando s tiende a más infinito; no hay mínimo finito.' };
  const value = Math.log(a / b);
  return { label: num(value, 3), value, explanation: 'Hay un mínimo finito único: ln(a/b).' };
}

export default function SGNSPMIExplorer() {
  const [first, setFirst] = useState(3), [third, setThird] = useState(2), [k, setK] = useState(2);
  const [power, setPower] = useState<Power>('1'), [policy, setPolicy] = useState<Policy>('independent');
  const [row, setRow] = useState(1), [column, setColumn] = useState(0), [score, setScore] = useState(0);
  const counts = [[first, 0, 0], [1, 2, third], [0, 1, 0]];
  const rows = counts.map(items => items.reduce((a, b) => a + b, 0));
  const cols = C.map((_, j) => counts.reduce((sum, items) => sum + items[j], 0));
  const total = rows.reduce((a, b) => a + b, 0);
  const weights = cols.map(count => count ** Number(power));
  const weightTotal = weights.reduce((a, b) => a + b, 0);
  const q = weights.map(weight => weight / weightTotal);
  const negative = (i: number, j: number) => policy === 'independent'
    ? k * rows[i] * q[j]
    : k * q[j] * counts[i].reduce((sum, count, c) => c === j || count === 0 ? sum : sum + count / (1 - q[c]), 0);
  const reference = (i: number, j: number): Optimum => {
    if (rows[i] === 0 || cols[j] === 0) return { label: 'No definida', value: null, explanation: 'La marginal de fila o columna es cero.' };
    if (counts[i][j] === 0) return { label: '−∞', value: -Infinity, explanation: 'El par no se observó y ambas marginales son positivas.' };
    const value = Math.log(counts[i][j] * total / (rows[i] * cols[j])) - Math.log(k);
    return { label: num(value, 3), value, explanation: 'PMI empírica menos ln(k).' };
  };
  const a = counts[row][column], b = negative(row, column), selected = optimum(a, b), pmi = reference(row, column);
  const loss = a * softplus(-score) + b * softplus(score);
  const derivative = -a * sigmoid(-score) + b * sigmoid(score);
  const reset = () => { setFirst(3); setThird(2); setK(2); setPower('1'); setPolicy('independent'); setRow(1); setColumn(0); setScore(0); };

  return <Widget layout="bottom" ariaLabel="Óptimo escalar de SGNS frente a PMI desplazada" onReset={reset}
    hint="Cambia los recuentos, la distribución de ruido y la política de colisiones; selecciona una celda."
    controls={<>
      <Slider label="Recuento N(w₁,c₁)" min={0} max={6} step={1} value={first} onChange={setFirst} />
      <Slider label="Recuento N(w₂,c₃)" min={0} max={6} step={1} value={third} onChange={setThird} />
      <Slider label="Negativos k por par" min={1} max={5} step={1} value={k} onChange={setK} />
      <Segmented<Power> label="Ruido q(c) proporcional a N(c) elevado a" value={power} onChange={setPower} options={[{ value: '1', label: '1' }, { value: '0.75', label: '0,75' }]} />
      <Segmented<Policy> label="Tratamiento del contexto positivo" value={policy} onChange={setPolicy} options={[{ value: 'independent', label: 'Permitir colisión' }, { value: 'exclude', label: 'Excluir y reponer' }]} />
      <Slider label="Score escalar s para inspeccionar la pérdida" min={-6} max={6} step={0.1} value={score} onChange={setScore} format={value => num(value, 1)} />
    </>}
    readouts={<>
      <Readout label="Celda seleccionada" value={`${W[row]}, ${C[column]}`} />
      <Readout label="Masa positiva a" value={num(a, 0)} />
      <Readout label="Masa negativa esperada b" value={num(b, 3)} />
      <Readout label="Óptimo libre de SGNS" value={selected.label} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Matriz didáctica explícita de parejas dirigidas, no resultado de entrenamiento. Selecciona una celda: cada botón muestra el recuento positivo y el óptimo escalar esperado para la política elegida.</p>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 310, borderCollapse: 'collapse', fontSize: 'var(--text-sm)' }}>
      <caption style={{ textAlign: 'left', fontWeight: 600, marginBottom: 5 }}>Filas: palabras centrales · columnas: contextos</caption>
      <thead><tr><th scope="col" style={cell}>Palabra</th>{C.map(c => <th key={c} scope="col" style={cell}>{c}</th>)}</tr></thead>
      <tbody>{W.map((word, i) => <tr key={word}><th scope="row" style={cell}>{word}</th>{C.map((context, j) => {
        const chosen = row === i && column === j, opt = optimum(counts[i][j], negative(i, j));
        return <td key={context} style={cell}><button type="button" aria-pressed={chosen} onClick={() => { setRow(i); setColumn(j); }} aria-label={`${word}, ${context}: recuento ${counts[i][j]}, óptimo ${opt.label}${chosen ? ', seleccionada' : ''}`} style={{ width: '100%', minWidth: 65, padding: '5px 3px', border: `2px solid ${chosen ? 'var(--viz-1)' : 'var(--line)'}`, borderRadius: 4, color: 'var(--ink)', background: chosen ? 'var(--surface-2)' : 'var(--surface)', font: 'inherit', cursor: 'pointer' }}>
          <span style={{ display: 'block', fontWeight: 600 }}>N={counts[i][j]}</span><span style={{ display: 'block', fontSize: 'var(--text-xs)' }}>{opt.label}{chosen ? ' · elegida' : ''}</span>
        </button></td>;
      })}</tr>)}</tbody>
    </table></div>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Marginales de contexto: {C.map((context, i) => `${context}: ${cols[i]}`).join(' · ')}; total {total}. Ruido q: {C.map((context, i) => `${context} ${pct(q[i], 1)}`).join(' · ')}.</p>
    <div aria-live="polite" style={{ fontSize: 'var(--text-sm)' }}><p>Para {W[row]}, {C[column]}: <strong>óptimo SGNS = {selected.label}</strong>. {selected.explanation} La referencia PMI − ln(k) es <strong>{pmi.label}</strong>: {pmi.explanation}</p>
      <p>Con s = {num(score, 1)}, pérdida = {num(loss, 4)} y derivada = {num(derivative, 4)}. {derivative > 5e-5 ? 'Al disminuir s localmente disminuye la pérdida.' : derivative < -5e-5 ? 'Al aumentar s localmente disminuye la pérdida.' : 'La derivada es cero o muy pequeña.'}</p></div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>La pérdida de esta celda es a·softplus(−s) + b·softplus(s), con a=N(w,c). Si se permiten colisiones, b=k·N(w)·q(c). Si se excluye y repone el positivo, b=k·q(c)·Σ<sub>c′≠c</sub> N(w,c′)/(1−q(c′)). Aquí al menos dos contextos tienen masa, así que cada distribución condicionada está definida.</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>El valor PMI desplazada coincide con el óptimo finito si q es la marginal empírica y se permiten colisiones. Si a=b=0 la celda no impone una preferencia; si solo uno es cero, el óptimo es un límite. Estos son scores independientes con capacidad sin restricciones: una factorización de rango bajo y un entrenamiento real pueden diferir.</p>
  </Widget>;
}
