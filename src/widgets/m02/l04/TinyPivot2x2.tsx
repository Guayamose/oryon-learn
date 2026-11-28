import { useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Widget, Plot, InfiniteLine, PointMark, Segmented, Slider, Readout, Legend, LineChart, RichText, Tex, svd2, type Vec2 } from '@/widgets/kit';
import { twoProd, twoSum, sci, sciTex, sciParts, fmtSig, pow10Label, useElementWidth, type Strategy } from './lib';

/*
  El pivote diminuto, operación a operación.
  Pregunta: ¿por qué hace falta pivotar si la matriz está bien condicionada?
  Sistema [[ε, 1], [1, 1]] x = (1, 2), resuelto en doble precisión real (la de JavaScript). Se muestra cada operación
  de la eliminación con su error, la geometría (dos rectas que se cortan con un ángulo sano) y la curva del error
  frente a ε con y sin pivoteo, junto a la referencia u/ε.
*/

const U_ROUND = 2 ** -53;
const B: Vec2 = [1, 2];

interface Step {
  tex: string;
  value: number;
  err: number;
}

interface Run {
  eps: number;
  steps: Step[];
  xh: Vec2;
  xt: Vec2;
  err: number;
  eta: number;
  growth: number;
  /** fila 2 de la matriz perturbada que x̂ resuelve exactamente (perturbación mínima de Rigal y Gaches) */
  row2: Vec2;
  dA: number;
}

/** Eliminación 2×2 en doble precisión con el error de cada operación medido con transformaciones sin error. */
function run(p: number, strategy: Strategy): Run {
  const eps = 10 ** -p;
  const xt: Vec2 = [1 + eps / (1 - eps), 1 - eps / (1 - eps)];
  const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
  let steps: Step[];
  let x1: number;
  let x2: number;
  let growth: number;
  if (strategy === 'none') {
    const l = 1 / eps;
    const [pp, pe] = twoProd(eps, l);
    const u22 = 1 - l;
    const [, e2] = twoSum(1, -l);
    const y2 = 2 - l;
    const [, e3] = twoSum(2, -l);
    x2 = y2 / u22;
    x1 = (1 - x2) / eps;
    growth = Math.max(1, Math.abs(u22));
    steps = [
      { tex: '\\ell_{21} = 1/\\eps', value: l, err: Math.abs(pp - 1 + pe) },
      { tex: 'u_{22} = 1 - \\ell_{21}', value: u22, err: Math.abs(e2 / u22) },
      { tex: 'y_2 = 2 - \\ell_{21}', value: y2, err: Math.abs(e3 / y2) },
      { tex: 'x_2 = y_2 / u_{22}', value: x2, err: rel(x2, xt[1]) },
      { tex: 'x_1 = (1 - x_2)/\\eps', value: x1, err: rel(x1, xt[0]) },
    ];
  } else {
    const l = eps;
    const u22 = 1 - l;
    const [, e2] = twoSum(1, -l);
    const y2 = 1 - 2 * l;
    const [, e3] = twoSum(1, -2 * l);
    x2 = y2 / u22;
    x1 = 2 - x2;
    growth = 1;
    steps = [
      { tex: '\\ell_{21} = \\eps / 1', value: l, err: 0 },
      { tex: 'u_{22} = 1 - \\ell_{21}', value: u22, err: Math.abs(e2 / u22) },
      { tex: 'y_2 = 1 - 2\\ell_{21}', value: y2, err: Math.abs(e3 / y2) },
      { tex: 'x_2 = y_2 / u_{22}', value: x2, err: rel(x2, xt[1]) },
      { tex: 'x_1 = (2 - x_2)/1', value: x1, err: rel(x1, xt[0]) },
    ];
  }
  const xh: Vec2 = [x1, x2];
  const err = Math.hypot(x1 - xt[0], x2 - xt[1]) / Math.hypot(xt[0], xt[1]);
  const r: Vec2 = [1 - (eps * x1 + x2), 2 - (x1 + x2)];
  const nx2 = x1 * x1 + x2 * x2;
  const normA = svd2([
    [eps, 1],
    [1, 1],
  ]).s[0];
  const eta = Math.hypot(r[0], r[1]) / (normA * Math.sqrt(nx2));
  // ΔA = r x̂ᵀ / ‖x̂‖²: la perturbación más pequeña (en norma 2) con (A + ΔA) x̂ = b
  const row2: Vec2 = [1 + (r[1] * x1) / nx2, 1 + (r[1] * x2) / nx2];
  return { eps, steps, xh, xt, err, eta, growth, row2, dA: (Math.hypot(r[0], r[1]) / Math.sqrt(nx2)) / normA };
}

