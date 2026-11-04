import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Segmented, Slider, Button, Toggle, Readout, Callout, RichText, Legend, usePlot } from '@/widgets/kit';
import { num, pct, rng, r2, fx, momentsOf, emMissing, ellipse, rhoOf, type Gauss2 } from './lib';

/*
  Interactivo 4 de m12-l09: EM con datos faltantes.
  Modelo explícito: n = 300 pares de una normal bivariante con μ = (0, 0), varianzas 1 y correlación ρ = 0.7 (rng(seed) del kit).
  Falta x₂ con probabilidad p_i: MCAR p_i = p; MAR p_i = σ(a + 2.5 x₁); MNAR p_i = σ(a + 2.5 x₂), con a ajustado para que la media de p_i sea p.
  Se comparan los casos completos, la imputación por la media y EM (lib.ts) con los momentos de la muestra completa.
*/

type Mech = 'mcar' | 'mar' | 'mnar';
const N = 300;
const RHO = 0.7;
const SLOPE = 2.5;
const TRUTH: Gauss2 = { m1: 0, m2: 0, s11: 1, s12: RHO, s22: 1 };
const DOM: [number, number] = [-3.6, 3.6];

const sig = (u: number) => 1 / (1 + Math.exp(-u));

function sample(seed: number) {
  const r = rng(seed);
  const x1: number[] = [];
  const x2: number[] = [];
  const u: number[] = [];
  for (let i = 0; i < N; i++) {
    const a = r.normal();
    const b = r.normal();
    x1.push(a);
    x2.push(RHO * a + Math.sqrt(1 - RHO * RHO) * b);
  }
  for (let i = 0; i < N; i++) u.push(r.uniform());
  return { x1, x2, u };
}

function missing(x1: number[], x2: number[], u: number[], mech: Mech, p: number): boolean[] {
  if (mech === 'mcar') return u.map((v) => v < p);
  const z = mech === 'mar' ? x1 : x2;
  // a tal que la media de σ(a + 2.5 z_i) sea p (la media es creciente en a)
  let lo = -30;
  let hi = 30;
  for (let k = 0; k < 60; k++) {
    const a = (lo + hi) / 2;
    const m = z.reduce((s, v) => s + sig(a + SLOPE * v), 0) / z.length;
    if (m < p) lo = a;
    else hi = a;
  }
  const a = (lo + hi) / 2;
  return z.map((v, i) => u[i] < sig(a + SLOPE * v));
}

function Dots({ x1, x2, miss, showHidden }: { x1: number[]; x2: number[]; miss: boolean[]; showHidden: boolean }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {x1.map((a, i) =>
        miss[i] ? (
          showHidden ? <circle key={i} cx={r2(sx(a))} cy={r2(sy(x2[i]))} r={2.6} fill="none" stroke="var(--ink-3)" strokeWidth={1} /> : null
        ) : (
          <circle key={i} cx={r2(sx(a))} cy={r2(sy(x2[i]))} r={2.6} fill="var(--viz-1)" opacity={0.55} />
        ),
      )}
      {x1.map((a, i) => (miss[i] ? <line key={`r${i}`} x1={r2(sx(a))} x2={r2(sx(a))} y1={r2(sy(DOM[0]))} y2={r2(sy(DOM[0]) - 7)} stroke="var(--viz-5)" strokeWidth={1} opacity={0.7} /> : null))}
    </g>
  );
}

const cell = { fontVariantNumeric: 'tabular-nums' as const, textAlign: 'right' as const, padding: '0.12rem 0.3rem' };

