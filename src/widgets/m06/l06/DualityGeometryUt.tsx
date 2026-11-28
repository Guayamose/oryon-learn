import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Polygon,
  InfiniteLine,
  Segment,
  PointMark,
  Label,
  Segmented,
  Slider,
  Toggle,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  ROLE,
  useNarrow,
} from '@/widgets/kit';
import { buildUt, nf, type UtKey } from './lib';

/*
  Interactivo 1 de m06-l06: la dualidad en el plano (u, t).
  Pregunta: ¿qué es, geométricamente, la función dual, y cuándo coincide su máximo con el óptimo primal?
  El lector gira una recta soporte de pendiente −λ sobre el conjunto G = {(f₁(x), f₀(x))}. Su corte con el eje t
  es g(λ). Abajo, g(λ) es una curva cóncava que nunca pasa de p*. Con el conjunto no convexo, o sin punto
  estrictamente factible, la mejor recta deja un hueco: el gap de dualidad.
*/

const PROBLEMS: { value: UtKey; label: string; lam0: number }[] = [
  { value: 'convex', label: 'Convexo', lam0: 1 },
  { value: 'wells', label: 'No convexo', lam0: 2 },
  { value: 'slater', label: 'Sin Slater', lam0: 1 },
];

const STORY: Record<UtKey, string> = {
  convex: '$\\min x^2$ con $1 - x \\le 0$. $G$ es una parábola y $\\mathcal{A}$ es convexo: la recta soporte en $\\lambda^\\star = 2$ pasa por $(0, p^\\star)$.',
  wells: '$f_0(x) = x^2 - \\kappa\\,e^{-2x^2}$ con $1 - x \\le 0$. El pozo en $x = 0$ es infactible, pero $\\mathcal{A}$ deja de ser convexo y la dual lo «ve» a través de su envolvente.',
  slater: '$\\min e^{-x}$ con $x^2/y \\le 0$, $y > 0$. Es convexo, pero solo $x = 0$ es factible: no hay punto estrictamente factible y la única recta posible, vertical, no cuenta.',
};

