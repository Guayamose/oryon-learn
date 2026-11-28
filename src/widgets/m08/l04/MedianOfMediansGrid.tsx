import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, ControlGroup, Readout, Callout, RichText, Legend, useWidth, r2 } from '@/widgets/kit';
import { guaranteedFraction, momGrid, recurrenceSum, remainingFraction } from './lib';

const C_LESS = 'var(--viz-1)';
const C_GREATER = 'var(--viz-8)';
const C_PIVOT = 'var(--viz-2)';
const mono = 'var(--font-mono)';
const GROUPS = [3, 5, 7, 9];

const f2 = (x: number) => x.toFixed(2).replace('-', '−');
const f1pct = (x: number) => `${(100 * x).toFixed(1)} %`;

/**
 * Interactivo 3 de m08-l04: la rejilla de la mediana de medianas.
 * Los n elementos se reparten en grupos de g, cada grupo se ordena (columna) y las columnas se ordenan por su mediana.
 * El pivote es la mediana de las medianas: todo lo que queda abajo y a la izquierda es menor, arriba y a la derecha, mayor.
 */
export default function MedianOfMediansGrid({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [g, setG] = useState(5);
  const [c, setC] = useState(9);
  const [seed, setSeed] = useState(3);
  const [reveal, setReveal] = useState(false);
  const [ref, W] = useWidth<HTMLDivElement>(560, 240);

  const grid = useMemo(() => momGrid(c, g, seed), [c, g, seed]);

  const marginL = 34;
  const marginT = 8;
  const cell = Math.max(14, Math.min(Math.floor(400 / g), 46, (W - marginL - 8) / c));
  const gridW = c * cell;
  const gridH = g * cell;
  const svgH = marginT + gridH + 30;
  const xOf = (col: number) => marginL + col * cell;
  const yOf = (row: number) => marginT + (g - 1 - row) * cell;
  const showNums = cell >= 21;

  const L = grid.lessGuaranteed + 1;
  const G = grid.greaterGuaranteed + 1;
  const remain = grid.n - Math.min(L, G);
  const alpha = remainingFraction(g);
  const sum = recurrenceSum(g);

  const cells = grid.cells.map((k) => {
    let fill = 'var(--surface-2)';
    let op = 1;
    if (k.kind === 'less') {
      fill = C_LESS;
      op = 0.85;
    } else if (k.kind === 'greater') {
      fill = C_GREATER;
      op = 0.85;
    } else if (k.kind === 'pivot') {
      fill = C_PIVOT;
    } else if (reveal) {
      fill = k.actual === 'less' ? C_LESS : C_GREATER;
      op = 0.28;
    }
    return (
      <g key={`${k.col}-${k.row}`}>
        <rect x={r2(xOf(k.col) + 1)} y={r2(yOf(k.row) + 1)} width={r2(cell - 2)} height={r2(cell - 2)} rx={3} fill={fill} opacity={op} stroke={k.kind === 'pivot' ? 'var(--ink)' : 'none'} strokeWidth={1.6} />
        {showNums && (
          <text x={r2(xOf(k.col) + cell / 2)} y={r2(yOf(k.row) + cell / 2 + 3.5)} textAnchor="middle" fontSize={10} fontFamily={mono} fill={k.kind === 'unknown' && !reveal ? 'var(--ink-3)' : 'var(--ink)'} fillOpacity={k.kind === 'unknown' && reveal ? 0.75 : 1}>
            {k.value}
          </text>
        )}
      </g>
    );
  });

  const verdict = sum < 0.9999 ? (en ? `${f2(sum)}, less than 1: the total cost is linear, $\\Theta(n)$.` : `${f2(sum)}, menor que 1: el coste total es lineal, $\\Theta(n)$.`) : sum < 1.0001 ? (en ? `exactly 1: the recurrence gives only $\\bigO(n\\log n)$, not a linear bound.` : `exactamente 1: la recurrencia solo da $\\bigO(n\\log n)$, no una cota lineal.`) : (en ? `${f2(sum)}, greater than 1: the recurrence gives more than $n\\log n$.` : `${f2(sum)}, mayor que 1: la recurrencia da más que $n\\log n$.`);

  return (
    <Widget
      layout="bottom"
      hint={en ? "Each column is a group sorted from bottom (smaller) to top (larger); columns are sorted by their median. Change the group size and see the guaranteed fraction." : "Cada columna es un grupo ordenado de abajo (menor) a arriba (mayor); las columnas van ordenadas por su mediana. Cambia el tamaño del grupo y mira qué fracción queda garantizada."}
      onReset={() => {
        setG(5);
        setC(9);
        setSeed(3);
        setReveal(false);
      }}
      controls={
        <>
          <ControlGroup title={en ? "Groups" : "Grupos"}>
            <Segmented label={en ? "Group size" : "Tamaño del grupo"} value={String(g) as '3'} onChange={(v) => setG(Number(v))} options={GROUPS.map((x) => ({ value: String(x) as '3', label: String(x) }))} />
            <Slider label={en ? "Number of groups" : "Número de grupos"} value={c} min={3} max={15} step={2} format={(x) => String(x)} onChange={setC} />
          </ControlGroup>
          <ControlGroup title={en ? "Data" : "Datos"}>
            <Toggle label={en ? "Show actual order of unguaranteed elements" : "Mostrar el orden real de lo no garantizado"} checked={reveal} onChange={setReveal} />
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New data" : "Otros datos"}</Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Elements $n$" : "Elementos $n$"} value={String(grid.n)} />
          <Readout label={en ? "Guaranteed smaller" : "Menores garantizados"} value={`${grid.lessGuaranteed}  (${f1pct(grid.lessGuaranteed / grid.n)})`} color={C_LESS} />
          <Readout label={en ? "Guaranteed larger" : "Mayores garantizados"} value={`${grid.greaterGuaranteed}  (${f1pct(grid.greaterGuaranteed / grid.n)})`} color={C_GREATER} />
          <Readout label={en ? "Bound $(g+1)/(4g)$" : "Límite $(g+1)/(4g)$"} value={f1pct(guaranteedFraction(g))} />
          <Readout label={en ? "Recursion on at most" : "Recursión en como mucho"} value={`${remain}  (${f1pct(remain / grid.n)})`} emphasis />
          <Readout label={en ? "Actual pivot rank" : "Rango real del pivote"} value={`${grid.rank} ${en ? 'of' : 'de'} ${grid.n}`} />
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ padding: '0 0.1rem 0.35rem' }}>
          <Legend
            items={[
              { label: en ? 'less than pivot (guaranteed)' : 'menor que el pivote (seguro)', color: C_LESS, kind: 'area' },
              { label: en ? 'greater than pivot (guaranteed)' : 'mayor que el pivote (seguro)', color: C_GREATER, kind: 'area' },
              { label: en ? 'pivot: median of medians' : 'pivote: mediana de medianas', color: C_PIVOT, kind: 'area' },
              { label: en ? 'not guaranteed' : 'sin garantía', color: 'var(--surface-2)', kind: 'area' },
            ]}
          />
        </div>
        <svg width={W} height={svgH} role="img" aria-label={en ? "Median-of-medians grid" : "Rejilla de la mediana de medianas"} style={{ display: 'block', overflow: 'visible' }}>
          {/* línea de las medianas de grupo */}
          <line x1={marginL - 4} x2={r2(marginL + gridW + 2)} y1={r2(yOf(grid.pr) + cell / 2)} y2={r2(yOf(grid.pr) + cell / 2)} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="4 3" opacity={0.7} />
          <text x={marginL - 6} y={r2(yOf(grid.pr) + cell / 2 + 3.5)} textAnchor="end" fontSize={9.5} fill="var(--ink-2)">
            med.
          </text>
          <text x={marginL - 6} y={r2(yOf(g - 1) + 11)} textAnchor="end" fontSize={9.5} fill="var(--ink-3)">
            {en ? 'larger' : 'mayor'}
          </text>
          <text x={marginL - 6} y={r2(yOf(0) + cell - 4)} textAnchor="end" fontSize={9.5} fill="var(--ink-3)">
            {en ? 'smaller' : 'menor'}
          </text>
          {cells}
          <text x={marginL} y={r2(marginT + gridH + 16)} textAnchor="start" fontSize={10.5} fill="var(--ink-2)">
            {W < 480 ? (en ? 'groups, by increasing median →' : 'grupos, por mediana creciente →') : (en ? `each column is a sorted group of ${g}; columns are sorted by median →` : `cada columna es un grupo de ${g}, ordenado; las columnas, por su mediana →`)}
          </text>
        </svg>
        {/* coeficientes de la recurrencia para cada tamaño de grupo */}
        <div style={{ marginTop: '0.5rem', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
          <div style={{ fontWeight: 600, paddingBottom: '0.25rem' }}>
            <RichText text={en ? "Recurrence $T(n) \\le T(n/g) + T(\\alpha n) + O(n)$: coefficient sum $1/g + \\alpha$" : "Recurrencia $T(n) \\le T(n/g) + T(\\alpha n) + O(n)$: suma de coeficientes $1/g + \\alpha$"} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) auto', gap: '0.2rem 0.6rem', alignItems: 'center' }}>
            {GROUPS.map((x) => {
              const s = recurrenceSum(x);
              const active = x === g;
              return (
                <div key={x} style={{ display: 'contents' }}>
                  <span style={{ fontFamily: mono, fontWeight: active ? 700 : 400, color: active ? 'var(--ink)' : 'var(--ink-2)' }}>g = {x}</span>
                  <div style={{ position: 'relative', height: 10, background: 'var(--surface-2)', borderRadius: 999, minWidth: 0 }}>
                    <div style={{ width: `${Math.min(100, (100 * s) / 1.2)}%`, height: '100%', borderRadius: 999, background: s < 0.9999 ? 'var(--viz-3)' : 'var(--viz-8)', opacity: active ? 1 : 0.45 }} />
                    <div style={{ position: 'absolute', left: `${100 / 1.2}%`, top: -3, bottom: -3, width: 2, background: 'var(--ink)' }} title="1" />
                  </div>
                  <span style={{ fontFamily: mono, minWidth: '4ch', textAlign: 'right', fontWeight: active ? 700 : 400 }}>{f2(s)}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div style={{ marginTop: '0.5rem' }}>
          <Callout tone={sum < 0.9999 ? 'good' : 'warn'}>
            <RichText text={en ? `With groups of ${g}: $\\alpha = ${3 * g - 1}/${4 * g} \\approx ${f2(alpha)}$ and the sum $1/g + \\alpha$ is ${verdict}` : `Con grupos de ${g}: $\\alpha = ${3 * g - 1}/${4 * g} \\approx ${f2(alpha)}$ y la suma $1/g + \\alpha$ vale ${verdict}`} />
          </Callout>
        </div>
      </div>
    </Widget>
  );
}