const COL = { eq1: 'var(--viz-1)', eq2: 'var(--viz-7)', comp: 'var(--viz-5)', truth: 'var(--ink-2)' };
const FLOOR = 1e-17;

/** Número en texto con el exponente de 10 como superíndice tipográfico. */
function Num({ s }: { s: string }) {
  const p = sciParts(s);
  if (!p) return <>{s}</>;
  return (
    <>
      {p.mant}×10<sup style={{ fontSize: '0.72em', lineHeight: 0, verticalAlign: '0.5em', marginLeft: 1 }}>{p.exp}</sup>
    </>
  );
}

/** Barra logarítmica del error relativo entre 10⁻¹⁷ y 1. */
function ErrBar({ err, locale }: { err: number; locale: 'es' | 'en' }) {
  const frac = err <= FLOOR ? 0 : Math.min(1, (Math.log10(err) + 17) / 17);
  const bad = err > 1e-8;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end', width: '100%' }}>
      <span style={{ position: 'relative', width: 64, height: 6, borderRadius: 3, background: 'var(--viz-grid)', flex: 'none' }} aria-hidden="true">
        <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${frac * 100}%`, borderRadius: 3, background: bad ? 'var(--status-critical)' : 'var(--seq-400)', transition: 'width var(--dur-3) var(--ease-out)' }} />
      </span>
      <span style={{ minWidth: '6.2ch', textAlign: 'right', color: bad ? 'var(--danger-ink)' : 'var(--ink-2)', fontWeight: bad ? 650 : 400 }}><Num s={err === 0 ? '0' : sci(err, 1)} /></span>
      {bad ? <AlertTriangle size={13} color="var(--status-critical)" aria-label={locale === "en" ? "large error" : "error grande"} /> : <span style={{ width: 13 }} />}
    </span>
  );
}

/**
 * El sistema [[ε, 1], [1, 1]] x = (1, 2) resuelto con y sin pivoteo en doble precisión: cada operación con su error,
 * las dos rectas y la solución calculada, y el error frente a ε.
 */
export default function TinyPivot2x2({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p, setP] = useState(16);
  const [strategy, setStrategy] = useState<Strategy>('none');
  const [ref, width] = useElementWidth<HTMLDivElement>(700);
  const wide = width >= 620;

  const R = useMemo(() => run(p, strategy), [p, strategy]);
  const kappa = useMemo(() => {
    const s = svd2([
      [R.eps, 1],
      [1, 1],
    ]).s;
    return s[0] / s[1];
  }, [R.eps]);
  const curves = useMemo(() => {
    const ps: number[] = [];
    for (let q = 1; q <= 20.0001; q += 0.25) ps.push(q);
    const c = (st: Strategy) => ps.map((q) => [q, Math.max(FLOOR, run(q, st).err)] as [number, number]);
    return {
      none: c('none'),
      partial: c('partial'),
      ref: ps.filter((q) => U_ROUND * 10 ** q <= 1).map((q) => [q, U_ROUND * 10 ** q] as [number, number]),
    };
  }, []);

  const showPerturbed = R.dA > 2e-3;
  const lineFromRow = (a: Vec2, rhs: number) => {
    const nn = a[0] * a[0] + a[1] * a[1];
    return { point: [(a[0] * rhs) / nn, (a[1] * rhs) / nn] as Vec2, direction: [-a[1], a[0]] as Vec2 };
  };
  const l1 = lineFromRow([R.eps, 1], B[0]);
  const l2 = lineFromRow([1, 1], B[1]);
  const l2p = lineFromRow(R.row2, B[1]);
  const xhVisible = Number.isFinite(R.xh[0]) && Number.isFinite(R.xh[1]);

  const plot = (
    <div style={{ flex: wide ? '0 0 40%' : '1 1 auto', minWidth: 0 }}>
      <Plot x={[-0.7, 3.1]} y={[-0.5, 2.3]} ariaLabel={en ? "The two equations as lines and the computed solution" : "Las dos ecuaciones como rectas y la solución calculada"}>
        <InfiniteLine point={l1.point} direction={l1.direction} color={COL.eq1} width={2} />
        <InfiniteLine point={l2.point} direction={l2.direction} color={COL.eq2} width={2} />
        {showPerturbed && <InfiniteLine point={l2p.point} direction={l2p.direction} color={COL.eq2} width={1.6} dashed />}
        <PointMark at={R.xt} r={6} color={COL.truth} hollow />
        {xhVisible && <PointMark at={R.xh} r={4.5} color={COL.comp} label="\hat{\vb{x}}" labelOffset={[8, -14]} />}
      </Plot>
      <div style={{ marginTop: 6 }}>
        <Legend
          items={[
            { label: '$\\eps x_1 + x_2 = 1$', color: COL.eq1, kind: 'line' },
            { label: '$x_1 + x_2 = 2$', color: COL.eq2, kind: 'line' },
            ...(showPerturbed ? [{ label: (en ? 'equation 2 actually solved' : 'ecuación 2 que se ha resuelto'), color: COL.eq2, kind: 'dash' as const }] : []),
            { label: (en ? 'exact $\\vb{x}$' : '$\\vb{x}$ exacta'), color: COL.truth, kind: 'dot' },
            { label: (en ? 'computed $\\hat{\\vb{x}}$' : '$\\hat{\\vb{x}}$ calculada'), color: COL.comp, kind: 'dot' },
          ]}
        />
      </div>
    </div>
  );

  const cancel = strategy === 'none' && R.steps[4].err > 1e-8;
  const table = (
    <div style={{ flex: '1 1 0', minWidth: 0 }}>
      <div style={{ display: 'grid', gridTemplateColumns: wide ? 'auto minmax(0, 1fr) auto' : 'minmax(0, 1fr) auto', columnGap: 12, rowGap: 2, alignItems: 'center', fontSize: 'var(--text-sm)' }}>
        <span style={{ fontSize: 11, color: 'var(--ink-3)' }}>{en ? 'operation' : 'operación'}</span>
        {wide && <span style={{ fontSize: 11, color: 'var(--ink-3)', textAlign: 'right' }}>{en ? 'in double precision' : 'en doble precisión'}</span>}
        <span style={{ fontSize: 11, color: 'var(--ink-3)', textAlign: 'right' }}>{en ? 'relative error' : 'error relativo'}</span>
        {R.steps.map((st, i) => {
          const bad = st.err > 1e-8;
          const bg = bad ? 'color-mix(in srgb, var(--status-critical) 9%, transparent)' : undefined;
          const cell = { background: bg, padding: '5px 6px', borderRadius: 4 };
          return [
            <span key={`o${i}`} style={{ ...cell, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ display: 'flex', gap: 6, alignItems: 'baseline', whiteSpace: 'nowrap' }}>
                <span style={{ color: 'var(--ink-3)', fontSize: 11, fontFamily: 'var(--font-mono)' }}>{i + 1}</span>
                <Tex>{st.tex}</Tex>
              </span>
              {!wide && <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-2)', paddingLeft: '1.6ch' }}>= <Num s={fmtSig(st.value, 6)} /></span>}
            </span>,
            wide ? (
              <span key={`v${i}`} style={{ ...cell, fontFamily: 'var(--font-mono)', fontSize: 12.5, textAlign: 'right', whiteSpace: 'nowrap' }}>
                <Num s={fmtSig(st.value, 6)} />
              </span>
            ) : null,
            <span key={`e${i}`} style={{ ...cell, fontFamily: 'var(--font-mono)', fontSize: 12 }}>
              <ErrBar err={st.err} locale={locale} />
            </span>,
          ];
        })}
      </div>
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginTop: 8, lineHeight: 1.5 }}>
        <RichText
          text={
            cancel
              ? (en ? 'Operations 1 through 4 are accurate up to roundoff. Trouble arrives at step 5: $1 - x_2$ subtracts nearly equal numbers, leaving the error in $x_2$, amplified by $1/\\eps$ when divided by $\\eps$.' : 'Las operaciones 1 a 4 son exactas hasta el redondeo. El desastre llega en la 5: $1 - x_2$ resta dos números casi iguales, lo que queda es el error de $x_2$, y al dividir por $\\eps$ se amplifica por $1/\\eps$.')
              : strategy === 'none'
                ? (en ? 'Rows 1 to 3: roundoff of that operation. Rows 4 and 5: error relative to the exact solution. Lower $\\eps$ and see when row 5 spikes.' : 'Filas 1 a 3: redondeo de esa operación. Filas 4 y 5: error respecto a la solución exacta. Baja $\\eps$ y mira cuándo se dispara la fila 5.')
                : (en ? 'With rows swapped, the multiplier is $\\eps$ and $x_1 = 2 - x_2$ does not divide by a small number: all operations retain accuracy.' : 'Con las filas intercambiadas, el multiplicador es $\\eps$ y $x_1 = 2 - x_2$ no divide por nada pequeño: todas las operaciones conservan la precisión.')
          }
        />
      </div>
    </div>
  );

  return (
    <Widget
      locale={locale}
      hint={en ? "Move $p$ (the pivot is $\\eps = 10^{-p}$) and change strategy." : "Mueve $p$ (el pivote es $\\eps = 10^{-p}$) y cambia de estrategia."}
      onReset={() => {
        setP(16);
        setStrategy('none');
      }}
      controls={
        <>
          <Segmented
            label={en ? "Strategy" : "Estrategia"}
            value={strategy}
            onChange={setStrategy}
            options={[
              { value: 'none', label: (en ? 'Without pivoting' : 'Sin pivoteo') },
              { value: 'partial', label: (en ? 'With pivoting' : 'Con pivoteo') },
            ]}
          />
          <Slider label={en ? "Pivot $\\eps = 10^{-p}$" : "Pivote $\\eps = 10^{-p}$"} value={p} min={1} max={20} step={0.5} onChange={setP} format={(v) => `p = ${v}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\kappa_2(\\mat{A})$ (condition number)" : "$\\kappa_2(\\mat{A})$ (condición)"} value={fmtSig(kappa, 3)} />
          <Readout label={en ? "Growth $\\rho$" : "Crecimiento $\\rho$"} tex value={R.growth >= 1e4 ? sciTex(R.growth, 2) : String(Number(R.growth.toPrecision(3)))} />
          <Readout label="$\hat{\vb{x}}$" value={`(${fmtSig(R.xh[0], 5)}, ${fmtSig(R.xh[1], 5)})`} />
          <Readout label={en ? "Backward error $\\eta$" : "Error hacia atrás $\\eta$"} tex value={R.eta === 0 ? '0' : sciTex(R.eta, 1)} />
          <Readout label={en ? "Relative error of $\\hat{\\vb{x}}$" : "Error relativo de $\\hat{\\vb{x}}$"} tex value={R.err === 0 ? '0' : sciTex(R.err, 1)} emphasis />
        </>
      }
    >
      <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', flexDirection: wide ? 'row' : 'column', gap: wide ? 18 : 12, alignItems: wide ? 'flex-start' : 'stretch' }}>
          {plot}
          {table}
        </div>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginBottom: 4 }}>
            <RichText text={en ? "Relative error of $\\hat{\\vb{x}}$ against $p$ (zero errors plotted at $10^{-17}$)" : "Error relativo de $\\hat{\\vb{x}}$ frente a $p$ (los errores nulos se dibujan en $10^{-17}$)"} />
          </div>
          <LineChart
            height={wide ? 200 : 190}
            marker={p}
            endDots={false}
            series={[
              { name: (en ? 'with pivoting' : 'con pivoteo'), points: curves.partial, color: 'var(--viz-1)' },
              { name: (en ? 'without pivoting' : 'sin pivoteo'), points: curves.none, color: 'var(--viz-2)' },
              { name: (en ? 'reference u/ε' : 'referencia u/ε'), points: curves.ref, color: 'var(--ink-3)', dashed: true },
            ]}
            x={{ label: (en ? 'p  (pivot ε = 10⁻ᵖ)' : 'p  (pivote ε = 10⁻ᵖ)'), domain: [1, 20], format: (v) => String(v) }}
            y={{ log: true, domain: [1e-17, 10], label: (en ? 'relative error' : 'error relativo'), ticks: 4, format: pow10Label }}
          />
        </div>
      </div>
    </Widget>
  );
}
