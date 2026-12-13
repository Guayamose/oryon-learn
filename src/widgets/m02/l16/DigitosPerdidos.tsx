import { useMemo, useState, type ReactNode } from 'react';
import {
  Widget,
  Plot,
  PointMark,
  Segment,
  Label,
  Segmented,
  Slider,
  Toggle,
  Readout,
  Callout,
  RichText,
  Legend,
  rng,
  type LegendItem,
} from '@/widgets/kit';
import { hilbert, HILBERT_KAPPA, solveGauss, matmulR, transpose, randomOrthogonal, matmul, nf, sci, type Mat } from './lib';

/*
  Dígitos que se pierden.
  Pregunta: ¿cuántas cifras correctas tiene la solución calculada de A x = b, y qué tiene que ver con κ(A)?
  Se resuelven sistemas con solución exacta (1, ..., 1) por eliminación gaussiana con pivoteo parcial, en float64 (doble,
  nativa de JavaScript) y en float32 (simple, emulada redondeando cada operación con Math.fround). Familias: matrices de
  Hilbert H_n y matrices aleatorias de tamaño 8 con κ prescrito. La recta es una referencia aproximada,
  no una cota garantizada para cada resultado. Para A invertible, κ₂(AᵀA) = κ₂(A)²; con ecuaciones normales
  la referencia usa pendiente doble, pero el error también depende del cálculo y del redondeo.
*/

const C64 = 'var(--viz-1)';
const C32 = 'var(--viz-2)';
const D64 = -Math.log10(2 ** -53); // 15.95
const D32 = -Math.log10(2 ** -24); // 7.22
const DMAX = 16.5;
const N_RAND = 8;

type Family = 'hilbert' | 'random';
type Method = 'lu' | 'normal';

interface Run {
  key: number; // n (Hilbert) o exponente k (aleatoria)
  logk: number;
  kappa: number;
  x64: number[];
  x32: number[];
  d64: number;
  d32: number;
}

const ident = (x: number) => x;

function digits(x: number[]) {
  // x exacto = (1, ..., 1): error relativo en norma infinito
  let e = 0;
  for (const v of x) e = Math.max(e, Number.isFinite(v) ? Math.abs(v - 1) : Infinity);
  if (e === 0) return DMAX;
  return Math.max(0, Math.min(DMAX, -Math.log10(e)));
}

function solveWith(A: Mat, method: Method, r: (x: number) => number): number[] {
  // b = A·1 en doble precisión (el dato que se entrega al algoritmo)
  const b = A.map((row) => row.reduce((s, a) => s + a, 0));
  if (method === 'lu') return solveGauss(A, b, r);
  const Ar = A.map((row) => row.map(r));
  const At = transpose(Ar);
  const AtA = matmulR(At, Ar, r);
  const Atb = matmulR(At, b.map((v) => [r(v)]), r).map((row) => row[0]);
  return solveGauss(AtA, Atb, r);
}

function computeRuns(family: Family, method: Method): Run[] {
  const runs: Run[] = [];
  if (family === 'hilbert') {
    for (let n = 2; n <= 14; n++) {
      const H = hilbert(n);
      const x64 = solveWith(H, method, ident);
      const x32 = solveWith(H, method, Math.fround);
      const kappa = HILBERT_KAPPA[n - 1];
      runs.push({ key: n, logk: Math.log10(kappa), kappa, x64, x32, d64: digits(x64), d32: digits(x32) });
    }
  } else {
    const g = rng(7);
    const U = randomOrthogonal(N_RAND, g.normal);
    const V = randomOrthogonal(N_RAND, g.normal);
    for (let k2 = 0; k2 <= 34; k2++) {
      const k = k2 / 2;
      const sig = Array.from({ length: N_RAND }, (_, i) => 10 ** ((-k * i) / (N_RAND - 1)));
      const US = U.map((row) => row.map((u, j) => u * sig[j]));
      const A = matmul(US, transpose(V));
      const x64 = solveWith(A, method, ident);
      const x32 = solveWith(A, method, Math.fround);
      runs.push({ key: k, logk: k, kappa: 10 ** k, x64, x32, d64: digits(x64), d32: digits(x32) });
    }
  }
  return runs;
}

