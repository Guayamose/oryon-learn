import { useMemo, useState, type CSSProperties } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Curve,
  Label,
  Segmented,
  Select,
  Button,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  type Vec2,
} from '@/widgets/kit';
import { givens, fx, tx, useElementWidth } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Anular entradas con rotaciones de Givens.
  Pregunta: ¿cómo anula una rotación de Givens una entrada concreta, y en qué orden hay que aplicarlas para llegar
  a una R triangular? El lector pulsa una entrada bajo la diagonal; una rotación de dos filas la anula. El panel
  pequeño muestra la rotación en el plano de esas dos filas: el vector (a, b) gira hasta (r, 0). Si elige mal el
  orden, una rotación vuelve a llenar una entrada ya anulada. La norma de Frobenius no cambia nunca.
*/

type Pivot = 'above' | 'diag';
type PresetKey = 'densa' | 'hessenberg' | 'update';
const PRESETS: Record<PresetKey, { label: string; M: number[][]; pivot: Pivot }> = {
  densa: {
    label: 'Densa 5 × 3',
    M: [
      [3, 1, 2],
      [1, 2, 1],
      [2, 1, 1],
      [1, 2, 3],
      [2, 3, 1],
    ],
    pivot: 'above',
  },
  hessenberg: {
    label: 'Hessenberg 4 × 4',
    M: [
      [2, 1, 1, 3],
      [1, 3, 1, 1],
      [0, 2, 1, 2],
      [0, 0, 1, 3],
    ],
    pivot: 'above',
  },
  update: {
    label: 'R más una fila nueva',
    M: [
      [3, 1, 2],
      [0, 2, 1],
      [0, 0, 1],
      [2, 1, 3],
    ],
    pivot: 'diag',
  },
};

interface Rot {
  p: number;
  i: number;
  j: number;
  a: number;
  b: number;
  c: number;
  s: number;
  r: number;
  fill: [number, number][];
}

const below = (M: number[][]) => M.reduce((acc, row, i) => acc + row.filter((v, j) => i > j && v !== 0).length, 0);
const frob = (M: number[][]) => Math.sqrt(M.reduce((a, row) => a + row.reduce((b, v) => b + v * v, 0), 0));

function rotate(M: number[][], p: number, i: number, j: number): { M: number[][]; rot: Rot } {
  const a = M[p][j];
  const b = M[i][j];
  const { c, s, r } = givens(a, b);
  const N = M.map((row) => row.slice());
  const fill: [number, number][] = [];
  for (let k = 0; k < M[0].length; k++) {
    const x = M[p][k];
    const y = M[i][k];
    // dos ceros siguen siendo cero exacto; el resto, tal cual (sin maquillar el redondeo)
    N[p][k] = c * x + s * y;
    N[i][k] = -s * x + c * y;
  }
  N[i][j] = 0; // la entrada elegida es cero por construcción (en coma flotante queda del orden de u·r)
  for (let k = 0; k < M[0].length; k++)
    for (const row of [p, i]) if (row > k && M[row][k] === 0 && N[row][k] !== 0 && !(row === i && k === j)) fill.push([row, k]);
  return { M: N, rot: { p, i, j, a, b, c, s, r, fill } };
}

/** Siguiente rotación del orden estándar: columna a columna, de abajo arriba. */
function nextStandard(M: number[][], pivot: Pivot): [number, number, number] | null {
  const m = M.length;
  const n = M[0].length;
  for (let j = 0; j < Math.min(n, m - 1); j++)
    for (let i = m - 1; i > j; i--) if (M[i][j] !== 0) return [pivot === 'above' ? i - 1 : j, i, j];
  return null;
}

/**
 * Interactivo de m02-l09: rotaciones de Givens que anulan entradas una a una; orden de anulación, relleno,
 * matrices de Hessenberg y actualización de R al añadir una fila.
 */
