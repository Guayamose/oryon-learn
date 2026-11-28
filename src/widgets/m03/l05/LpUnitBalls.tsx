import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Segment,
  Parametric,
  PointMark,
  Slider,
  Toggle,
  Readout,
  Callout,
  RichText,
  Legend,
  Button,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { lp, lpPolygon, Poly, PlotText, sci } from './lib';

/*
  Interactivo 1 de m03-l05: bolas unidad de ℓp.
  Pregunta: ¿qué aspecto tienen las bolas de cada «norma» ℓp, por qué p < 1 no da una métrica y qué constantes
  relacionan unas normas con otras?
  El lector desliza p entre 0.5 e ∞ y ve la bola unidad. Arrastra u y v y lee sus distancias en ℓ1, ℓ2, ℓ∞ y ℓp, y la
  comprobación de la desigualdad triangular d(u, v) ≤ d(u, 0) + d(0, v). Para p < 1 la bola deja de ser convexa: el
  punto medio de (1, 0) y (0, 1) queda fuera. Las circunferencias discontinuas son las bolas de ℓ2 inscrita y
  circunscrita, cuyos radios dan las constantes de equivalencia c‖x‖₂ ≤ ‖x‖_p ≤ C‖x‖₂.
*/

const S_MAX = 4.2; // por encima de 4.05 el deslizador vale p = ∞
const pOf = (s: number) => (s > 4.05 ? Infinity : Math.round(2 ** s * 100) / 100);
const sOf = (p: number) => (Number.isFinite(p) ? Math.log2(p) : S_MAX);
const fmtP = (p: number) => (Number.isFinite(p) ? (p >= 10 ? p.toFixed(1) : p.toFixed(2)) : '∞');
const texP = (p: number) => (Number.isFinite(p) ? fmtP(p) : '\\infty');

const C_P = 'var(--viz-1)';
const C_U = 'var(--viz-5)';
const C_V = 'var(--viz-3)';
const C_BAD = 'var(--viz-8)';

/** Constantes de ‖x‖_p frente a ‖x‖₂ en ℝ²: c‖x‖₂ ≤ ‖x‖_p ≤ C‖x‖₂. */
function constants(p: number): [number, number] {
  const k = Number.isFinite(p) ? 2 ** (1 / p - 0.5) : 2 ** -0.5;
  return [Math.min(1, k), Math.max(1, k)];
}

const U0: Vec2 = [1, 0];
const V0: Vec2 = [0, 1];