export default function DualityGeometryUt({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const storyEn: Record<UtKey, string> = {
    convex: '$\\min x^2$ subject to $1 - x \\le 0$. $G$ is a parabola and $\\mathcal{A}$ is convex: the supporting line at $\\lambda^\\star = 2$ passes through $(0, p^\\star)$.',
    wells: '$f_0(x) = x^2 - \\kappa\\,e^{-2x^2}$ subject to $1 - x \\le 0$. The well at $x = 0$ is infeasible, but $\\mathcal{A}$ is no longer convex and the dual “sees” it through its hull.',
    slater: '$\\min e^{-x}$ subject to $x^2/y \\le 0$, $y > 0$. It is convex, but only $x = 0$ is feasible: there is no strictly feasible point and the only possible line, vertical, does not count.',
  };
  const [key, setKey] = useState<UtKey>('convex');
  const [kappa, setKappa] = useState(3.5);
  const [lam, setLam] = useState(1);
  const [showHull, setShowHull] = useState(true);
  const narrow = useNarrow();

  const m = useMemo(() => buildUt(key, kappa), [key, kappa]);
  const gv = m.g(lam);
  const touches = m.touch(lam);
  const gap = m.pStar - m.dStar;
  const [uA, uB] = m.view.u;
  const [tA, tB] = m.view.t;

  const region = useMemo(() => {
    if (m.quadrant) return [[0, 0], [10, 0], [10, 10], [0, 10]] as [number, number][];
    const b = m.boundary;
    return [[b[0][0], 100], ...b, [b[b.length - 1][0], 100]] as [number, number][];
  }, [m]);

  const gLo = Math.max(Math.min(...m.gCurve.map((p) => p[1])), -6);
  const gDom: [number, number] = [gLo - 0.35, Math.max(m.pStar, m.dStar) + 0.7];

  const choose = (k: UtKey) => {
    setKey(k);
    setLam(PROBLEMS.find((p) => p.value === k)!.lam0);
  };
  const reset = () => {
    setKappa(3.5);
    choose('convex');
  };

  const status =
    key === 'slater' ? (
      <Callout tone="warn">
        <RichText text={en ? `Convex but with a gap: $d^\\star = 0 < p^\\star = 1$. Every finite-slope line passes below $(0, 1)$ because $\\mathcal{A}$ approaches the origin. ${storyEn.slater}` : `Convexo pero con gap: $d^\\star = 0 < p^\\star = 1$. Toda recta de pendiente finita pasa por debajo de $(0, 1)$ porque $\\mathcal{A}$ se acerca al origen. ${STORY.slater}`} />
      </Callout>
    ) : gap < 5e-3 ? (
      <Callout tone="good">
        <RichText text={en ? `Strong duality: the line with $\\lambda^\\star = ${nf(m.lamStar, 2).replace('−', '-')}$ passes through $(0, p^\\star)$ and $d^\\star = p^\\star$. ${storyEn[key]}` : `Dualidad fuerte: la recta con $\\lambda^\\star = ${nf(m.lamStar, 2).replace('−', '-')}$ pasa por $(0, p^\\star)$ y $d^\\star = p^\\star$. ${STORY[key]}`} />
      </Callout>
    ) : (
      <Callout tone="warn">
        <RichText text={en ? `Gap $p^\\star - d^\\star = ${nf(gap, 2).replace('−', '-')}$: no supporting line passes through $(0, p^\\star)$; the convex hull of $\\mathcal{A}$ intersects the $t$ axis lower down. ${storyEn[key]}` : `Gap $p^\\star - d^\\star = ${nf(gap, 2).replace('−', '-')}$: ninguna recta soporte pasa por $(0, p^\\star)$; la envolvente convexa de $\\mathcal{A}$ corta el eje $t$ más abajo. ${STORY[key]}`} />
      </Callout>
    );

  return (
    <Widget
      onReset={reset}
      hint={en ? String.raw`Rotate the line with $\lambda$: its $t$-intercept is $g(\lambda)$. Find the highest line and compare with $p^\star$. Try “Nonconvex” and “Without Slater”.` : String.raw`Gira la recta con $\lambda$: su corte con el eje $t$ es $g(\lambda)$. Busca la recta más alta y compara con $p^\star$. Prueba «No convexo» y «Sin Slater».`}
      controls={
        <>
          <Segmented label={en ? 'Problem' : 'Problema'} value={key} options={PROBLEMS.map((p) => ({ value: p.value, label: en ? ({ convex: 'Convex', wells: 'Nonconvex', slater: 'Without Slater' } as Record<UtKey, string>)[p.value] : p.label }))} onChange={choose} />
          <Slider label={en ? String.raw`Line with slope $-\lambda$` : String.raw`Recta de pendiente $-\lambda$`} value={lam} min={0} max={m.lamMax} step={0.01} onChange={setLam} color="var(--viz-2)" />
          <Button variant="primary" onClick={() => setLam(m.lamStar)} disabled={key === 'slater'}>
            {en ? 'Best line' : 'Mejor recta'}
          </Button>
          {key === 'wells' && <Slider label={en ? String.raw`Well depth $\kappa$` : String.raw`Profundidad del pozo $\kappa$`} value={kappa} min={0} max={5} step={0.05} onChange={setKappa} />}
          {key !== 'slater' && <Toggle label={en ? String.raw`Convex hull of $\mathcal{A}$` : String.raw`Envolvente convexa de $\mathcal{A}$`} checked={showHull} onChange={setShowHull} color="var(--viz-5)" />}
        </>
      }
      readouts={
        <>
          <Readout label="$\lambda$" value={nf(lam, 2)} color="var(--viz-2)" />
          <Readout label={en ? String.raw`$g(\lambda)$ ($t$-intercept)` : String.raw`$g(\lambda)$ (corte con el eje $t$)`} value={nf(gv, 3)} color="var(--viz-2)" emphasis />
          <Readout label={en ? String.raw`$p^\star$ (primal optimum)` : String.raw`$p^\star$ (óptimo primal)`} value={nf(m.pStar, 3)} color="var(--viz-1)" />
          <Readout label="$d^\star = \max_\lambda g$" value={nf(m.dStar, 3)} color="var(--viz-3)" />
          <Readout label="gap $p^\star - d^\star$" value={nf(gap, 3)} color="var(--viz-5)" emphasis={gap > 5e-3} />
          {status}
        </>
      }
    >
      <Plot
        x={[uA, uB]}
        y={[tA, tB]}
        equal={false}
        height={narrow ? 300 : 380}
        grid={false}
        xLabel="u = f₁(x)"
        yLabel="t = f₀(x)"
        margin={{ left: 34, bottom: 30, top: 10, right: 10 }}
        ariaLabel={en ? 'Set G of pairs (f1(x), f0(x)), region A and supporting line of slope minus lambda' : 'Conjunto G de pares (f1(x), f0(x)), su región A y la recta soporte de pendiente menos lambda'}
      >
        <Polygon points={region} fill="var(--ink-3)" fillOpacity={0.13} />
        <Segment from={[0, tA]} to={[0, tB]} color="var(--ink-2)" width={1.5} />
        <Label text={en ? 'feasible' : 'factible'} at={[uA, tB]} offset={[8, 8]} color="var(--ink-3)" size={11} />
        <Label text={en ? 'infeasible' : 'infactible'} at={[uB, tB]} offset={narrow ? [-62, 26] : [-64, 8]} color="var(--ink-3)" size={11} />
        {showHull && !m.quadrant && <Curve points={m.hull} color="var(--viz-5)" width={2} dashed />}
        {m.quadrant ? <PointMark at={[0, 1]} color="var(--ink)" r={5} /> : <Curve points={m.pts} color="var(--ink)" width={2.5} />}
        {m.quadrant && <PointMark at={[0, 0]} color="var(--ink-3)" r={4} hollow />}
        <InfiniteLine point={[0, gv]} direction={[1, -lam]} color="var(--viz-2)" width={2.5} />
        {touches.map((p, i) => (
          <PointMark key={i} at={p} color="var(--viz-2)" r={5} hollow />
        ))}
        <Segment from={[0, m.dStar]} to={[0, m.pStar]} color="var(--viz-5)" width={gap > 5e-3 ? 6 : 1} opacity={gap > 5e-3 ? 0.9 : 0} />
        <PointMark at={[0, m.pStar]} color="var(--viz-1)" r={6} />
        <PointMark at={[0, m.dStar]} color="var(--viz-3)" r={5} hollow />
        <PointMark at={[0, gv]} color="var(--viz-2)" r={6.5} />
        <Label tex="p^\star" at={[0, m.pStar]} offset={[-30, -20]} color="var(--viz-1)" size={13} />
        <Label tex="g(\lambda)" at={[0, gv]} offset={Math.abs(m.pStar - gv) < 0.08 * (tB - tA) ? [-52, 12] : [12, 10]} color="var(--viz-2)" size={13} />
        {gap > 5e-3 && <Label tex="\text{gap}" at={[0, (m.pStar + m.dStar) / 2]} offset={[-42, -8]} color="var(--viz-5)" size={12} />}
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: '$G = \\{(f_1(x), f_0(x))\\}$', color: 'var(--ink)', kind: 'line' },
            { label: en ? 'supporting line, slope $-\\lambda$' : 'recta soporte, pendiente $-\\lambda$', color: 'var(--viz-2)', kind: 'line' },
            { label: en ? 'convex hull of $\\mathcal{A}$' : 'envolvente convexa de $\\mathcal{A}$', color: 'var(--viz-5)', kind: 'dash' },
            { label: '$p^\\star$', color: 'var(--viz-1)', kind: 'dot' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <div style={{ fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0.25rem 0 0.1rem 0.25rem' }}>
          <RichText text={en ? String.raw`The dual function $g(\lambda)$: concave and always below $p^\star$` : String.raw`La función dual $g(\lambda)$: cóncava y siempre por debajo de $p^\star$`} />
        </div>
        <Plot
          x={[0, m.lamMax]}
          y={gDom}
          equal={false}
          height={narrow ? 140 : 160}
          grid={false}
          axes={false}
          ticks={false}
          margin={{ left: 10, bottom: 6, top: 6, right: 10 }}
          ariaLabel={en ? 'Dual function g of lambda versus the primal optimum' : 'Función dual g de lambda frente al óptimo primal'}
        >
          <Segment from={[0, m.pStar]} to={[m.lamMax, m.pStar]} color="var(--viz-1)" width={1.5} dashed />
          <Curve points={m.gCurve} color="var(--viz-2)" width={2.5} />
          <PointMark at={[m.lamStar, m.dStar]} color="var(--viz-3)" r={5} hollow />
          <PointMark at={[lam, gv]} color="var(--viz-2)" r={6} />
          <Label tex="p^\star" at={[m.lamMax, m.pStar]} offset={[-24, -16]} color="var(--viz-1)" size={12} />
          <Label tex="\lambda" at={[m.lamMax, gDom[0]]} offset={[-14, -16]} color="var(--ink-3)" size={12} />
        </Plot>
      </div>
    </Widget>
  );
}
