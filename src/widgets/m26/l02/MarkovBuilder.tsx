import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Callout, Legend, MatrixInput, Player, Readout, Select, Widget, num, pct, r2, useNarrow, useStepper } from '@/widgets/kit';

const NAMES = ['A', 'B', 'C', 'D'];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-4)'];
const POS: [number, number][] = [[95, 100], [95, 245], [430, 100], [430, 245]];
const INITIAL = [[1, 1, 0, 0], [1, 1, 0, 0], [0, 0, 1, 1], [0, 0, 1, 1]];

/** Componentes fuertemente conexas mediante cierre transitivo sobre cuatro estados. */
function classes(p: number[][]) {
  const reach = p.map((row, i) => row.map((v, j) => i === j || v > 0));
  for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    reach[i][j] = reach[i][j] || (reach[i][k] && reach[k][j]);
  }
  const seen = new Set<number>();
  const groups: { members: number[]; closed: boolean }[] = [];
  for (let i = 0; i < 4; i++) {
    if (seen.has(i)) continue;
    const members = NAMES.map((_, j) => j).filter((j) => reach[i][j] && reach[j][i]);
    members.forEach((j) => seen.add(j));
    const closed = members.every((a) => p[a].every((v, b) => v === 0 || members.includes(b)));
    groups.push({ members, closed });
  }
  return groups;
}