export default function LpUnitBalls({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [s, setS] = useState(sOf(0.6));
  const [u, setU] = useState<Vec2>(U0);
  const [v, setV] = useState<Vec2>(V0);
  const [refs, setRefs] = useState(true);
  const narrow = useNarrow();
  const p = pOf(s);

  const ball = useMemo(() => lpPolygon(p, 1, [0, 0], 480), [p]);
  const b1 = useMemo(() => lpPolygon(1, 1, [0, 0], 4 * 30), []);
  const bInf = useMemo(() => lpPolygon(Infinity, 1, [0, 0], 4 * 30), []);
  const [c, C] = constants(p);

  const d = (a: Vec2, b: Vec2, q: number) => lp([a[0] - b[0], a[1] - b[1]], q);
  const duv = d(u, v, p);
  const du0 = lp(u, p);
  const d0v = lp(v, p);
  const triangleOk = duv <= du0 + d0v + 1e-9;
  const ratio = lp(u, 2) > 1e-9 ? lp(u, p) / lp(u, 2) : NaN;
  const mid: Vec2 = [0.5, 0.5];
  const midNorm = lp(mid, p);
  const convex = p >= 1;

  const reset = () => {
    setS(sOf(0.6));
    setU(U0);
    setV(V0);
    setRefs(true);
  };

  const R = 2.25;
  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Move $p$ and drag $\\vb{u}$ and $\\vb{v}$. Below $p = 1$ the ball is no longer convex and the triangle inequality can fail.' : 'Desliza $p$ y arrastra $\\vb{u}$ y $\\vb{v}$. Por debajo de $p = 1$ la bola deja de ser convexa y la desigualdad triangular puede fallar.'}
      controls={
        <>
          <Slider label="$p$" value={s} min={-1} max={S_MAX} step={0.01} onChange={setS} format={() => fmtP(p)} color={C_P} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {[0.5, 1, 2, 4, Infinity].map((q) => (
              <Button key={String(q)} onClick={() => setS(sOf(q))}>
                {`p = ${fmtP(q).replace(/\.00$/, '').replace(/\.50$/, '.5')}`}
              </Button>
            ))}
          </div>
          <Toggle label={en ? 'Reference $\\ell_1$ and $\\ell_\\infty$ balls' : 'Bolas de $\\ell_1$ y $\\ell_\\infty$ de referencia'} checked={refs} onChange={setRefs} />
        </>
      }
      readouts={
        <>
          <Readout label={`$d_{${texP(p)}}(\\vb{u}, \\vb{v}) = \\|\\vb{u} - \\vb{v}\\|_{${texP(p)}}$`} value={sci(duv)} emphasis />
          <Readout label="$d_1(\vb{u}, \vb{v})$" value={sci(d(u, v, 1))} />
          <Readout label="$d_2(\vb{u}, \vb{v})$" value={sci(d(u, v, 2))} />
          <Readout label="$d_\infty(\vb{u}, \vb{v})$" value={sci(d(u, v, Infinity))} />
          <Readout label={`$d_{${texP(p)}}(\\vb{u}, \\vb{0}) + d_{${texP(p)}}(\\vb{0}, \\vb{v})$`} value={sci(du0 + d0v)} />
          <Readout label={`$\\|\\vb{u}\\|_{${texP(p)}} / \\|\\vb{u}\\|_2$`} value={sci(ratio)} />
          <Readout label={en ? 'always in $[c, C]$' : 'siempre en $[c, C]$'} value={`[${sci(c)}, ${sci(C)}]`} />
          {!triangleOk ? (
            <Callout tone="warn">
              <RichText text={en ? `The triangle inequality fails: ${sci(duv)} > ${sci(du0)} + ${sci(d0v)}. For $p < 1$, $d_p$ is not a metric.` : `Falla la desigualdad triangular: ${sci(duv)} > ${sci(du0)} + ${sci(d0v)}. Con $p < 1$, $d_p$ no es una métrica.`} />
            </Callout>
          ) : !convex ? (
            <Callout tone="warn">
              <RichText text={en ? `The ball is not convex: the midpoint of $(1, 0)$ and $(0, 1)$ has $\\|\\cdot\\|_p = 2^{1/p - 1} = ${sci(midNorm)} > 1$. Place $\\vb{u}$ and $\\vb{v}$ at those points.` : `La bola no es convexa: el punto medio de $(1, 0)$ y $(0, 1)$ tiene $\\|\\cdot\\|_p = 2^{1/p - 1} = ${sci(midNorm)} > 1$. Coloca $\\vb{u}$ y $\\vb{v}$ en esos puntos.`} />
            </Callout>
          ) : (
            <Callout tone="good">
              <RichText text={en ? `For $p \\ge 1$ the ball is convex and $d_p$ satisfies the triangle inequality (Minkowski). Equivalence constants with $\\ell_2$ are $c = ${sci(c)}$ and $C = ${sci(C)}$.` : `Con $p \\ge 1$ la bola es convexa y $d_p$ cumple la desigualdad triangular (Minkowski). Las constantes de equivalencia con $\\ell_2$ son $c = ${sci(c)}$ y $C = ${sci(C)}$.`} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-R, R]} y={[-R, R]} height={narrow ? 340 : 460} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? 'ℓp unit ball in the plane with two draggable points' : 'Bola unidad de ℓp en el plano con dos puntos arrastrables'}>
        {refs && (
          <>
            <Poly points={bInf} fill="var(--viz-6)" fillOpacity={0} stroke="var(--viz-6)" width={1.25} dashed />
            <Poly points={b1} fill="var(--viz-7)" fillOpacity={0} stroke="var(--viz-7)" width={1.25} dashed />
          </>
        )}
        <Poly points={ball} fill={C_P} fillOpacity={0.14} stroke={C_P} width={2.25} />
        {/* bolas de ℓ2 inscrita y circunscrita */}
        <Parametric f={(t) => [Math.cos(t) / C, Math.sin(t) / C]} color="var(--ink-3)" width={1.25} dashed />
        {C > c + 1e-6 && <Parametric f={(t) => [Math.cos(t) / c, Math.sin(t) / c]} color="var(--ink-3)" width={1.25} dashed />}
        {!convex && (
          <>
            <Segment from={[1, 0]} to={[0, 1]} color={C_BAD} width={1.75} dashed />
            <PointMark at={mid} color={C_BAD} r={5} />
            <PlotText at={mid} offset={[10, -9]} anchor="start" style={{ fill: C_BAD }}>
              fuera de la bola
            </PlotText>
          </>
        )}
        <Segment from={u} to={v} color="var(--ink-2)" width={1.5} />
        <Segment from={[0, 0]} to={u} color={C_U} width={1} dashed opacity={0.6} />
        <Segment from={[0, 0]} to={v} color={C_V} width={1} dashed opacity={0.6} />
        <Draggable value={u} onChange={setU} color={C_U} r={7} label="\vb{u}" labelOffset={[10, 8]} name={en ? 'point u' : 'punto u'} snap={0.05} />
        <Draggable value={v} onChange={setV} color={C_V} r={7} label="\vb{v}" labelOffset={[10, -14]} name={en ? 'point v' : 'punto v'} snap={0.05} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? `$\\ell_{${texP(p)}}$ unit ball` : `bola unidad de $\\ell_{${texP(p)}}$`, color: C_P, kind: 'area' },
            { label: en ? '$\\ell_2$ balls of radii $1/C$ and $1/c$' : 'bolas de $\\ell_2$ de radios $1/C$ y $1/c$', color: 'var(--ink-3)', kind: 'dash' },
            ...(refs
              ? [
                  { label: '$\\ell_1$', color: 'var(--viz-7)', kind: 'dash' as const },
                  { label: '$\\ell_\\infty$', color: 'var(--viz-6)', kind: 'dash' as const },
                ]
              : []),
          ]}
        />
      </div>
    </Widget>
  );
}