export default function MissingDataEM() {
  const [mech, setMech] = useState<Mech>('mar');
  const [p, setP] = useState(0.4);
  const [seed, setSeed] = useState(7);
  const [showHidden, setShowHidden] = useState(true);

  const S = useMemo(() => sample(seed), [seed]);
  const miss = useMemo(() => missing(S.x1, S.x2, S.u, mech, p), [S, mech, p]);
  const est = useMemo(() => {
    const full = momentsOf(S.x1, S.x2);
    const idx = S.x1.map((_, i) => i).filter((i) => !miss[i]);
    const cc = momentsOf(idx.map((i) => S.x1[i]), idx.map((i) => S.x2[i]));
    const meanImp = momentsOf(S.x1, S.x2.map((v, i) => (miss[i] ? cc.m2 : v)));
    const em = emMissing(S.x1, S.x2, miss);
    return { full, cc, meanImp, em: em.g, it: em.it, frac: 1 - idx.length / N };
  }, [S, miss]);

  const rows: { name: string; g: Gauss2; color: string }[] = [
    { name: 'Muestra completa', g: est.full, color: 'var(--ink-2)' },
    { name: 'Casos completos', g: est.cc, color: 'var(--viz-2)' },
    { name: 'Imputar la media', g: est.meanImp, color: 'var(--viz-7)' },
    { name: 'EM', g: est.em, color: 'var(--viz-1)' },
  ];
  const errEm = Math.abs(est.em.m2 - est.full.m2);
  const errCc = Math.abs(est.cc.m2 - est.full.m2);

  const msg =
    mech === 'mcar'
      ? 'MCAR: los casos completos son una submuestra al azar. Casos completos y EM aciertan en media; EM usa además la información de $x_1$ de las filas incompletas.'
      : mech === 'mar'
        ? `MAR: falta $x_2$ sobre todo cuando $x_1$ es grande. Los casos completos subestiman $\\mu_2$ (error ${num(errCc, 3)}); EM la recupera (error ${num(errEm, 3)}) porque modela $x_2 \\mid x_1$ con las filas completas.`
        : `MNAR: falta $x_2$ sobre todo cuando $x_2$ es grande, y $x_1$ no lo explica todo. EM reduce el sesgo de $\\mu_2$ (${num(errCc, 3)} a ${num(errEm, 3)}) pero no lo elimina: ningún método que ignore el mecanismo puede.`;

  return (
    <Widget
      onReset={() => {
        setMech('mar');
        setP(0.4);
        setSeed(7);
        setShowHidden(true);
      }}
      hint="Cambia el mecanismo y la proporción. Los círculos huecos son los valores de x₂ que el análisis no ve; las marcas inferiores, el x₁ de esas filas."
      controls={
        <>
          <Segmented
            label="Mecanismo de pérdida de $x_2$"
            value={mech}
            onChange={setMech}
            options={[
              { value: 'mcar', label: 'MCAR' },
              { value: 'mar', label: 'MAR' },
              { value: 'mnar', label: 'MNAR' },
            ]}
          />
          <Slider label="Proporción de $x_2$ faltante" value={p} min={0.1} max={0.7} step={0.01} onChange={setP} format={(v) => pct(v, 0)} />
          <Toggle label="Mostrar los valores ocultos" checked={showHidden} onChange={setShowHidden} />
          <Button onClick={() => setSeed(seed + 1)}>Otra muestra</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Filas con $x_2$ faltante" value={`${Math.round(est.frac * N)} de ${N} (${pct(est.frac, 0)})`} />
          <Readout label="Iteraciones de EM" value={String(est.it)} />
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.25fr) repeat(3, minmax(0, 0.8fr))', fontSize: '0.78rem', fontFamily: 'var(--font-sans)', margin: '0.3rem 0', minWidth: 0 }}>
            <span />
            <span style={cell}>
              <RichText text="$\hat\mu_2$" />
            </span>
            <span style={cell}>
              <RichText text="$\hat\sigma_2^2$" />
            </span>
            <span style={cell}>
              <RichText text="$\hat\rho$" />
            </span>
            {rows.map((r) => (
              <div key={r.name} style={{ display: 'contents' }}>
                <span style={{ color: r.color, fontWeight: 600, padding: '0.12rem 0', minWidth: 0 }}>{r.name}</span>
                <span style={cell}>{fx(r.g.m2, 2)}</span>
                <span style={cell}>{num(r.g.s22, 2)}</span>
                <span style={cell}>{num(rhoOf(r.g), 2)}</span>
              </div>
            ))}
          </div>
          <Callout tone={mech === 'mnar' ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ maxWidth: 460, margin: '0 auto' }}>
      <Plot x={DOM} y={DOM} equal height={460} margin={{ left: 30, bottom: 28, top: 6, right: 6 }} xLabel="x₁" yLabel="x₂" ariaLabel="Datos bivariantes con x2 faltante y elipses de las estimaciones">
        <Dots x1={S.x1} x2={S.x2} miss={miss} showHidden={showHidden} />
        <Curve points={ellipse(TRUTH)} color="var(--ink-3)" width={1.2} dashed />
        <Curve points={ellipse(est.full)} color="var(--ink-2)" width={1.6} />
        <Curve points={ellipse(est.cc)} color="var(--viz-2)" width={2} />
        <Curve points={ellipse(est.meanImp)} color="var(--viz-7)" width={1.6} dashed />
        <Curve points={ellipse(est.em)} color="var(--viz-1)" width={2.4} />
        <PointMark at={[est.cc.m1, est.cc.m2]} color="var(--viz-2)" r={4.5} />
        <PointMark at={[est.em.m1, est.em.m2]} color="var(--viz-1)" r={4.5} />
      </Plot>
      </div>
      <Legend
        items={[
          { label: 'filas completas', color: 'var(--viz-1)', kind: 'dot' },
          { label: '$x_1$ de las filas incompletas', color: 'var(--viz-5)' },
          { label: 'elipse $2\\sigma$: muestra completa', color: 'var(--ink-2)' },
          { label: 'casos completos', color: 'var(--viz-2)' },
          { label: 'imputar la media', color: 'var(--viz-7)', kind: 'dash' },
          { label: 'EM', color: 'var(--viz-1)' },
          { label: 'modelo real', color: 'var(--ink-3)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
