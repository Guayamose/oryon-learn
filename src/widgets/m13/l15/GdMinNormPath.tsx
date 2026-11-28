import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  InfiniteLine,
  Curve,
  Segment,
  PointMark,
  Arrow,
  Slider,
  Segmented,
  Readout,
  Legend,
  Callout,
  RichText,
  Button,
  num,
  r2,
  type Vec2,
} from '@/widgets/kit';

/*
  Interactivo 1 de m13-l15: GD elige el punto más cercano.
  Pregunta: entre las infinitas soluciones de una ecuación con dos incógnitas, ¿cuál devuelve el descenso por
  gradiente y de qué depende?
  Modelo explícito: una sola ecuación xᵀw = y con x = (2, 1), y = 2, y R̂(w) = ½(xᵀw − y)². Las soluciones forman
  una recta. GD avanza siempre en la dirección x (el espacio de filas), así que la componente de w en la dirección
  del núcleo no cambia y el límite es la proyección ortogonal de w₀ sobre la recta. Para contrastar, el mismo
  problema con GD precondicionado (P = diag(1, 0.15)) y con descenso por el signo (steepest descent en ℓ∞) acaba en
  otros puntos: cada algoritmo minimiza la distancia a w₀ en su propia norma, y la bola de esa norma centrada en w₀
  toca la recta justo en el límite.
*/

const X: Vec2 = [2, 1];
const Y = 2;
const P: Vec2 = [1, 0.15]; // precondicionador diagonal
const STEPS = 40;
const W0: Vec2 = [-1.2, 1.6];

type Mode = 'gd' | 'pre' | 'sign';

const C_GD = 'var(--viz-1)';
const C_ALT = 'var(--viz-5)';
const C_LINE = 'var(--viz-3)';
const C_MIN = 'var(--ink-2)';

/** dirección de avance de cada algoritmo (todas paralelas en cada paso) */
function direction(mode: Mode): Vec2 {
  if (mode === 'gd') return X;
  if (mode === 'pre') return [P[0] * X[0], P[1] * X[1]];
  return [Math.sign(X[0]), Math.sign(X[1])];
}