/** Matriz de pesos editable, clases comunicantes y flujo exacto de una ley finita. */
export default function MarkovBuilder({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [weights, setWeights] = useState<number[][]>(() => INITIAL.map((row) => [...row]));
  const [start, setStart] = useState('0');
  const stepper = useStepper(21, { interval: 700 });
  const narrow = useNarrow();
  const emptyRows = weights.map((row, i) => row.reduce((a, b) => a + b, 0) === 0 ? i : -1).filter((i) => i >= 0);
  const p = useMemo(() => emptyRows.length ? null : weights.map((row) => {
    const sum = row.reduce((a, b) => a + b, 0);
    return row.map((value) => value / sum);
  }), [weights]);
  const groups = useMemo(() => p ? classes(p) : [], [p]);
  const mu = useMemo(() => {
    let v: number[] = NAMES.map((_, i) => i === Number(start) ? 1 : 0);
    if (!p) return v;
    for (let n = 0; n < stepper.step; n++) v = NAMES.map((_, j) => v.reduce((sum, mass, i) => sum + mass * p[i][j], 0));
    return v;
  }, [p, start, stepper.step]);
  const update = (w: number[][]) => { setWeights(w); stepper.reset(); };
  const reset = () => { setWeights(INITIAL.map((row) => [...row])); setStart('0'); stepper.reset(); };
  const colorOf = (i: number) => COLORS[groups.findIndex((group) => group.members.includes(i))] ?? 'var(--ink-3)';

  return <Widget locale={locale} layout="bottom" onReset={reset} hint={tr("Edita los pesos o abre la salida de B hacia C. Reproduce los pasos y compara clases cerradas con masa que sale.")} controls={<>
    <div style={{ gridColumn: '1 / -1', minWidth: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))', gap: '1rem' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', marginBottom: '0.4rem' }}>{""}{tr("Pesos de aristas: fila de origen, columna de destino")}{""}</div>
        <MatrixInput value={weights} onChange={update} min={0} max={9} step={0.1} digits={1} name={tr("Pesos de transición")} />
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Orden de filas y columnas: A, B, C, D. Un peso cero elimina la arista.")}{""}</p>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', marginBottom: '0.4rem' }}>{""}{tr("Matriz P tras normalizar cada fila")}{""}</div>
        {p ? <MatrixInput value={p} digits={2} name={tr("Probabilidades de transición")} /> : <Callout tone="warn">{""}{tr("La matriz no está definida hasta que cada fila tenga algún peso positivo.")}{""}</Callout>}
      </div>
    </div>
    <Select label={tr("Estado inicial")} value={start} options={NAMES.map((name, i) => ({ value: String(i), label: name }))} onChange={(v) => { setStart(v); stepper.reset(); }} />
    <Button onClick={() => { const next = weights.map((row) => [...row]); next[1][2] = next[1][2] > 0 ? 0 : 1; update(next); }}>{weights[1][2] > 0 ? tr("Cortar salida B → C") : tr("Abrir salida B → C")}</Button>
    {p && <div style={{ gridColumn: '1 / -1', minWidth: 0 }}><Player locale={locale} stepper={stepper} label={(n) => `${en ? "step " : "paso "}${n}`} /></div>}
  </>} readouts={p ? <>
    {groups.map((group, index) => <Readout key={index} color={COLORS[index]} label={`${en ? "Class {" : "Clase {"}${group.members.map((i) => NAMES[i]).join(', ')}}`} value={group.closed ? tr("cerrada, recurrente") : tr("abierta, transitoria")} />)}
    <Readout label={tr("Masa total")} value={num(mu.reduce((a, b) => a + b, 0), 4)} />
  </> : <Readout label={tr("Filas sin salida")} value={emptyRows.map((i) => NAMES[i]).join(', ')} />}>
    {p ? <>
      <svg viewBox="0 0 525 345" role="img" aria-label={`${en ? "Four-state chain, distribution at step " : "Cadena de cuatro estados, ley en el paso "}${stepper.step}`} style={{ display: 'block', width: '100%', height: narrow ? 280 : 'auto' }} preserveAspectRatio="xMidYMid meet">
        {p.flatMap((row, i) => row.map((prob, j) => {
          if (prob === 0) return null;
          const [ax, ay] = POS[i];
          const [bx, by] = POS[j];
          const flow = mu[i] * prob;
          const width = 1 + 7 * flow;
          if (i === j) {
            return <g key={`${i}-${j}`}><path d={`M ${ax - 17},${ay - 28} C ${ax - 55},${ay - 92} ${ax + 55},${ay - 92} ${ax + 17},${ay - 28}`} fill="none" stroke="var(--viz-5)" opacity={flow > 0 ? 0.8 : 0.3} strokeWidth={width} /><path d={`M ${ax + 17},${ay - 28} l -9,-5 l 8,-5 Z`} fill="var(--viz-5)" opacity={flow > 0 ? 0.8 : 0.3} /></g>;
          }
          const dx = bx - ax, dy = by - ay, length = Math.hypot(dx, dy);
          const ux = dx / length, uy = dy / length;
          const sx = ax + ux * 35, sy = ay + uy * 35, ex = bx - ux * 35, ey = by - uy * 35;
          const cx = (ax + bx) / 2 - uy * 25, cy = (ay + by) / 2 + ux * 25;
          const angle = Math.atan2(ey - cy, ex - cx);
          const wing = (a: number) => [r2(ex - 10 * Math.cos(angle + a)), r2(ey - 10 * Math.sin(angle + a))];
          const left = wing(0.48), right = wing(-0.48);
          return <g key={`${i}-${j}`}><path d={`M ${r2(sx)},${r2(sy)} Q ${r2(cx)},${r2(cy)} ${r2(ex)},${r2(ey)}`} fill="none" stroke="var(--viz-5)" opacity={flow > 0 ? 0.8 : 0.3} strokeWidth={r2(width)} /><path d={`M ${r2(ex)},${r2(ey)} L ${left[0]},${left[1]} L ${right[0]},${right[1]} Z`} fill="var(--viz-5)" opacity={flow > 0 ? 0.8 : 0.3} /></g>;
        }))}
        {POS.map(([x, y], i) => <g key={i}>
          <circle cx={x} cy={y} r="33" fill="var(--surface)" stroke={colorOf(i)} strokeWidth="4" />
          <circle cx={x} cy={y} r={r2(27 * Math.sqrt(mu[i]))} fill={colorOf(i)} opacity="0.22" />
          <text x={x} y={y - 2} textAnchor="middle" fill="var(--ink)" fontSize="16" fontWeight="700">{NAMES[i]}</text>
          <text x={x} y={y + 17} textAnchor="middle" fill="var(--ink)" fontSize="12">{pct(mu[i], 1)}</text>
        </g>)}
      </svg>
      <Legend items={[
        { label: tr("Color del contorno: clase comunicante"), color: 'var(--viz-1)', kind: 'dot' },
        { label: tr("Grosor de flecha: masa que sale en el siguiente paso"), color: 'var(--viz-5)', kind: 'line' },
      ]} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El área interior de cada nodo representa su probabilidad actual. Las flechas tenues indican transiciones posibles con flujo cero.")}{""}</p>
    </> : <Callout tone="warn">{""}{tr("Añade un peso positivo a cada fila vacía:")}{" "}{emptyRows.map((i) => NAMES[i]).join(', ')}{""}{tr(". No se inventa una transición para esas filas.")}{""}</Callout>}
  </Widget>;
}
