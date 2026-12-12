import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  Parametric,
  InfiniteLine,
  Segment,
  Slider,
  Readout,
  LiveTex,
  Legend,
  Callout,
  RichText,
  LineChart,
  Player,
  useStepper,
  usePlot,
  ROLE,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { mv, unit, num, tn, px, useNarrow } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 4 de m02-l10: aplicar A una y otra vez.
  Pregunta: ¿por qué Aᵏx acaba apuntando siempre en la misma dirección y de qué depende lo rápido que lo hace?
  A tiene autovectores fijos v₁, v₂ (no ortogonales) con λ₁ = 1 y λ₂ = r. Se itera xₖ₊₁ = Axₖ / ‖Axₖ‖ desde un x₀
  arrastrable; los iterados recorren el círculo unidad hacia la recta de v₁. Debajo, el seno del ángulo entre xₖ y
  v₁ en escala logarítmica junto a la predicción |c₂/c₁|·|r|ᵏ·sen∠(v₁, v₂): la pendiente es log|λ₂/λ₁|.
  Con r < 0 los iterados pueden saltar de un lado a otro; con |r| = 1 la convergencia no está garantizada.
*/

const V1 = unit([1, 0.3]);
const V2 = unit([-0.55, 1]);
const K = 40;
const C1 = ROLE.u;
const C2 = ROLE.v;
const IT = ROLE.w;

/** A = V diag(1, r) V⁻¹ */
function buildA(r: number): Mat2 {
  const [a, c] = V1;
  const [b, d] = V2;
  const det = a * d - b * c;
  const Vi: Mat2 = [
    [d / det, -b / det],
    [-c / det, a / det],
  ];
  const VD: Mat2 = [
    [a, b * r],
    [c, d * r],
  ];
  return [
    [VD[0][0] * Vi[0][0] + VD[0][1] * Vi[1][0], VD[0][0] * Vi[0][1] + VD[0][1] * Vi[1][1]],
    [VD[1][0] * Vi[0][0] + VD[1][1] * Vi[1][0], VD[1][0] * Vi[0][1] + VD[1][1] * Vi[1][1]],
  ];
}

/** coordenadas (c₁, c₂) de x en la base v₁, v₂ */
function coords(x: Vec2): [number, number] {
  const det = V1[0] * V2[1] - V2[0] * V1[1];
  return [(x[0] * V2[1] - V2[0] * x[1]) / det, (V1[0] * x[1] - x[0] * V1[1]) / det];
}

const sinTo = (x: Vec2, v: Vec2) => Math.abs(x[0] * v[1] - x[1] * v[0]) / (Math.hypot(...x) * Math.hypot(...v));

function NumberedDots({ pts, upto }: { pts: Vec2[]; upto: number }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.slice(0, upto + 1).map((p, k) => {
        const age = upto - k;
        return <circle key={k} cx={px(sx(p[0]))} cy={px(sy(p[1]))} r={k === upto ? 0 : 4} fill={IT} stroke="var(--viz-surface)" strokeWidth={1.5} opacity={Math.max(0.18, 1 - age * 0.09)} />;
      })}
    </g>
  );
}

