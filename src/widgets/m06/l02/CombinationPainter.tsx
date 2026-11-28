import { useMemo, useState } from 'react';
import { Widget, Plot, Arrow, Draggable, Polygon, InfiniteLine, Segment, PointMark, Slider, Toggle, Button, Readout, Callout, Legend, RichText, ControlGroup, num, useNarrow } from '@/widgets/kit';
import { convexHull, conicHull2D, conePolygon, inCone2, pointInPolygon, closestOnSegment, cross, sub, dir, bigBox, PlotText, type P } from './lib';

/*
  Interactivo 1 de m06-l02: pintor de combinaciones.
  Pregunta: ¿qué conjunto barren los puntos Σ θ_i x_i según qué se exija a los pesos?
  Sin exigir nada hay un subespacio; con Σθ = 1, la envolvente afín; con θ >= 0, el cono; con las dos cosas, la envolvente
  convexa. Los puntos x_i se arrastran y los pesos se mueven con deslizadores: cada definición se entiende por contraste.
*/

const COLORS = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-4)'];
const NAMES = ['\\vb{x}_1', '\\vb{x}_2', '\\vb{x}_3', '\\vb{x}_4'];
const INIT: P[] = [
  [1.6, 0.3],
  [2.6, 1.9],
  [0.5, 1.9],
  [-1.2, 0.9],
];
const W0 = [0.3, 0.5, 0.2, 0.0];

const onSeg = (p: P, a: P, b: P) => {
  const c = closestOnSegment(p, a, b);
  return Math.hypot(p[0] - c[0], p[1] - c[1]) < 0.012;
};

