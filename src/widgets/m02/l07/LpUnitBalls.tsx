import { useEffect, useRef, useState } from 'react';
import {
  Widget,
  Plot,
  Polygon,
  Curve,
  Segment,
  InfiniteLine,
  PointMark,
  Draggable,
  Label,
  Slider,
  Button,
  Readout,
  Callout,
  ControlGroup,
  Legend,
  RichText,
  type Vec2,
} from '@/widgets/kit';
import { C, num, lpNorm, lpSphere, dualExp, pFromU, uFromP, fmtP, fixU, r9, r9v, chipStyle, chipActive, panelTitle } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Bolas unidad de ℓp y dispersión.
  Pregunta: ¿qué forma tiene «longitud 1» según la norma, y por qué minimizar ℓ1 produce soluciones con ceros?
  Izquierda: la bola {‖x‖_p ≤ 1} para p de 1/2 a ∞, con el punto medio de e1 y e2 como test de convexidad y un punto
  arrastrable cuya norma es el factor por el que hay que escalar la bola para alcanzarlo.
  Derecha: la menor bola que toca la recta aᵀx = h; su punto de contacto es la solución de mínima norma ℓp,
  y con p ≤ 1 cae en un vértice (una coordenada nula).
*/

const H = 1.1; // distancia de la recta al origen
const X0: Vec2 = [0.95, 0.55];
const ALPHA0 = 26.57; // a ∝ (2, 1)
const PRESETS: { label: string; p: number }[] = [
  { label: 'p = ½', p: 0.5 },
  { label: 'p = 1', p: 1 },
  { label: 'p = 2', p: 2 },
  { label: 'p = 4', p: 4 },
  { label: 'p = ∞', p: Infinity },
];
const VIOLET = 'var(--viz-7)';

/** Punto(s) de la recta aᵀx = h con menor ‖x‖_p (a unitario en ℓ2), y el lado de minimizadores si hay empate. */
function minNormOnLine(a: Vec2, p: number): { t: number; pts: Vec2[]; edge: [Vec2, Vec2] | null } {
  const s = minNormRaw(a, p);
  return { t: r9(s.t), pts: s.pts.map(r9v), edge: s.edge ? [r9v(s.edge[0]), r9v(s.edge[1])] : null };
}

function minNormRaw(a: Vec2, p: number): { t: number; pts: Vec2[]; edge: [Vec2, Vec2] | null } {
  const aa = [Math.abs(a[0]), Math.abs(a[1])];
  const sg = (v: number) => (v >= 0 ? 1 : -1);
  const tie = Math.abs(aa[0] - aa[1]) < 1e-6;
  if (p <= 1 + 1e-9) {
    // con p ≤ 1 el mínimo está en el corte con el eje de mayor |a_i| (un vértice de la bola)
    const t = H / Math.max(aa[0], aa[1]);
    const v0: Vec2 = [sg(a[0]) * t, 0];
    const v1: Vec2 = [0, sg(a[1]) * t];
    if (tie) return { t, pts: [v0, v1], edge: p > 1 - 1e-9 ? [v0, v1] : null };
    return { t, pts: [aa[0] > aa[1] ? v0 : v1], edge: null };
  }
  const q = dualExp(p);
  const t = H / lpNorm(a, q);
  if (!Number.isFinite(p)) {
    // con p = ∞ el contacto es la esquina sgn(a); si una componente es nula, todo un lado
    if (aa[0] < 1e-6) return { t, pts: [[0, sg(a[1]) * t]], edge: [[-t, sg(a[1]) * t], [t, sg(a[1]) * t]] };
    if (aa[1] < 1e-6) return { t, pts: [[sg(a[0]) * t, 0]], edge: [[sg(a[0]) * t, -t], [sg(a[0]) * t, t]] };
    return { t, pts: [[sg(a[0]) * t, sg(a[1]) * t]], edge: null };
  }
  const nq = lpNorm(a, q);
  const x: Vec2 = [sg(a[0]) * (aa[0] / nq) ** (q - 1) * t, sg(a[1]) * (aa[1] / nq) ** (q - 1) * t];
  return { t, pts: [x], edge: null };
}