export default function GdMinNormPath({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [w0, setW0] = useState<Vec2>(W0);
  const [q, setQ] = useState(0.6); // contracción por paso del residuo: r ← (1 − q) r
  const [mode, setMode] = useState<Mode>('gd');

  const d = direction(mode);
  const xd = X[0] * d[0] + X[1] * d[1];

  const path = useMemo(() => {
    const pts: Vec2[] = [w0];
    let w = w0;
    for (let k = 0; k < STEPS; k++) {
      const r = X[0] * w[0] + X[1] * w[1] - Y;
      // paso η·r·d con η = q / (xᵀd): el residuo se multiplica por (1 − q)
      w = [w[0] - (q / xd) * r * d[0], w[1] - (q / xd) * r * d[1]];
      pts.push(w);
    }
    return pts;
  }, [w0, q, xd, d[0], d[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const r0 = X[0] * w0[0] + X[1] * w0[1] - Y;
  const limit: Vec2 = [w0[0] - (r0 / xd) * d[0], w0[1] - (r0 / xd) * d[1]];
  const nx = X[0] * X[0] + X[1] * X[1];
  const minNorm: Vec2 = [(X[0] * Y) / nx, (X[1] * Y) / nx];
  const nullDir: Vec2 = [1 / Math.sqrt(5), -2 / Math.sqrt(5)];
  const nullComp = (w: Vec2) => w[0] * nullDir[0] + w[1] * nullDir[1];
  const last = path[path.length - 1];
  const finalRes = Math.abs(X[0] * last[0] + X[1] * last[1] - Y);

  // bola de la norma implícita centrada en w₀ que pasa por el límite
  const ball = useMemo(() => {
    const pts: Vec2[] = [];
    const N = 120;
    if (mode === 'gd') {
      const rad = Math.hypot(limit[0] - w0[0], limit[1] - w0[1]);
      for (let k = 0; k <= N; k++) {
        const t = (2 * Math.PI * k) / N;
        pts.push([w0[0] + rad * Math.cos(t), w0[1] + rad * Math.sin(t)]);
      }
    } else if (mode === 'pre') {
      // {Δ : Δᵀ P⁻¹ Δ = c}, semiejes √(c·pᵢ)
      const dl: Vec2 = [limit[0] - w0[0], limit[1] - w0[1]];
      const c = (dl[0] * dl[0]) / P[0] + (dl[1] * dl[1]) / P[1];
      for (let k = 0; k <= N; k++) {
        const t = (2 * Math.PI * k) / N;
        pts.push([w0[0] + Math.sqrt(c * P[0]) * Math.cos(t), w0[1] + Math.sqrt(c * P[1]) * Math.sin(t)]);
      }
    } else {
      const rad = Math.max(Math.abs(limit[0] - w0[0]), Math.abs(limit[1] - w0[1]));
      pts.push([w0[0] - rad, w0[1] - rad], [w0[0] + rad, w0[1] - rad], [w0[0] + rad, w0[1] + rad], [w0[0] - rad, w0[1] + rad], [w0[0] - rad, w0[1] - rad]);
    }
    return pts.map((p) => [r2(p[0]), r2(p[1])] as Vec2);
  }, [mode, limit[0], limit[1], w0]); // eslint-disable-line react-hooks/exhaustive-deps

  const color = mode === 'gd' ? C_GD : C_ALT;
  const atOrigin = Math.hypot(w0[0], w0[1]) < 1e-9;
  const normName = mode === 'gd' ? '$\\|\\cdot\\|_2$' : mode === 'pre' ? '$\\|\\cdot\\|_{\\mat{P}^{-1}}$' : '$\\|\\cdot\\|_\\infty$';
  const dl: Vec2 = [limit[0] - w0[0], limit[1] - w0[1]];
  const implicitDist = mode === 'gd' ? Math.hypot(dl[0], dl[1]) : mode === 'pre' ? Math.sqrt(dl[0] ** 2 / P[0] + dl[1] ** 2 / P[1]) : Math.max(Math.abs(dl[0]), Math.abs(dl[1]));

  let status: { tone: 'good' | 'info' | 'warn'; text: string } | null = null;
  if (q > 1) status = { tone: 'info', text: tr("Con $q > 1$ cada paso se pasa de la recta y rebota al otro lado, pero siempre sobre la misma dirección: el límite no cambia.", "With $q > 1$, every step overshoots the line and bounces to the other side, always along the same direction: the limit does not change.") };
  else if (mode === 'gd' && atOrigin) status = { tone: 'good', text: tr("Desde el origen, GD termina en $\\mat{X}^{+}y = (0.8, 0.4)$: la solución de mínima norma.", "From the origin, GD ends at $\\mat{X}^{+}y = (0.8, 0.4)$: the minimum-norm solution.") };
  else if (mode !== 'gd') status = { tone: 'warn', text: tr("Mismo problema, mismas soluciones, otro algoritmo: otro límite. El sesgo implícito es del algoritmo, no de la pérdida.", "Same problem, same solutions, different algorithm: different limit. Implicit bias belongs to the algorithm, not the loss.") };

  return (
    <Widget locale={locale}
      onReset={() => {
        setW0(W0);
        setQ(0.6);
        setMode('gd');
      }}
      hint={tr("Arrastra $\\vb{w}_0$ (pulsa «Empezar en el origen» para ir a $\\vb{0}$). Cambia de algoritmo y mira dónde termina cada uno.", "Drag $\\vb{w}_0$ (select “Start at the origin” to move to $\\vb{0}$). Change algorithms and see where each ends.")}
      controls={
        <>
          <Segmented
            label={tr("Algoritmo", "Algorithm")}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'gd', label: 'GD' },
              { value: 'pre', label: tr("GD precond.", "Preconditioned GD") },
              { value: 'sign', label: tr("Signo", "Sign") },
            ]}
          />
          <Slider label={tr("Paso normalizado $q$", "Normalized step $q$")} value={q} min={0.05} max={1.95} step={0.05} onChange={setQ} format={(v) => num(v, 2)} />
          <Button onClick={() => setW0([0, 0])}>{tr("Empezar en el origen", "Start at the origin")}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Límite $\\vb{w}_\\infty$", "Limit $\\vb{w}_\\infty$")} value={`(${num(limit[0], 3)}, ${num(limit[1], 3)})`} emphasis color={color} />
          <Readout label={tr("$\\|\\vb{w}_\\infty\\|_2$ (mínimo posible: 0.894)", "$\\|\\vb{w}_\\infty\\|_2$ (minimum possible: 0.894)")} value={num(Math.hypot(limit[0], limit[1]), 3)} />
          <Readout label={`$\\|\\vb{w}_\\infty - \\vb{w}_0\\|$ ${tr("en la norma", "in the norm")} ${normName}`} value={num(implicitDist, 3)} />
          <Readout label={tr("Componente en el núcleo: $\\vb{w}_0$ → $\\vb{w}_{40}$", "Null-space component: $\\vb{w}_0$ → $\\vb{w}_{40}$")} value={`${num(nullComp(w0), 3)} → ${num(nullComp(last), 3)}`} />
          <Readout label={tr("Residuo $|\\vb{x}\\T\\vb{w}_{40} - y|$", "Residual $|\\vb{x}\\T\\vb{w}_{40} - y|$")} value={finalRes < 1e-4 && finalRes > 0 ? finalRes.toExponential(1).replace('-', '−') : num(finalRes, 4)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-2.6, 2.6]} y={[-1.3, 2.6]} ariaLabel={tr("Plano de pesos con la recta de soluciones y la trayectoria del algoritmo", "Weight plane with the solution line and algorithm trajectory")}>
        <InfiniteLine point={[1, 0]} direction={[1, -2]} color={C_LINE} width={2.5} />
        <InfiniteLine point={[0, 0]} direction={X} color="var(--ink-3)" width={1} dashed opacity={0.6} />
        <Curve points={ball} color={color} width={1.25} dashed opacity={0.7} />
        <Curve points={path.map((p) => [r2(p[0]), r2(p[1])] as Vec2)} color={color} width={1.5} opacity={0.55} />
        {path.slice(0, 12).map((p, k) => (
          <PointMark key={k} at={[r2(p[0]), r2(p[1])]} color={color} r={k === 0 ? 0 : 3} />
        ))}
        <Segment from={[0, 0]} to={minNorm} color={C_MIN} width={1} dashed />
        <PointMark at={minNorm} color={C_MIN} r={5} hollow label="\mat{X}^{+}y" labelOffset={[10, 6]} />
        <Arrow from={w0} to={[r2(w0[0] + 0.45 * (d[0] / Math.hypot(d[0], d[1]))), r2(w0[1] + 0.45 * (d[1] / Math.hypot(d[0], d[1])))]} color={color} width={2} headSize={8} />
        <PointMark at={[r2(limit[0]), r2(limit[1])]} color={color} r={6} label="\vb{w}_\infty" labelOffset={[10, -22]} />
        <Draggable value={w0} onChange={setW0} snap={0.05} color="var(--ink-1)" r={7} label="\vb{w}_0" labelOffset={[-30, -24]} name={tr("inicialización w0", "initialization w0")} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: tr("soluciones $\\{\\vb{w} : \\vb{x}\\T\\vb{w} = y\\}$", "solutions $\\{\\vb{w} : \\vb{x}\\T\\vb{w} = y\\}$"), color: C_LINE, kind: 'line' },
            { label: tr("espacio de filas $\\spn\\{\\vb{x}\\}$", "row space $\\spn\\{\\vb{x}\\}$"), color: 'var(--ink-3)', kind: 'dash' },
            { label: `${tr("trayectoria y bola de", "path and ball of")} ${normName} ${tr("centrada en", "centered at")} $\\vb{w}_0$`, color, kind: 'line' },
            { label: tr("mínima norma $\\mat{X}^{+}y$", "minimum norm $\\mat{X}^{+}y$"), color: C_MIN, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
