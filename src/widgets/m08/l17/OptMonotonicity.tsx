import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Button, Readout, Callout, RichText, Legend, useWidth } from '@/widgets/kit';
import { costMatrix, dcTrace, px, quadViolations, rowArgmins, short } from './lib';

/*
  Interactivo 3 de m08-l17: la monotonía del corte óptimo.
  Pregunta: ¿qué propiedad de la matriz de costes de una transición garantiza que el mejor corte de cada fila
  avanza (nunca retrocede), y qué pasa si se usa la optimización sin que la propiedad se cumpla?
  La matriz es la transición real de la partición de una secuencia en dos bloques con coste cuadrático,
  M[i][j] = dp₁[j] + (S_i − S_j)², que es de Monge. Cada fila está coloreada por su propio rango (intenso = barato)
  y su argmin más a la izquierda marcado; los argmin forman una escalera. El lector añade una perturbación ε o
  «hunde» celdas pulsándolas: aparecen violaciones de la desigualdad cuadrangular (aspas) y la escalera se rompe.
  Con «ventanas de divide y vencerás» se ve qué columnas examina la optimización en cada fila y dónde se equivoca.
*/

const N = 12;
const STAIR = 'var(--viz-2)';
const DC = 'var(--viz-3)';
const BAD = 'var(--viz-8)';

