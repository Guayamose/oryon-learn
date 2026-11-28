import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useRef, useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  PointMark,
  Slider,
  Segmented,
  Readout,
  Legend,
  Callout,
  RichText,
  LineChart,
  rng,
  num,
  r2,
  useNarrow,
} from '@/widgets/kit';
import { sparseProblem, qAlphaMin, gdDiagonal, opNormSq, basisPursuit, minNormSolution, dist, norm, norm1 } from './lib';

/*
  Interactivo 4 de m13-l15: la escala de inicialización decide la norma.
  Pregunta: con la misma clase de funciones (predictores lineales) y la misma pérdida, ¿por qué reparametrizar
  w = u⊙u − v⊙v y cambiar solo la escala α de la inicialización cambia la solución que encuentra GD?
  Modelo explícito: regresión dispersa sin ruido con n = 20 ecuaciones, d = 50 incógnitas y w* con 3 coeficientes
  no nulos (X con entradas N(0, 1/n), semilla 1). Para cada α se ejecuta GD de verdad sobre (u, v) desde u = v = α·1
  y se compara con el minimizador de Q_α sujeto a Xw = y (Woodworth et al., 2020, Teorema 1), con la persecución
  de bases (mínima norma ℓ1, el lasso con λ → 0⁺) y con el interpolador de mínima norma ℓ2 (ridgeless).
  La curva inferior usa Q_α (barato); la lectura compara con GD en el α actual.
*/

const N = 20;
const D = 50;
const K = 3;
const R = rng(1);
const PROB = sparseProblem(N, D, K, () => R.normal(), R.uniform);
const OPN = opNormSq(PROB.X);
const W_L1 = basisPursuit(PROB.X, PROB.y);
const W_L2 = minNormSolution(PROB.X, PROB.y);
const GRID = Array.from({ length: 36 }, (_, i) => -3 + i * 0.1);
const Q_GRID = GRID.map((la) => qAlphaMin(PROB.X, PROB.y, 10 ** la));

const C_GD = 'var(--viz-1)';
const C_REF = 'var(--viz-2)';
const C_TRUE = 'var(--ink-2)';
const C_Q = 'var(--viz-5)';

type Cmp = 'l1' | 'l2';
type Metric = 'err' | 'l1';