export default function CombinationPainter({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [pts, setPts] = useState<P[]>(INIT);
  const [k, setK] = useState(3);
  const [w, setW] = useState<number[]>(W0);
  const [showAff, setShowAff] = useState(true);
  const [showCone, setShowCone] = useState(true);
  const [showHull, setShowHull] = useState(true);
  const narrow = useNarrow();

  const X = pts.slice(0, k);
  const th = w.slice(0, k);
  const S = th.reduce((a, b) => a + b, 0);
  const P0: P = X.reduce<P>((acc, x, i) => [acc[0] + th[i] * x[0], acc[1] + th[i] * x[1]], [0, 0]);

  const hull = useMemo(() => convexHull(X), [X.map((p) => p.join()).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const cone = useMemo(() => conicHull2D(X), [X.map((p) => p.join()).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const conePoly = conePolygon(cone);

  // envolvente afín: punto, recta o todo el plano
  const affine = useMemo(() => {
    const d = X.slice(1).map((x) => sub(x, X[0]));
    const big = d.find((v) => Math.hypot(v[0], v[1]) > 1e-9);
    if (!big) return { kind: 'point' as const, dir: [1, 0] as P };
    const plane = d.some((v) => Math.abs(cross(big, v)) > 1e-9 * Math.hypot(...big) * Math.hypot(v[0], v[1]) + 1e-12);
    return plane ? { kind: 'plane' as const, dir: big } : { kind: 'line' as const, dir: big };
  }, [X.map((p) => p.join()).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  const nonneg = th.every((t) => t >= -1e-9);
  const sumOne = Math.abs(S - 1) < 0.006;
  const kind = nonneg && sumOne ? 'convexa' : sumOne ? 'afín' : nonneg ? 'cónica' : 'lineal';

  const inHull = hull.length >= 3 ? pointInPolygon(P0, hull) || hull.some((_, i) => onSeg(P0, hull[i], hull[(i + 1) % hull.length])) : hull.length === 2 ? onSeg(P0, hull[0], hull[1]) : hull.length === 1 && Math.hypot(P0[0] - hull[0][0], P0[1] - hull[0][1]) < 0.012;
  const inCn = inCone2(cone, P0, 1e-6);
  const inAff = affine.kind === 'plane' ? true : affine.kind === 'line' ? Math.abs(cross(affine.dir, sub(P0, X[0]))) < 0.012 * Math.hypot(...affine.dir) : Math.hypot(P0[0] - X[0][0], P0[1] - X[0][1]) < 0.012;

  const setPt = (i: number, p: P) => setPts((prev) => prev.map((q, j) => (j === i ? [Math.max(-4.2, Math.min(4.2, p[0])), Math.max(-2.9, Math.min(2.9, p[1]))] : q)));
  const setWi = (i: number, v: number) => setW((prev) => prev.map((x, j) => (j === i ? v : x)));
  const reset = () => {
    setPts(INIT);
    setK(3);
    setW(W0);
    setShowAff(true);
    setShowCone(true);
    setShowHull(true);
  };
  const normalize = () => {
    if (Math.abs(S) < 1e-6) return;
    // redondea a centésimas y asigna el resto del redondeo al peso mayor, para que la suma sea exactamente 1
    setW((prev) => {
      const r = prev.map((x, j) => (j < k ? Math.round((x / S) * 100) / 100 : x));
      const rest = 1 - r.slice(0, k).reduce((a, b) => a + b, 0);
      let big = 0;
      for (let j = 1; j < k; j++) if (Math.abs(r[j]) > Math.abs(r[big])) big = j;
      r[big] = Math.round((r[big] + rest) * 100) / 100;
      return r;
    });
  };

  const where: string[] = [];
  if (inHull) where.push('convexa');
  if (inCn) where.push('cono');
  if (inAff) where.push('afín');
  const message = (() => {
    if (en) {
      if (kind === 'convexa') return { tone: 'good' as const, text: '$\\sum\\theta_i = 1$ and all $\\theta_i \\ge 0$: a **convex combination**. $\\vb{p}$ is inside the convex hull by construction.' };
      if (kind === 'afín') return { tone: 'warn' as const, text: '$\\sum\\theta_i = 1$ but some $\\theta_i < 0$: an **affine combination** outside the convex hull, following the line or plane of the points.' };
      if (kind === 'cónica') return { tone: 'info' as const, text: 'All $\\theta_i \\ge 0$ but $\\sum\\theta_i \\ne 1$: a **conic combination**. Rescaling $\\vb{p}$ by $1/\\sum\\theta_i$ returns it to the convex hull.' };
      return { tone: 'warn' as const, text: 'Unrestricted weights: a **linear combination**. With $\\sum\\theta_i \\neq 1$ and a negative weight it is neither affine nor conic.' };
    }
    if (kind === 'convexa') return { tone: 'good' as const, text: '$\\sum\\theta_i = 1$ y todos $\\theta_i \\ge 0$: **combinación convexa**. $\\vb{p}$ está dentro de la envolvente convexa, por construcción.' };
    if (kind === 'afín') return { tone: 'warn' as const, text: '$\\sum\\theta_i = 1$ pero algún $\\theta_i < 0$: combinación **afín** que se sale de la envolvente convexa, siguiendo la recta o el plano de los puntos.' };
    if (kind === 'cónica') return { tone: 'info' as const, text: 'Todos $\\theta_i \\ge 0$ pero $\\sum\\theta_i \\ne 1$: combinación **cónica**. Reescalar $\\vb{p}$ por $1/\\sum\\theta_i$ la devuelve a la envolvente convexa.' };
    return { tone: 'warn' as const, text: 'Pesos sin restricción: combinación **lineal**. Con $\\sum\\theta_i \\neq 1$ y algún signo negativo no es ni afín ni cónica.' };
  })();

  const colorP = kind === 'convexa' ? 'var(--viz-6)' : 'var(--viz-5)';

  return (
    <Widget
      onReset={reset}
      hint={en ? String.raw`Drag the points $\vb{x}_i$ and adjust the weights $\theta_i$. Set $\theta_3 = -0.3$ and see which properties no longer hold.` : String.raw`Arrastra los puntos $\vb{x}_i$ y mueve los pesos $\theta_i$. Pon $\theta_3 = -0.3$ y fíjate en lo que deja de cumplirse.`}
      controls={
        <>
          {/* el título de ControlGroup se pasa a mayúsculas: sin fórmulas (θ_i se leería Θ_I) */}
          <ControlGroup title={en ? 'Combination weights' : 'Pesos de la combinación'}>
            {X.map((_, i) => (
              <Slider key={i} label={`$\\theta_${i + 1}$`} value={w[i]} min={-1} max={2} step={0.05} onChange={(v) => setWi(i, v)} color={COLORS[i]} />
            ))}
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button onClick={normalize}>{en ? 'Normalize (Σ = 1)' : 'Normalizar (Σ = 1)'}</Button>
              <Button onClick={() => setK(Math.min(4, k + 1))} disabled={k >= 4}>
                {en ? 'Add point' : 'Añadir punto'}
              </Button>
              <Button onClick={() => setK(Math.max(2, k - 1))} disabled={k <= 2}>
                {en ? 'Remove point' : 'Quitar punto'}
              </Button>
            </div>
          </ControlGroup>
          <ControlGroup title={en ? 'Sets to display' : 'Qué conjuntos mostrar'}>
            <Toggle label={en ? 'Affine hull' : 'Envolvente afín'} checked={showAff} onChange={setShowAff} color="var(--viz-6)" />
            <Toggle label={en ? 'Conic hull' : 'Envolvente cónica'} checked={showCone} onChange={setShowCone} color="var(--viz-4)" />
            <Toggle label={en ? 'Convex hull' : 'Envolvente convexa'} checked={showHull} onChange={setShowHull} color="var(--viz-1)" />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="$\sum_i \theta_i$" value={num(S, 2)} emphasis={sumOne} />
          <Readout label="$\min_i \theta_i$" value={num(Math.min(...th), 2)} emphasis={nonneg} />
          <Readout label={en ? 'Combination' : 'Combinación'} value={en ? ({ convexa: 'convex', afín: 'affine', cónica: 'conic', lineal: 'linear' } as Record<string, string>)[kind] : kind} />
          <Readout label={en ? String.raw`$\vb{p}$ belongs to` : String.raw`$\vb{p}$ está en`} value={where.length ? (en ? where.map((w) => ({ convexa: 'convex hull', cono: 'cone', afín: 'affine hull' } as Record<string, string>)[w]).join(' · ') : where.join(' · ')) : (en ? 'none' : 'ninguno')} />
          <Readout label="$\vb{p}$" value={`(${num(P0[0], 2)}, ${num(P0[1], 2)})`} />
          <Callout tone={message.tone}>
            <RichText text={message.text} />
          </Callout>
        </>
      }
    >
      <Plot x={[-4.5, 4.5]} y={[-3.2, 3.2]} height={narrow ? 340 : 430} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? 'Points in the plane and their affine, conic and convex hulls' : 'Puntos del plano, su envolvente afín, su envolvente cónica y su envolvente convexa'}>
        {showAff && affine.kind === 'plane' && <Polygon points={bigBox(30)} fill="var(--viz-6)" fillOpacity={0.07} stroke="none" width={0} />}
        {showAff && affine.kind === 'line' && <InfiniteLine point={X[0]} direction={affine.dir} color="var(--viz-6)" width={3} opacity={0.7} />}
        {showCone && conePoly && <Polygon points={conePoly} fill="var(--viz-4)" fillOpacity={0.16} stroke="none" width={0} />}
        {showCone && (cone.kind === 'wedge' || cone.kind === 'ray') && (
          <>
            <InfiniteLine point={[0, 0]} direction={dir(cone.a0)} color="var(--viz-4)" width={1.5} dashed opacity={0.8} />
            {cone.kind === 'wedge' && <InfiniteLine point={[0, 0]} direction={dir(cone.a0 + cone.span)} color="var(--viz-4)" width={1.5} dashed opacity={0.8} />}
          </>
        )}
        {showCone && cone.kind === 'line' && <InfiniteLine point={[0, 0]} direction={dir(cone.a0)} color="var(--viz-4)" width={3} opacity={0.7} />}
        {showHull && hull.length >= 3 && <Polygon points={hull} fill="var(--viz-1)" fillOpacity={0.3} stroke="var(--viz-1)" width={2} />}
        {showHull && hull.length === 2 && <Segment from={hull[0]} to={hull[1]} color="var(--viz-1)" width={4} opacity={0.85} />}
        {/* origen */}
        <PointMark at={[0, 0]} color="var(--ink-2)" r={4} />
        <PlotText at={[0, 0]} offset={[-11, 11]}>
          0
        </PlotText>
        {/* contribución de cada peso: flechas del origen a θ_i x_i, apiladas */}
        {X.map((x, i) => {
          const from: P = X.slice(0, i).reduce<P>((acc, y, j) => [acc[0] + th[j] * y[0], acc[1] + th[j] * y[1]], [0, 0]);
          const to: P = [from[0] + th[i] * x[0], from[1] + th[i] * x[1]];
          return <Arrow key={`c${i}`} from={from} to={to} color={COLORS[i]} width={2} opacity={0.7} headSize={7} />;
        })}
        <Arrow to={P0} color={colorP} width={3} />
        <PointMark at={P0} color={colorP} r={6} />
        <PlotText at={P0} offset={[14, -12]} style={{ fill: 'var(--ink)' }}>
          p
        </PlotText>
        {X.map((x, i) => (
          <Draggable key={`d${i}`} value={x} onChange={(p) => setPt(i, p)} color={COLORS[i]} r={7} label={NAMES[i]} labelOffset={[12, -14]} snap={0.05} name={`${en ? 'point' : 'punto'} x${i + 1}`} />
        ))}
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'convex hull ($\\sum\\theta_i = 1$, $\\theta_i \\ge 0$)' : 'envolvente convexa ($\\sum\\theta_i = 1$, $\\theta_i \\ge 0$)', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'cone ($\\theta_i \\ge 0$)' : 'cono ($\\theta_i \\ge 0$)', color: 'var(--viz-4)', kind: 'area' },
            { label: en ? 'affine hull ($\\sum\\theta_i = 1$)' : 'envolvente afín ($\\sum\\theta_i = 1$)', color: 'var(--viz-6)', kind: 'area' },
            { label: en ? '$\\vb{p}$ and its contributions $\\theta_i\\vb{x}_i$' : '$\\vb{p}$ y sus aportes $\\theta_i\\vb{x}_i$', color: colorP, kind: 'arrow' },
          ]}
        />
      </div>
    </Widget>
  );
}