export default function OptMonotonicity({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [eps, setEps] = useState(0);
  const [seed, setSeed] = useState(7);
  const [dips, setDips] = useState<Set<string>>(() => new Set());
  const [showDc, setShowDc] = useState(true);
  const [ref, W] = useWidth<HTMLDivElement>(560);

  const cm = useMemo(() => costMatrix(N, seed, eps, dips), [seed, eps, dips]);
  const arg = useMemo(() => rowArgmins(cm), [cm]);
  const viol = useMemo(() => quadViolations(cm), [cm]);
  const dc = useMemo(() => dcTrace(cm), [cm]);

  let breakRow = -1;
  for (let i = 2; i <= N; i++)
    if (arg[i] < arg[i - 1]) {
      breakRow = i;
      break;
    }
  let wrongRows = 0;
  let extra = 0;
  for (let i = 1; i <= N; i++) {
    if (cm.M[i][dc.pick[i]] > cm.M[i][arg[i]] + 1e-12) {
      wrongRows++;
      extra += cm.M[i][dc.pick[i]] - cm.M[i][arg[i]];
    }
  }
  const brute = (N * (N + 1)) / 2;

  // geometría
  const left = 30;
  const top = 26;
  const cell = Math.max(18, Math.min(40, Math.floor((W - left - 8) / N)));
  const Wd = left + cell * N + 8;
  const H = top + cell * N + 8;
  const cx = (j: number) => px(left + (j + 0.5) * cell);
  const cy = (i: number) => px(top + (i - 0.5) * cell);

  const rowRange = (i: number) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let j = 0; j < i; j++) {
      lo = Math.min(lo, cm.M[i][j]);
      hi = Math.max(hi, cm.M[i][j]);
    }
    return [lo, hi];
  };

  const toggleDip = (i: number, j: number) => {
    setDips((d) => {
      const nd = new Set(d);
      const k = `${i},${j}`;
      if (nd.has(k)) nd.delete(k);
      else nd.add(k);
      return nd;
    });
  };

  const reset = () => {
    setEps(0);
    setSeed(7);
    setDips(new Set());
    setShowDc(true);
  };

  // escalera: de cada argmin al de la fila siguiente
  const stairs: { d: string; bad: boolean }[] = [];
  for (let i = 1; i < N; i++) {
    const a = arg[i];
    const b = arg[i + 1];
    stairs.push({ d: `M ${cx(a)} ${cy(i)} L ${cx(a)} ${cy(i + 1)} L ${cx(b)} ${cy(i + 1)}`, bad: b < a });
  }

  const status =
    viol.length === 0 && breakRow < 0
      ? { tone: 'good' as const, text: en ? 'The matrix satisfies the quadrangle inequality: argmins step down and right, and divide and conquer succeeds on every row.' : 'La matriz cumple la desigualdad cuadrangular: los argmin bajan en escalera hacia la derecha y divide y vencerás acierta en todas las filas.' }
      : breakRow > 0
        ? {
            tone: 'warn' as const,
            text: en ? `The staircase breaks at row ${breakRow}: its best split is left of row ${breakRow - 1}'s. ${wrongRows > 0 ? `Divide and conquer fails on ${wrongRows} ${wrongRows === 1 ? 'row' : 'rows'} without warning.` : 'This time divide and conquer succeeds by luck.'}` : `La escalera se rompe en la fila ${breakRow}: su mejor corte está a la izquierda del de la fila ${breakRow - 1}. ${wrongRows > 0 ? `Divide y vencerás falla en ${wrongRows} ${wrongRows === 1 ? 'fila' : 'filas'} sin dar ningún aviso.` : 'Esta vez divide y vencerás acierta por suerte.'}`,
          }
        : {
            tone: 'info' as const,
            text: en ? `There ${viol.length === 1 ? 'is' : 'are'} ${viol.length} quadrangle inequality ${viol.length === 1 ? 'violation' : 'violations'}, but the argmins remain monotone: the condition is sufficient, not necessary.` : `Hay ${viol.length} ${viol.length === 1 ? 'violación' : 'violaciones'} de la desigualdad cuadrangular, pero de momento los argmin siguen siendo monótonos: la condición es suficiente, no necesaria.`,
          };

  return (
    <Widget
      onReset={reset}
      hint={en ? String.raw`Click a cell to lower its cost to the row minimum (click again to restore it), or increase perturbation $\varepsilon$. Watch the argmin staircase.` : String.raw`Pulsa una celda para hundir su coste hasta el mínimo de su fila (otra vez para restaurarlo) o sube la perturbación $\varepsilon$. Observa la escalera de argmin.`}
      controls={
        <>
          <Slider label={en ? String.raw`Perturbation $\varepsilon$` : String.raw`Perturbación $\varepsilon$`} value={eps} min={0} max={1} step={0.01} onChange={setEps} format={(v) => v.toFixed(2)} />
          <Toggle label={en ? 'Divide-and-conquer windows' : 'Ventanas de divide y vencerás'} checked={showDc} onChange={setShowDc} color={DC} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              onClick={() => {
                setSeed((s) => s + 1);
                setDips(new Set());
              }}
            >
              {en ? 'Another sequence' : 'Otra secuencia'}
            </Button>
            <Button onClick={() => setDips(new Set())}>{en ? 'Remove dips' : 'Quitar hundimientos'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Adjacent 2×2 violations' : 'Violaciones en 2×2 vecinos'} value={String(viol.length)} color={viol.length ? BAD : undefined} />
          <Readout label={en ? 'Argmin staircase' : 'Escalera de argmin'} value={breakRow < 0 ? (en ? 'monotone' : 'monótona') : en ? `broken at row ${breakRow}` : `rota en la fila ${breakRow}`} emphasis={breakRow > 0} />
          <Readout label={en ? 'Evaluations: divide and conquer / all' : 'Evaluaciones: divide y vencerás / todas'} value={`${dc.evals} / ${brute}`} />
          <Readout label={en ? 'Rows with incorrect split' : 'Filas con corte erróneo'} value={String(wrongRows)} color={wrongRows ? BAD : undefined} />
          {wrongRows > 0 && <Readout label={en ? 'Extra cost (summed over rows)' : 'Coste perdido (suma por filas)'} value={short(extra, 3)} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={Wd} height={H} viewBox={`0 0 ${Wd} ${H}`} role="img" aria-label={en ? 'Cost matrix heatmap with each row’s argmin' : 'Mapa de calor de la matriz de costes con los argmin de cada fila'} style={{ display: 'block', margin: '0 auto', touchAction: 'manipulation' }}>
          <text x={left - 6} y={top - 9} textAnchor="end" style={{ font: 'italic 11px var(--font-serif)', fill: 'var(--ink-3)' }}>
            i \ j
          </text>
          {Array.from({ length: N }, (_, j) => (
            <text key={`c${j}`} x={cx(j)} y={top - 9} textAnchor="middle" style={{ font: '10.5px var(--font-mono)', fill: 'var(--viz-text)' }}>
              {j}
            </text>
          ))}
          {Array.from({ length: N }, (_, r) => {
            const i = r + 1;
            const [lo, hi] = rowRange(i);
            return (
              <g key={`r${i}`}>
                <text x={left - 6} y={px(cy(i) + 4)} textAnchor="end" style={{ font: '10.5px var(--font-mono)', fill: breakRow === i ? BAD : 'var(--viz-text)', fontWeight: breakRow === i ? 700 : 400 }}>
                  {i}
                </text>
                {Array.from({ length: N }, (_, j) => {
                  const x = px(left + j * cell);
                  const y = px(top + (i - 1) * cell);
                  if (j >= i) return <rect key={j} x={x + 0.5} y={y + 0.5} width={cell - 1} height={cell - 1} fill="var(--surface-sunken)" opacity={0.6} />;
                  const v = cm.M[i][j];
                  const t = hi - lo < 1e-12 ? 0 : (v - lo) / (hi - lo);
                  const dark = Math.round(100 * (1 - Math.pow(t, 0.55)));
                  const dipped = dips.has(`${i},${j}`);
                  return (
                    <g key={j} style={{ cursor: 'pointer' }} onClick={() => toggleDip(i, j)}>
                      <rect x={x + 0.5} y={y + 0.5} width={cell - 1} height={cell - 1} rx={2} fill={`color-mix(in oklab, var(--seq-700) ${dark}%, var(--seq-100))`} />
                      {dipped && <rect x={x + 2} y={y + 2} width={cell - 4} height={cell - 4} rx={2} fill="none" stroke={BAD} strokeWidth={1.5} strokeDasharray="3 2" />}
                    </g>
                  );
                })}
              </g>
            );
          })}
          {/* ventanas de divide y vencerás */}
          {showDc &&
            Array.from({ length: N }, (_, r) => {
              const i = r + 1;
              const [a, b] = dc.window[i];
              return (
                <rect
                  key={`w${i}`}
                  x={px(left + a * cell + 1.5)}
                  y={px(top + (i - 1) * cell + 3)}
                  width={px((b - a + 1) * cell - 3)}
                  height={cell - 6}
                  rx={5}
                  fill="none"
                  stroke={DC}
                  strokeWidth={2}
                  opacity={0.9}
                  pointerEvents="none"
                />
              );
            })}
          {/* escalera de argmin */}
          {stairs.map((s, k) => (
            <path key={`s${k}`} d={s.d} fill="none" stroke={s.bad ? BAD : STAIR} strokeWidth={s.bad ? 3 : 2.4} strokeLinejoin="round" opacity={0.95} pointerEvents="none" />
          ))}
          {Array.from({ length: N }, (_, r) => {
            const i = r + 1;
            const wrong = cm.M[i][dc.pick[i]] > cm.M[i][arg[i]] + 1e-12;
            return (
              <g key={`m${i}`} pointerEvents="none">
                <circle cx={cx(arg[i])} cy={cy(i)} r={Math.max(3.5, cell * 0.17)} fill={STAIR} stroke="var(--viz-surface)" strokeWidth={1.5} />
                {showDc && wrong && <circle cx={cx(dc.pick[i])} cy={cy(i)} r={Math.max(5, cell * 0.25)} fill="none" stroke={BAD} strokeWidth={2.2} />}
              </g>
            );
          })}
          {/* violaciones: aspa en la esquina común del bloque 2×2 */}
          {viol.map(([i, j]) => {
            const x = px(left + (j + 1) * cell);
            const y = px(top + i * cell);
            const s = Math.max(3, cell * 0.14);
            return (
              <g key={`v${i}-${j}`} pointerEvents="none">
                <circle cx={x} cy={y} r={s + 2.5} fill="var(--viz-surface)" opacity={0.9} />
                <path d={`M ${px(x - s)} ${px(y - s)} L ${px(x + s)} ${px(y + s)} M ${px(x - s)} ${px(y + s)} L ${px(x + s)} ${px(y - s)}`} stroke={BAD} strokeWidth={2} />
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'leftmost argmin of each row and staircase' : 'argmin más a la izquierda de cada fila y su escalera', color: STAIR, kind: 'line' },
            ...(showDc ? [{ label: en ? 'columns examined by divide and conquer' : 'columnas que examina divide y vencerás', color: DC, kind: 'line' as const }] : []),
            { label: en ? 'quadrangle inequality violation or incorrect split' : 'violación de la desigualdad cuadrangular o corte erróneo', color: BAD, kind: 'dot' },
            { label: en ? 'cell cost within its row: darker means cheaper' : 'coste de cada celda dentro de su fila: más intenso, más barato', color: 'var(--seq-600)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