export default function DiagonalNetScale({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [la, setLa] = useState(-2);
  const [cmp, setCmp] = useState<Cmp>('l1');
  const [metric, setMetric] = useState<Metric>('err');
  const narrow = useNarrow();
  const cache = useRef(new Map<number, ReturnType<typeof gdDiagonal>>());
  const alpha = 10 ** la;

  const gd = useMemo(() => {
    const key = Math.round(la * 100);
    const hit = cache.current.get(key);
    if (hit) return hit;
    const r = gdDiagonal(PROB.X, PROB.y, alpha, OPN, 60000, 1e-6);
    cache.current.set(key, r);
    return r;
  }, [la, alpha]);
  const q = useMemo(() => qAlphaMin(PROB.X, PROB.y, alpha), [alpha]);
  const ref = cmp === 'l1' ? W_L1 : W_L2;

  const curve = useMemo(() => {
    const val = (w: number[]) => (metric === 'err' ? dist(w, PROB.wStar) : norm1(w));
    return {
      q: GRID.map((g, i) => [10 ** g, val(Q_GRID[i])] as [number, number]),
      l1: GRID.map((g) => [10 ** g, val(W_L1)] as [number, number]),
      l2: GRID.map((g) => [10 ** g, val(W_L2)] as [number, number]),
    };
  }, [metric]);

  const errGD = dist(gd.w, PROB.wStar);
  const active = gd.w.filter((x) => Math.abs(x) > 0.05).length;
  const converged = gd.res < 1e-5;
  const ymax = 2.3;
  const clip = (v: number) => Math.max(-ymax, Math.min(ymax, v));

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setLa(-2);
        setCmp('l1');
        setMetric('err');
      }}
      hint={tr("Mueve la escala $\\alpha$ de la inicialización. Compara la solución de GD con la de mínima norma $\\ell_1$ y con la de mínima norma $\\ell_2$.", "Move the initialization scale $\\alpha$. Compare the GD solution with the minimum-$\\ell_1$-norm and minimum-$\\ell_2$-norm solutions.")}
      controls={
        <>
          <Slider label={tr("Escala de inicialización $\\alpha$", "Initialization scale $\\alpha$")} value={la} min={-3} max={0.5} step={0.05} onChange={setLa} format={(v) => (10 ** v < 0.01 ? (10 ** v).toExponential(1).replace('-', '−') : num(10 ** v, 3))} />
          <Segmented
            label={tr("Comparar con", "Compare with")}
            value={cmp}
            onChange={setCmp}
            options={[
              { value: 'l1', label: tr("mínima $\\ell_1$", "minimum $\\ell_1$") },
              { value: 'l2', label: tr("mínima $\\ell_2$", "minimum $\\ell_2$") },
            ]}
          />
          <Segmented
            label={tr("Curva", "Curve")}
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'err', label: '$\\|\\vb{w} - \\vb{w}^\\star\\|_2$' },
              { value: 'l1', label: '$\\|\\vb{w}\\|_1$' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Error de recuperación de GD $\\|\\vb{w}_{\\mathrm{GD}} - \\vb{w}^\\star\\|_2$", "GD recovery error $\\|\\vb{w}_{\\mathrm{GD}} - \\vb{w}^\\star\\|_2$")} value={num(errGD, 3)} emphasis color={C_GD} />
          <Readout label={tr("Mínima $\\ell_1$ / mínima $\\ell_2$", "Minimum $\\ell_1$ / minimum $\\ell_2$")} value={`${num(dist(W_L1, PROB.wStar), 3)} / ${num(dist(W_L2, PROB.wStar), 3)}`} />
          <Readout label={tr("$\\|\\vb{w}_{\\mathrm{GD}}\\|_1$ y $\\|\\vb{w}_{\\mathrm{GD}}\\|_2$", "$\\|\\vb{w}_{\\mathrm{GD}}\\|_1$ and $\\|\\vb{w}_{\\mathrm{GD}}\\|_2$")} value={`${num(norm1(gd.w), 3)} y ${num(norm(gd.w), 3)}`} />
          <Readout label={tr("Coeficientes con $|w_j| > 0.05$", "Coefficients with $|w_j| > 0.05$")} value={`${active} ${tr("de", "of")} ${D}${tr(" (verdad: ", " (truth: ")}${K})`} />
          <Readout label="$\|\vb{w}_{\mathrm{GD}} - \arg\min Q_\alpha\|_2$" value={num(dist(gd.w, q), 4)} color={C_Q} />
          <Readout label={tr("Pasos de GD y residuo $\\|\\mat{X}\\vb{w} - \\vb{y}\\|$", "GD steps and residual $\\|\\mat{X}\\vb{w} - \\vb{y}\\|$")} value={`${gd.iters} y ${gd.res.toExponential(1).replace('-', '−')}`} />
          {!converged && (
            <Callout tone="warn">
              <RichText text={tr("Con $\\alpha$ tan pequeño, GD necesita más de 60 000 pasos para interpolar del todo (el tiempo de escape crece como $\\log(1/\\alpha)$). Lo que ves es el iterado 60 000; la curva usa el límite exacto.", "With $\\alpha$ so small, GD needs more than 60,000 steps to interpolate completely (escape time grows as $\\log(1/\\alpha)$). The displayed iterate is step 60,000; the curve uses the exact limit.")} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[0, D + 1]} y={[-ymax, ymax]} equal={false} height={narrow ? 200 : 230} grid="major" ticks={false} ariaLabel={tr("Coeficientes de la solución de GD, de la referencia y de w estrella", "Coefficients of the GD solution, reference and w star")}>
        {PROB.wStar.map((v, j) =>
          v !== 0 ? <PointMark key={`t${j}`} at={[j + 1, r2(v)]} color={C_TRUE} r={8} hollow /> : null,
        )}
        {ref.map((v, j) => (
          <Segment key={`r${j}`} from={[j + 1.25, 0]} to={[j + 1.25, r2(clip(v))]} color={C_REF} width={2} opacity={0.8} />
        ))}
        {gd.w.map((v, j) => (
          <Segment key={`g${j}`} from={[j + 0.8, 0]} to={[j + 0.8, r2(clip(v))]} color={C_GD} width={2.5} />
        ))}
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: tr("GD sobre $\\vb{w} = \\vb{u}\\odot\\vb{u} - \\vb{v}\\odot\\vb{v}$", "GD on $\\vb{w} = \\vb{u}\\odot\\vb{u} - \\vb{v}\\odot\\vb{v}$"), color: C_GD, kind: 'line' },
            { label: cmp === 'l1' ? tr("mínima norma $\\ell_1$ (lasso, $\\lambda \\to 0^+$)", "minimum $\\ell_1$ norm (lasso, $\\lambda \\to 0^+$)") : tr("mínima norma $\\ell_2$ (ridgeless)", "minimum $\\ell_2$ norm (ridgeless)"), color: C_REF, kind: 'line' },
            { label: tr("$\\vb{w}^\\star$ (3 coeficientes)", "$\\vb{w}^\\star$ (3 coefficients)"), color: C_TRUE, kind: 'dot' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.6rem' }}>
        <LineChart
          height={narrow ? 200 : 220}
          hover={false}
          endDots={false}
          marker={alpha}
          series={[
            { name: tr("límite del flujo, $\\arg\\min Q_\\alpha$", "flow limit, $\\arg\\min Q_\\alpha$"), points: curve.q, color: C_Q },
            { name: tr("mínima $\\ell_1$", "minimum $\\ell_1$"), points: curve.l1, color: C_REF, dashed: true },
            { name: tr("mínima $\\ell_2$", "minimum $\\ell_2$"), points: curve.l2, color: C_TRUE, dashed: true },
          ]}
          x={{ label: tr("escala de inicialización α", "initialization scale α"), log: true, domain: [1e-3, 10 ** 0.5] }}
          y={{ label: metric === 'err' ? tr("error de recuperación", "recovery error") : tr("norma ℓ1", "ℓ1 norm"), domain: metric === 'err' ? [0, 2.4] : [4.5, 8.7] }}
        />
      </div>
    </Widget>
  );
}