export default function RepeatedApplication({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [r, setR] = useState(0.8);
  const [x0, setX0] = useState<Vec2>(unit([-0.35, 1]));
  const stepper = useStepper(K + 1, { interval: 420, startAtEnd: true });
  const narrow = useNarrow();
  const k = stepper.step;

  const A = useMemo(() => buildA(r), [r]);
  const iters = useMemo(() => {
    const xs: Vec2[] = [x0];
    const norms: number[] = [];
    let x = x0;
    for (let i = 0; i < K; i++) {
      const y = mv(A, x);
      const n = Math.hypot(...y);
      norms.push(n);
      x = n < 1e-300 ? x : [y[0] / n, y[1] / n];
      xs.push(x);
    }
    return { xs, norms };
  }, [A, x0]);

  const [c1, c2] = coords(x0);
  const sin12 = sinTo(V1, V2);
  const errs = iters.xs.map((x) => sinTo(x, V1));
  const floor = 1e-10;
  const errPts: [number, number][] = [];
  for (let i = 0; i <= K; i++) {
    if (errs[i] < floor) break;
    errPts.push([i, errs[i]]);
  }
  const theory: [number, number][] = [];
  const ratio = Math.abs(c1) > 1e-12 ? Math.abs(c2 / c1) : Infinity;
  if (Number.isFinite(ratio) && ratio > 0) {
    for (let i = 0; i <= K; i++) {
      const v = ratio * sin12 * Math.abs(r) ** i;
      if (v < floor || !Number.isFinite(v)) break;
      theory.push([i, Math.min(v, 10)]);
    }
  }

  const xk = iters.xs[k];
  const absr = Math.abs(r);
  const needed = absr > 0 && absr < 1 && Number.isFinite(ratio) ? Math.ceil(Math.log(1e-6) / Math.log(absr)) : null;
  const tex = `\\mat{A} = \\begin{bmatrix} ${tn(A[0][0])} & ${tn(A[0][1])} \\\\ ${tn(A[1][0])} & ${tn(A[1][1])} \\end{bmatrix}`;
  const status =
    absr >= 0.995
      ? { tone: 'warn' as const, text: english ? '$|\\lambda_2| = |\\lambda_1|$: there is no unique dominant eigenvalue, so convergence is not guaranteed.' : '$|\\lambda_2| = |\\lambda_1|$: no hay un único autovalor dominante, por lo que la convergencia no está garantizada.' }
      : Math.abs(c1) < 1e-3
        ? { tone: 'warn' as const, text: english ? '$\\vb{x}_0$ is on the line of $\\vb{v}_2$: without a component along $\\vb{v}_1$ there is nothing to amplify.' : '$\\vb{x}_0$ está sobre la recta de $\\vb{v}_2$: sin componente en $\\vb{v}_1$ no hay nada que amplificar.' }
        : r < 0
          ? { tone: 'info' as const, text: english ? '$\\lambda_2 < 0$: the component along $\\vb{v}_2$ changes sign at each step and iterates jump across $\\vb{v}_1$.' : '$\\lambda_2 < 0$: la componente en $\\vb{v}_2$ cambia de signo en cada paso y los iterados saltan de un lado a otro de $\\vb{v}_1$.' }
          : null;

  const R = 1.55;
  return (
    <Widget
      locale={locale}
      layout="side"
      onReset={() => {
        setR(0.8);
        setX0(unit([-0.35, 1]));
        stepper.setPlaying(false);
        stepper.setStep(K);
      }}
      hint={english ? 'Press play. Drag $\\vb{x}_0$ and change $\\lambda_2/\\lambda_1$: the graph slope is $\\log|\\lambda_2/\\lambda_1|$.' : 'Pulsa reproducir. Arrastra $\\vb{x}_0$ y cambia $\\lambda_2/\\lambda_1$: la pendiente de la gráfica es $\\log|\\lambda_2/\\lambda_1|$.'}
      controls={
        <>
          <Slider label="$\lambda_2 / \lambda_1$" value={r} min={-1} max={1} step={0.01} onChange={(v) => setR(v)} format={(v) => num(v, 2)} color={C2} />
          <Player stepper={stepper} label={(s) => `k = ${s}`} />
          <LiveTex tex={tex} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Iteration $k$' : 'Iteración $k$'} value={String(k)} />
          <Readout label={english ? 'Angle from $\\vb{x}_k$ to the line of $\\vb{v}_1$' : 'Ángulo de $\\vb{x}_k$ a la recta de $\\vb{v}_1$'} value={`${num((Math.asin(Math.min(1, errs[k])) * 180) / Math.PI, 2)}°`} emphasis />
          <Readout label="$|\lambda_2/\lambda_1|^k$" value={absr ** k < 1e-3 && absr ** k > 0 ? (absr ** k).toExponential(1).replace('-', '−') : num(absr ** k, 3)} />
          <Readout label={english ? '$\\|\\mat{A}\\vb{x}_k\\|$ (tends to $|\\lambda_1| = 1$)' : '$\\|\\mat{A}\\vb{x}_k\\|$ (tiende a $|\\lambda_1| = 1$)'} value={num(iters.norms[Math.min(k, K - 1)], 4)} />
          <Readout label={english ? 'Steps for error $10^{-6}$' : 'Pasos para un error $10^{-6}$'} value={needed === null ? (absr === 0 ? '1' : '∞') : `≈ ${needed}`} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.9fr) minmax(0, 1.1fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
        <Plot x={[-R, R]} y={[-R, R]} ticks={false} grid={false} ariaLabel={english ? 'Normalized iterates on the unit circle' : 'Iterados normalizados en el círculo unidad'}>
          <Parametric f={(t) => [Math.cos(t), Math.sin(t)]} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1.25} />
          <InfiniteLine point={[0, 0]} direction={V1} color={C1} width={2.25} opacity={0.55} />
          <InfiniteLine point={[0, 0]} direction={V2} color={C2} width={2.25} opacity={0.55} dashed />
          <Segment from={[0, 0]} to={iters.xs[0]} color="var(--ink-3)" width={1} dashed />
          <NumberedDots pts={iters.xs} upto={k} />
          <Arrow to={xk} color={IT} width={2.75} label={`\\vb{x}_{${k}}`} labelOffset={xk[0] >= 0 ? [8, -16] : [-36, -16]} />
          <Draggable
            value={x0}
            onChange={(p) => {
              setX0(unit(p));
              stepper.setPlaying(false);
            }}
            constrain={(p) => unit(p)}
            color="var(--ink-2)"
            r={6.5}
            label="\vb{x}_0"
            labelOffset={x0[0] >= 0 ? [10, 4] : [-30, 4]}
            name={english ? 'initial vector x0' : 'vector inicial x0'}
          />
        </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 210 : 250}
            marker={k}
            series={[
              { name: english ? 'measured sin ∠(xₖ, v₁)' : 'sen ∠(xₖ, v₁) medido', points: errPts, color: IT },
              { name: english ? 'prediction |c₂/c₁| sin∠(v₁,v₂) |r|ᵏ' : 'predicción |c₂/c₁| sen∠(v₁,v₂) |r|ᵏ', points: theory, color: 'var(--ink-2)', dashed: true },
            ]}
            x={{ label: english ? 'iteration k' : 'iteración k', domain: [0, K] }}
            y={{ label: english ? 'sin ∠(xₖ, v₁)' : 'sen ∠(xₖ, v₁)', log: true, domain: [floor, 2] }}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: english ? 'line of $\\vb{v}_1$, $\\lambda_1 = 1$' : 'recta de $\\vb{v}_1$, $\\lambda_1 = 1$', color: C1, kind: 'line' },
            { label: `${english ? 'line of' : 'recta de'} $\\vb{v}_2$, $\\lambda_2 = ${tn(r)}$`, color: C2, kind: 'dash' },
            { label: english ? 'iterates $\\vb{x}_k$' : 'iterados $\\vb{x}_k$', color: IT, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