export default function GivensZeroing({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('densa');
  const [pivot, setPivot] = useState<Pivot>('above');
  const [hist, setHist] = useState<{ M: number[][]; rot: Rot | null }[]>([{ M: PRESETS.densa.M, rot: null }]);
  const [stageRef, stageW] = useElementWidth<HTMLDivElement>(600);
  const narrow = stageW < 560;

  const cur = hist[hist.length - 1];
  const M = cur.M;
  const last = cur.rot;
  const m = M.length;
  const n = M[0].length;
  const start = PRESETS[preset].M;
  const minRot = useMemo(() => below(start), [start]);
  const scale = useMemo(() => Math.max(...start.flat().map(Math.abs)), [start]);
  const left = below(M);
  const count = hist.length - 1;
  const done = left === 0;

  const pivotOf = (i: number, j: number) => (pivot === 'above' ? i - 1 : j);
  const apply = (i: number, j: number) => {
    const p = pivotOf(i, j);
    if (p < 0 || p === i || M[i][j] === 0) return;
    const res = rotate(M, p, i, j);
    setHist((h) => [...h, res]);
  };
  const reset = (k: PresetKey = preset) => {
    setHist([{ M: PRESETS[k].M, rot: null }]);
  };
  const stepStd = () => {
    const nx = nextStandard(M, pivot);
    if (nx) setHist((h) => [...h, rotate(M, nx[0], nx[1], nx[2])]);
  };

  const fillSet = new Set((last?.fill ?? []).map(([r, c]) => `${r},${c}`));
  const cellBg = (v: number) => {
    if (v === 0) return 'transparent';
    const t = Math.min(1, Math.abs(v) / scale);
    return `color-mix(in srgb, var(--seq-500) ${(12 + 45 * t).toFixed(0)}%, transparent)`;
  };
  const cw = narrow ? 50 : 58;

  // vista de la rotación en el plano de las dos filas
  const ab: Vec2 | null = last ? [last.a, last.b] : null;
  const rv: Vec2 | null = last ? [last.r, 0] : null;
  const R = last ? Math.max(Math.abs(last.r), 0.5) : 1;
  const theta = last ? Math.atan2(last.b, last.a) : 0;

  let callout: { tone: 'info' | 'good' | 'warn'; text: string };
  if (last && last.fill.length)
    callout = {
      tone: 'warn',
      text: english ? `Rotating rows ${last.p + 1} and ${last.i + 1} filled ${last.fill.map(([r, c]) => `$(${r + 1}, ${c + 1})$`).join(', ')} again: a rotation mixes both entire rows, including already cleared columns. Undo and try another order or a diagonal pivot.` : `La rotación de las filas ${last.p + 1} y ${last.i + 1} ha vuelto a llenar ${last.fill.map(([r, c]) => `$(${r + 1}, ${c + 1})$`).join(', ')}: una rotación mezcla las dos filas enteras, también las columnas ya limpias. Deshaz y prueba otro orden o el pivote en la diagonal.`,
    };
  else if (done)
    callout = {
      tone: 'good',
      text: english ? `Upper triangular in ${count} rotations (minimum ${minRot}). It is $\\mat{R} = \\mat{G}_k \\cdots \\mat{G}_1 \\mat{A}$, and $\\mat{Q} = \\mat{G}_1\\T \\cdots \\mat{G}_k\\T$ is orthogonal.` : `Triangular superior en ${count} rotaciones (mínimo ${minRot}). Es $\\mat{R} = \\mat{G}_k \\cdots \\mat{G}_1 \\mat{A}$, y $\\mat{Q} = \\mat{G}_1\\T \\cdots \\mat{G}_k\\T$ es ortogonal.`,
    };
  else if (last)
    callout = { tone: 'info', text: english ? `Only rows ${last.p + 1} and ${last.i + 1} changed. Each column norm and the whole matrix norm are preserved.` : `Solo han cambiado las filas ${last.p + 1} y ${last.i + 1}. La norma de cada columna y la de toda la matriz se conservan.` };
  else callout = { tone: 'info', text: english ? 'Click a shaded entry below the diagonal to zero it by rotating its row with the pivot row.' : 'Pulsa una entrada sombreada bajo la diagonal para anularla girando su fila con la fila pivote.' };

  return (
    <Widget
      locale={locale}
      hint={english ? 'Click entries below the diagonal (or “Next rotation”). Try zeroing the top entry of a column first using pivot “row $i - 1$”.' : 'Pulsa entradas bajo la diagonal (o «Siguiente rotación»). Prueba a anular primero la de arriba de una columna con el pivote «fila $i - 1$».'}
      onReset={() => {
        setPreset('densa');
        setPivot('above');
        reset('densa');
      }}
      controls={
        <>
          <Select
            label={english ? 'Matrix' : 'Matriz'}
            value={preset}
            onChange={(k) => {
              setPreset(k);
              setPivot(PRESETS[k].pivot);
              reset(k);
            }}
            options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: english ? ({ densa: 'Dense 5 × 3', hessenberg: 'Hessenberg 4 × 4', update: 'R plus a new row' })[k] : PRESETS[k].label }))}
          />
          <Segmented
            label={english ? 'Pivot row to zero $(i, j)$' : 'Fila pivote para anular $(i, j)$'}
            value={pivot}
            onChange={setPivot}
            options={[
              { value: 'above', label: english ? 'Row $i - 1$' : 'Fila $i - 1$' },
              { value: 'diag', label: english ? 'Row $j$' : 'Fila $j$' },
            ]}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <Button variant="primary" onClick={stepStd} disabled={done}>
              {english ? 'Next rotation' : 'Siguiente rotación'}
            </Button>
            <Button onClick={() => setHist((h) => (h.length > 1 ? h.slice(0, -1) : h))} disabled={hist.length <= 1}>
              {english ? 'Undo' : 'Deshacer'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <LiveTex
            tex={
              last
                ? `\\begin{bmatrix} c & s \\\\ -s & c \\end{bmatrix} = \\begin{bmatrix} ${tx(last.c, 3)} & ${tx(last.s, 3)} \\\\ ${tx(-last.s, 3)} & ${tx(last.c, 3)} \\end{bmatrix}`
                : '\\begin{bmatrix} c & s \\\\ -s & c \\end{bmatrix}'
            }
            caption={last ? `${english ? 'rows' : 'filas'} ${last.p + 1} ${english ? 'and' : 'y'} ${last.i + 1}, $\\theta = ${((theta * 180) / Math.PI).toFixed(1)}°$` : (english ? 'no rotations yet' : 'aún no hay rotaciones')}
          />
          <Readout label={english ? 'Rotations applied' : 'Rotaciones aplicadas'} value={`${count}`} emphasis />
          <Readout label={english ? 'Nonzero below diagonal' : 'No nulas bajo la diagonal'} value={`${left}`} />
          <Readout label={english ? '$\\norm{\\mat{A}}_F$ (invariant)' : '$\\norm{\\mat{A}}_F$ (invariante)'} value={fx(frob(M), 4)} />
          <Callout tone={callout.tone}>
            <RichText text={callout.text} />
          </Callout>
        </>
      }
    >
      <div ref={stageRef} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--s-4)', alignItems: 'flex-start', justifyContent: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <div role="grid" aria-label={english ? 'Matrix being triangularized' : 'Matriz que se triangula'} style={{ display: 'grid', gridTemplateColumns: `1.4rem repeat(${n}, ${cw}px)`, gap: 4, alignItems: 'center' }}>
            {M.map((row, i) => (
              <div key={i} role="row" style={{ display: 'contents' }}>
                <span
                  style={{
                    fontSize: 11,
                    color: last && (i === last.p || i === last.i) ? 'var(--ink)' : 'var(--ink-3)',
                    fontWeight: last && (i === last.p || i === last.i) ? 700 : 500,
                    textAlign: 'right',
                    paddingRight: 4,
                    borderRight: last && (i === last.p || i === last.i) ? '3px solid var(--viz-4)' : '3px solid transparent',
                  }}
                >
                  {i + 1}
                </span>
                {row.map((v, j) => {
                  const sub = i > j;
                  const target = sub && v !== 0;
                  const p = pivotOf(i, j);
                  const isFill = fillSet.has(`${i},${j}`);
                  const justZeroed = last && last.i === i && last.j === j;
                  const style: CSSProperties = {
                    height: 34,
                    borderRadius: 6,
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12.5,
                    fontVariantNumeric: 'tabular-nums',
                    color: v === 0 ? 'var(--ink-3)' : 'var(--ink)',
                    background: cellBg(v),
                    border: isFill ? '2px solid var(--status-warning)' : justZeroed ? '2px solid var(--viz-5)' : sub ? '1px dashed var(--line-strong)' : '1px solid transparent',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                    cursor: target ? 'pointer' : 'default',
                  };
                  return target ? (
                    <button key={j} type="button" role="gridcell" style={style} onClick={() => apply(i, j)} title={english ? `Zero (${i + 1}, ${j + 1}) by rotating rows ${p + 1} and ${i + 1}` : `Anular (${i + 1}, ${j + 1}) rotando las filas ${p + 1} y ${i + 1}`} aria-label={english ? `Zero entry (${i + 1}, ${j + 1}), value ${fx(v, 2)}, rotating rows ${p + 1} and ${i + 1}` : `Anular la entrada (${i + 1}, ${j + 1}), valor ${fx(v, 2)}, rotando las filas ${p + 1} y ${i + 1}`}>
                      {fx(v, 2)}
                    </button>
                  ) : (
                    <span key={j} role="gridcell" style={style}>
                      {v === 0 ? '0' : fx(v, 2)}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', maxWidth: 320, textAlign: 'center' }}>
            {english ? 'Dashed: entries to zero. Magenta outline: last zeroed; amber: fill-in.' : 'Discontinuas: entradas que hay que anular. Contorno magenta: la última anulada; ámbar: relleno.'}
          </div>
        </div>
        <div style={{ width: narrow ? Math.min(260, stageW) : 230 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', textAlign: 'center', marginBottom: 2 }}>
            <RichText text={last ? (english ? `Rotation in the plane of rows ${last.p + 1} and ${last.i + 1} (column ${last.j + 1})` : `La rotación en el plano de las filas ${last.p + 1} y ${last.i + 1} (columna ${last.j + 1})`) : (english ? 'Rotation in the plane of the two rows' : 'La rotación en el plano de las dos filas')} />
          </div>
          <Legend
            items={[
              { label: english ? '$(a, b)$ before' : '$(a, b)$ antes', color: 'var(--viz-1)', kind: 'arrow' },
              { label: english ? '$(r, 0)$ after' : '$(r, 0)$ después', color: 'var(--viz-5)', kind: 'arrow' },
            ]}
          />
          <Plot x={[-1.25 * R, 1.25 * R]} y={[-1.25 * R, 1.25 * R]} ticks={false} grid="major" xStep={R} yStep={R} ariaLabel={english ? 'Givens rotation in the plane of the two rows' : 'La rotación de Givens en el plano de las dos filas'}>
            {ab && rv && (
              <>
                <Curve points={Array.from({ length: 61 }, (_, k) => [R * Math.cos((k * Math.PI) / 30), R * Math.sin((k * Math.PI) / 30)] as Vec2)} color="var(--ink-3)" width={1} dashed opacity={0.6} />
                {Math.abs(theta) > 0.03 && (
                  <Curve points={Array.from({ length: 31 }, (_, k) => [0.42 * R * Math.cos((theta * k) / 30), 0.42 * R * Math.sin((theta * k) / 30)] as Vec2)} color="var(--ink-2)" width={1.25} />
                )}
                {Math.abs(theta) > 0.2 && <Label at={[0.58 * R * Math.cos(theta / 2), 0.58 * R * Math.sin(theta / 2)]} tex="\theta" size={12} />}
                <Arrow to={ab} color="var(--viz-1)" width={2.25} label="(a, b)" labelOffset={[ab[0] >= 0 ? 16 : -16, ab[1] >= 0 ? -10 : 12]} />
                <Arrow to={rv} color="var(--viz-5)" width={2.25} label="(r, 0)" labelOffset={[0, 16]} />
              </>
            )}
          </Plot>
          {!last && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', textAlign: 'center', marginTop: 4 }}>
              {english ? 'Click a shaded entry to see its rotation here.' : 'Pulsa una entrada sombreada para ver su giro aquí.'}
            </div>
          )}
          {last && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', textAlign: 'center', marginTop: 4 }}>
              <RichText text={`$a = ${tx(last.a, 2)}$, $b = ${tx(last.b, 2)}$, $r = \\sqrt{a^2 + b^2} = ${tx(last.r, 3)}$`} />
            </div>
          )}
        </div>
      </div>
    </Widget>
  );
}