/** Interactivo de m02-l16: dígitos correctos frente a log₁₀ κ en float64 y float32, con LU o ecuaciones normales. */
export default function DigitosPerdidos({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [family, setFamily] = useState<Family>('hilbert');
  const [method, setMethod] = useState<Method>('lu');
  const [sel, setSel] = useState(8);
  const [show64, setShow64] = useState(true);
  const [show32, setShow32] = useState(true);

  const runs = useMemo(() => computeRuns(family, method), [family, method]);
  const isH = family === 'hilbert';
  const selRun = runs.find((r) => Math.abs(r.key - sel) < 1e-9) ?? runs[0];
  const slope = method === 'normal' ? 2 : 1;
  const pred64 = Math.max(0, D64 - slope * selRun.logk);
  const pred32 = Math.max(0, D32 - slope * selRun.logk);
  const xMax = isH ? 21 : 17.5;

  const legend: LegendItem[] = [
    { label: (en ? 'float64 (double)' : 'float64 (doble)'), color: C64, kind: 'dot' },
    { label: (en ? 'float32 (single)' : 'float32 (simple)'), color: C32, kind: 'dot' },
    { label: (en ? `reference $-\\log_{10} u - ${slope === 2 ? '2' : ''}\\log_{10}\\kappa$` : `referencia $-\\log_{10} u - ${slope === 2 ? '2' : ''}\\log_{10}\\kappa$`), color: 'var(--ink-3)', kind: 'dash' },
  ];

  const changeFamily = (f: Family) => {
    setFamily(f);
    setSel(f === 'hilbert' ? 8 : 6);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Choose the matrix family and method, then move the slider to see the computed solution with correct digits highlighted." : "Elige la familia de matrices y el método, y mueve el deslizador para ver la solución calculada con sus cifras correctas resaltadas."}
      onReset={() => {
        setFamily('hilbert');
        setMethod('lu');
        setSel(8);
        setShow64(true);
        setShow32(true);
      }}
      controls={
        <>
          <Segmented label="Matrices" value={family} onChange={changeFamily} options={[{ value: 'hilbert', label: 'Hilbert $\\mat{H}_n$' }, { value: 'random', label: (en ? 'Random with fixed $\\kappa$' : 'Aleatorias con $\\kappa$ fijado') }]} />
          <Segmented label={en ? "Method" : "Método"} value={method} onChange={setMethod} options={[{ value: 'lu', label: (en ? 'LU with pivoting' : 'LU con pivoteo') }, { value: 'normal', label: (en ? 'Normal equations' : 'Ecuaciones normales') }]} />
          {isH ? (
            <Slider label={en ? "Size $n$" : "Tamaño $n$"} value={sel} min={2} max={14} step={1} onChange={setSel} format={(v) => String(v)} />
          ) : (
            <Slider label="$\log_{10}\kappa(\mat{A})$" value={sel} min={0} max={17} step={0.5} onChange={setSel} format={(v) => v.toFixed(1)} />
          )}
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            <Toggle label="float64" checked={show64} onChange={setShow64} color={C64} />
            <Toggle label="float32" checked={show32} onChange={setShow32} color={C32} />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={isH ? `$\\kappa_2(\\mat{H}_{${selRun.key}})$` : '$\\kappa_2(\\mat{A})$'} value={sci(selRun.kappa, 2)} emphasis />
          <Readout label={en ? "float64: reference / obtained" : "float64: referencia / obtenidos"} value={`${nf(pred64, 1)} / ${selRun.d64 >= DMAX ? '≥ 16' : nf(selRun.d64, 1)}`} color={C64} />
          <Readout label={en ? "float32: reference / obtained" : "float32: referencia / obtenidos"} value={`${nf(pred32, 1)} / ${selRun.d32 >= DMAX ? '≥ 16' : nf(selRun.d32, 1)}`} color={C32} />
          <Callout tone={selRun.d64 < 1 ? 'warn' : 'info'}>
            <RichText
              text={
                selRun.d64 < 1
                  ? (en ? 'This computed double-precision result has fewer than one correct digit by the displayed measure. Conditioning and rounding can amplify error; this result alone does not determine the accuracy of every method.' : 'Este resultado calculado en doble precisión tiene menos de una cifra correcta según la medida mostrada. El condicionamiento y el redondeo pueden amplificar el error; este resultado por sí solo no determina la precisión de todos los métodos.')
                  : method === 'normal'
                    ? (en ? 'For nonsingular $\\mat{A}$, $\\kappa_2(\\mat{A}\\T\\mat{A})=\\kappa_2(\\mat{A})^2$. The line uses a rough loss of $2\\log_{10}\\kappa$ digits as a reference; rounding and constants affect the observed error.' : 'Para $\\mat{A}$ invertible, $\\kappa_2(\\mat{A}\\T\\mat{A})=\\kappa_2(\\mat{A})^2$. La recta usa como referencia una pérdida aproximada de $2\\log_{10}\\kappa$ cifras; el redondeo y las constantes afectan al error observado.')
                    : (en ? 'A rough reference is a loss of $\\log_{10}\\kappa$ digits from the $\\approx 16$ of float64 or $\\approx 7$ of float32. The line is not a guaranteed bound on each result: stability, constants and rounding matter.' : 'Una referencia aproximada es perder $\\log_{10}\\kappa$ cifras de las $\\approx 16$ de float64 o de las $\\approx 7$ de float32. La recta no garantiza una cota para cada resultado: importan la estabilidad, las constantes y el redondeo.')
              }
            />
          </Callout>
        </>
      }
    >
      <div>
        <div style={{ padding: '0 2px 6px' }}>
          <Legend items={legend} />
        </div>
        <Plot x={[-0.4, xMax]} y={[0, 17]} equal={false} height={300} grid="major" xStep={2} yStep={2} xLabel="log₁₀ κ(A)" yLabel={en ? "correct digits" : "dígitos correctos"} margin={{ left: 40, bottom: 36, top: 8, right: 10 }} ariaLabel={en ? "Correct digits versus log condition number" : "Dígitos correctos frente al logaritmo del número de condición"}>
          {show64 && <Segment from={[0, D64]} to={[D64 / slope, 0]} color={C64} width={1.3} dashed opacity={0.8} />}
          {show32 && <Segment from={[0, D32]} to={[D32 / slope, 0]} color={C32} width={1.3} dashed opacity={0.8} />}
          {runs.map((r) => (
            <g key={`p${r.key}`}>
              {show64 && <PointMark at={[r.logk, Math.min(r.d64, 16)]} r={r === selRun ? 6.5 : 4.5} color={C64} />}
              {show32 && <PointMark at={[r.logk, Math.min(r.d32, 16)]} r={r === selRun ? 6.5 : 4.5} color={C32} />}
            </g>
          ))}
          <Segment from={[selRun.logk, 0]} to={[selRun.logk, 17]} color="var(--ink-3)" width={1} dashed />
          {isH && <Label at={[selRun.logk, 17]} tex={`n = ${selRun.key}`} offset={[26, 4]} size={12} />}
        </Plot>
        <div style={{ marginTop: 10, display: 'grid', gap: 6 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)' }}>
            <RichText text={(en ? `Computed solution (exact is $(1, 1, \\dots, 1)$; correct digits are bold)${selRun.x64.length > 6 ? '. First 6 components' : ''}:` : `Solución calculada (la exacta es $(1, 1, \\dots, 1)$; en negrita, las cifras correctas)${selRun.x64.length > 6 ? '. Primeras 6 componentes' : ''}:`)} />
          </div>
          {show64 && <DigitRow label="float64" color={C64} x={selRun.x64} sig={16} />}
          {show32 && <DigitRow label="float32" color={C32} x={selRun.x32} sig={8} />}
        </div>
      </div>
    </Widget>
  );
}

function DigitRow({ label, color, x, sig }: { label: string; color: string; x: number[]; sig: number }) {
  const shown = x.slice(0, 6);
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0 }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: 'var(--ink-2)', minWidth: '4.6rem' }}>
        <span style={{ width: 9, height: 9, borderRadius: 9, background: color, display: 'inline-block' }} aria-hidden="true" />
        {label}
      </span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 12px', fontFamily: 'var(--font-mono)', fontSize: '0.76rem', minWidth: 0 }}>
        {shown.map((v, i) => (
          <span key={i}>{highlight(v, sig)}</span>
        ))}
        {x.length > 6 && <span style={{ color: 'var(--ink-3)' }}>…</span>}
      </div>
    </div>
  );
}

/** Escribe v con `sig` cifras significativas y resalta las que coinciden con 1 (según el error relativo). */
function highlight(v: number, sig: number): ReactNode {
  if (!Number.isFinite(v)) return <span style={{ color: 'var(--danger-ink)' }}>{String(v)}</span>;
  const err = Math.abs(v - 1);
  const good = err === 0 ? sig : Math.max(0, Math.min(sig, Math.floor(-Math.log10(err))));
  let s = v.toPrecision(sig);
  if (s.includes('e')) s = v.toExponential(3);
  s = s.replace('-', '−');
  // contar cifras significativas desde la primera no nula
  let count = 0;
  let cut = 0;
  let started = false;
  for (let i = 0; i < s.length && count < good; i++) {
    const ch = s[i];
    if (ch >= '0' && ch <= '9') {
      if (ch !== '0') started = true;
      if (started) count++;
    }
    cut = i + 1;
  }
  if (good === 0) cut = 0;
  return (
    <>
      <span style={{ fontWeight: 700, color: 'var(--ink)' }}>{s.slice(0, cut)}</span>
      <span style={{ color: 'var(--ink-3)' }}>{s.slice(cut)}</span>
    </>
  );
}