export default function LpUnitBalls({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [u, setU] = useState(uFromP(1));
  const [x, setX] = useState<Vec2>(X0);
  const [alpha, setAlpha] = useState(ALPHA0);
  const [grow, setGrow] = useState(1);
  const raf = useRef(0);

  const p = pFromU(u);
  const isNorm = p >= 1 - 1e-9;
  const nx = lpNorm(x, p);
  const mid = lpNorm([0.5, 0.5], p);
  const ar = (alpha * Math.PI) / 180;
  const a: Vec2 = r9v([Math.cos(ar), Math.sin(ar)]);
  const sol = minNormOnLine(a, p);
  const sol2: Vec2 = r9v([a[0] * H, a[1] * H]);
  // rótulo de la solución ℓ2: hacia el origen, en perpendicular a la recta (para no pisarla)
  const l2Off: Vec2 = [-a[0] * 20 - 6, a[1] * 20 + 4];
  const xs = sol.pts[0];
  const nnz = xs.filter((c) => Math.abs(c) > 1e-6).length;
  const tie = sol.pts.length > 1 || sol.edge !== null;
  const touching = grow > 0.999;

  // animación «inflar la bola»: el radio crece de 0 a t*
  const inflate = () => {
    cancelAnimationFrame(raf.current);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setGrow(1);
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const s = Math.min(1, (now - t0) / 1400);
      setGrow(1 - (1 - s) ** 2.2);
      if (s < 1) raf.current = requestAnimationFrame(step);
    };
    setGrow(0);
    raf.current = requestAnimationFrame(step);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const reset = () => {
    cancelAnimationFrame(raf.current);
    setU(uFromP(1));
    setX(X0);
    setAlpha(ALPHA0);
    setGrow(1);
  };

  const ball = lpSphere(p);
  const midOut = mid > 1 + 1e-9;
  const q = isNorm ? dualExp(p) : NaN;

  return (
    <Widget
      locale={locale}
      hint={english ? 'Change $p$ and the line orientation. Drag the purple point. Press “Inflate the ball” to see first contact.' : 'Mueve $p$ y la orientación de la recta. Arrastra el punto violeta. Pulsa «Inflar la bola» para ver el primer contacto.'}
      onReset={reset}
      controls={
        <>
          <Slider label={english ? 'Exponent $p$' : 'Exponente $p$'} value={u} min={0} max={2} step={0.005} onChange={setU} format={() => fmtP(p)} color={C.ball} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {PRESETS.map((pr) => {
              const active = Number.isFinite(pr.p) ? Math.abs(p - pr.p) < 1e-6 : !Number.isFinite(p);
              return (
                <button key={pr.label} type="button" onClick={() => setU(uFromP(pr.p))} style={active ? chipActive : chipStyle} aria-pressed={active}>
                  {pr.label}
                </button>
              );
            })}
          </div>
          <ControlGroup title={english ? 'Constraint line' : 'Recta de restricción'}>
            <Slider label={english ? 'Orientation of $\\vb{a}$ (degrees)' : 'Orientación de $\\vb{a}$ (grados)'} value={alpha} min={0} max={90} step={0.5} onChange={setAlpha} format={(v) => `${v.toFixed(1)}°`} />
            <div>
              <Button onClick={inflate}>{english ? 'Inflate the ball' : 'Inflar la bola'}</Button>
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={english ? '$\\norm{\\vb{x}}_p$ of the purple point' : '$\\norm{\\vb{x}}_p$ del punto violeta'} value={fixU(nx, 3)} color={VIOLET} />
          <Readout label={english ? '$\\norm{\\vb{m}}_p$, with $\\vb{m} = \\tfrac12(\\vb{e}_1 + \\vb{e}_2)$' : '$\\norm{\\vb{m}}_p$, con $\\vb{m} = \\tfrac12(\\vb{e}_1 + \\vb{e}_2)$'} value={fixU(mid, 3)} />
          {isNorm ? <Readout label={english ? 'Dual exponent $q$' : 'Exponente dual $q$'} value={fmtP(q)} /> : null}
          <Readout label={english ? 'Solution $\\vb{x}^*$' : 'Solución $\\vb{x}^*$'} value={`(${fixU(xs[0], 2)}, ${fixU(xs[1], 2)})`} color={C.result} emphasis />
          <Readout label={english ? 'Nonzero in $\\vb{x}^*$' : 'No nulas en $\\vb{x}^*$'} value={tie ? (english ? 'tie' : 'empate') : `${nnz} ${english ? 'of' : 'de'} 2`} />
          <Readout label="$\norm{\vb{x}^*}_p$" value={fixU(sol.t, 3)} />
          {midOut ? (
            <Callout tone="warn">
              <RichText text={english ? 'With $p < 1$ the midpoint of two points in the ball lies outside: the ball is not convex and $\\norm{\\vb{e}_1 + \\vb{e}_2}_p > \\norm{\\vb{e}_1}_p + \\norm{\\vb{e}_2}_p$. It is not a norm.' : 'Con $p < 1$ el punto medio de dos puntos de la bola queda fuera: la bola no es convexa y $\\norm{\\vb{e}_1 + \\vb{e}_2}_p > \\norm{\\vb{e}_1}_p + \\norm{\\vb{e}_2}_p$. No es una norma.'} />
            </Callout>
          ) : tie ? (
            <Callout tone="info">
              <RichText text={english ? 'Tie: the line is parallel to a side of the ball and there is more than one minimizer.' : 'Empate: la recta es paralela a un lado de la bola y hay más de un minimizador.'} />
            </Callout>
          ) : nnz < 2 && p <= 1 + 1e-9 ? (
            <Callout tone="good">
              <RichText text={english ? 'The ball touches the line at a vertex: the solution has a zero coordinate.' : 'La bola toca la recta en un vértice: la solución tiene una coordenada nula.'} />
            </Callout>
          ) : nnz < 2 && Math.min(Math.abs(a[0]), Math.abs(a[1])) < 1e-6 ? (
            <Callout tone="info">
              <RichText text={english ? 'The line is perpendicular to an axis: contact falls on that axis by symmetry, not because of a ball vertex.' : 'La recta es perpendicular a un eje: el contacto cae sobre ese eje por simetría, no por un vértice de la bola.'} />
            </Callout>
          ) : nnz < 2 ? (
            <Callout tone="info">
              <RichText text={english ? 'With $p$ so close to 1 the ball nearly has vertices: the other coordinate of $\\vb{x}^*$ is tiny but nonzero.' : 'Con $p$ tan cerca de 1 la bola casi tiene vértices: la otra coordenada de $\\vb{x}^*$ es diminuta, pero no nula.'} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={english ? 'A ball without vertices: contact generally has both coordinates nonzero.' : 'Bola sin vértices: el contacto tiene, en general, las dos coordenadas no nulas.'} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 273px), 1fr))', gap: '18px 14px' }}>
        <div>
          <div style={panelTitle}>
            <RichText text={english ? 'Unit ball $\\{\\vb{x} : \\norm{\\vb{x}}_p \\le 1\\}$' : 'Bola unidad $\\{\\vb{x} : \\norm{\\vb{x}}_p \\le 1\\}$'} />
          </div>
          <Plot x={[-1.75, 1.75]} y={[-1.75, 1.75]} xStep={1} yStep={1} ariaLabel={english ? 'Unit ball of the l p norm in the plane' : 'Bola unidad de la norma l p en el plano'}>
            {[1, 2, Infinity].map((pr) => (
              <Curve key={String(pr)} points={lpSphere(pr)} color="var(--ink-3)" width={1} dashed opacity={0.55} />
            ))}
            <Polygon points={ball} fill={C.ball} fillOpacity={0.14} stroke={C.ball} width={2} />
            {nx > 1e-6 && <Curve points={lpSphere(p, nx)} color={VIOLET} width={1.5} dashed />}
            <Segment from={[1, 0]} to={[0, 1]} color={midOut ? C.y : 'var(--ink-3)'} width={1.5} dashed={!midOut} />
            <PointMark at={[1, 0]} r={4} color="var(--ink-2)" />
            <PointMark at={[0, 1]} r={4} color="var(--ink-2)" />
            <PointMark at={[0.5, 0.5]} r={4.5} color={midOut ? C.y : 'var(--ink-2)'} hollow label="\vb{m}" labelOffset={[-24, 4]} />
            <Draggable value={x} onChange={(v) => setX([Math.max(-1.6, Math.min(1.6, v[0])), Math.max(-1.6, Math.min(1.6, v[1]))])} color={VIOLET} snap={0.05} label="\vb{x}" name={english ? 'point x' : 'punto x'} />
          </Plot>
          <div style={{ marginTop: 8 }}>
            <Legend
              items={[
                { label: `${english ? 'ball of' : 'bola de'} $\\ell_{${Number.isFinite(p) ? num(p, 2) : '\\infty'}}$`, color: C.ball, kind: 'area' },
                { label: english ? '$\\ell_1$, $\\ell_2$, $\\ell_\\infty$ (reference)' : '$\\ell_1$, $\\ell_2$, $\\ell_\\infty$ (referencia)', color: 'var(--ink-3)', kind: 'dash' },
                { label: english ? 'scaled ball through $\\vb{x}$' : 'bola escalada que pasa por $\\vb{x}$', color: VIOLET, kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div>
          <div style={panelTitle}>
            <RichText text={english ? 'Smallest ball touching the line $\\vb{a}\\T\\vb{x} = h$' : 'Menor bola que toca la recta $\\vb{a}\\T\\vb{x} = h$'} />
          </div>
          <Plot x={[-1.05, 2.05]} y={[-1.05, 2.05]} xStep={1} yStep={1} ariaLabel={english ? 'Smallest l p ball touching a line' : 'Menor bola l p que toca una recta'}>
            <Polygon points={lpSphere(p, Math.max(1e-6, grow * sol.t))} fill={C.ball} fillOpacity={0.14} stroke={C.ball} width={2} />
            <InfiniteLine point={sol2} direction={[-a[1], a[0]]} color="var(--ink-2)" width={2} />
            {Math.abs(p - 2) > 1e-6 && <PointMark at={sol2} r={4.5} color="var(--ink-3)" hollow label="\ell_2" labelOffset={l2Off} />}
            {touching && sol.edge && <Segment from={sol.edge[0]} to={sol.edge[1]} color={C.result} width={5} opacity={0.75} />}
            {touching && sol.pts.map((pt, i) => <PointMark key={i} at={pt} r={6} color={C.result} label={i === 0 ? '\\vb{x}^*' : undefined} labelOffset={[10, -22]} />)}
            {!touching && <Label at={[0, 0]} offset={[10, 8]} tex={`t = ${(grow * sol.t).toFixed(2)}`} color="var(--ink-2)" />}
          </Plot>
          <div style={{ marginTop: 8 }}>
            <Legend
              items={[
                { label: english ? 'line $\\vb{a}\\T\\vb{x} = h$' : 'recta $\\vb{a}\\T\\vb{x} = h$', color: 'var(--ink-2)', kind: 'line' },
                { label: english ? 'contact $\\vb{x}^*$: minimum $\\norm{\\cdot}_p$' : 'contacto $\\vb{x}^*$: mínima $\\norm{\\cdot}_p$', color: C.result, kind: 'dot' },
                { label: english ? 'minimum $\\norm{\\cdot}_2$ solution' : 'solución de mínima $\\norm{\\cdot}_2$', color: 'var(--ink-3)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
