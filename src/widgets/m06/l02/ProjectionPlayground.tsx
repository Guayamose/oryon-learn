import { useMemo, useState } from 'react';
import { Widget, Plot, Arrow, Draggable, Polygon, InfiniteLine, Segment, Curve, PointMark, Segmented, Toggle, Readout, Callout, Legend, RichText, ControlGroup, num, useNarrow } from '@/widgets/kit';
import { convexHull, projectPolygon, pointInPolygon, clipHalfPlane, bigBox, sub, dot, norm, q6, DEG, PlotText, projBox, projBall2, projL1, projSimplex, type P } from './lib';

/*
  Interactivo 5 de m06-l02: proyecciones sobre convexos.
  Pregunta: ¿qué punto de C está más cerca de x, y por qué el ángulo en ese punto es siempre obtuso?
  El lector arrastra x sobre cinco conjuntos (caja, bola l2, bola l1, símplex, politopo editable). Se dibuja la
  proyección p = Π_C(x), el círculo tangente, el hiperplano de apoyo de normal x - p y un punto de prueba z de C: el
  ángulo x-p-z nunca baja de 90° (desigualdad variacional). Con dos puntos se comprueba la no expansividad.
*/

type SetKey = 'box' | 'ball2' | 'ball1' | 'simplex' | 'poly';

const BOX_LO = [-1.6, -0.9];
const BOX_HI = [1.2, 1.3];
const BALL_R = 1.5;
const L1_R = 1.8;
const SIMPLEX_Z = 2;

// base ortonormal del plano {sum = z} de R³ y su centro
const C3 = [SIMPLEX_Z / 3, SIMPLEX_Z / 3, SIMPLEX_Z / 3];
const B1 = [1 / Math.SQRT2, -1 / Math.SQRT2, 0];
const B2 = [1 / Math.sqrt(6), 1 / Math.sqrt(6), -2 / Math.sqrt(6)];
const lift = (u: P): number[] => C3.map((c, i) => c + u[0] * B1[i] + u[1] * B2[i]);
const drop = (v: number[]): P => [q6(v.reduce((a, x, i) => a + (x - C3[i]) * B1[i], 0)), q6(v.reduce((a, x, i) => a + (x - C3[i]) * B2[i], 0))];
const SIMPLEX_V: P[] = [0, 1, 2].map((i) => drop([0, 1, 2].map((j) => (i === j ? SIMPLEX_Z : 0))));

const BOX_POLY: P[] = [[BOX_LO[0], BOX_LO[1]], [BOX_HI[0], BOX_LO[1]], [BOX_HI[0], BOX_HI[1]], [BOX_LO[0], BOX_HI[1]]];
const BALL_POLY: P[] = Array.from({ length: 96 }, (_, i): P => [q6(BALL_R * Math.cos((2 * Math.PI * i) / 96)), q6(BALL_R * Math.sin((2 * Math.PI * i) / 96))]);
const L1_POLY: P[] = [[L1_R, 0], [0, L1_R], [-L1_R, 0], [0, -L1_R]];
const POLY0: P[] = [[-1.4, -0.7], [0.3, -1.3], [1.5, -0.2], [1.0, 1.3], [-0.8, 1.1]];

const SETS: Record<SetKey, string> = {
  box: 'Caja',
  ball2: 'Bola $\\ell_2$',
  ball1: 'Bola $\\ell_1$',
  simplex: 'Símplex',
  poly: 'Politopo',
};

interface Proj {
  p: P;
  theta?: number;
  x3?: number[];
}

export default function ProjectionPlayground({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const setsEn: Record<SetKey, string> = { box: 'Box', ball2: 'Ball $\\ell_2$', ball1: 'Ball $\\ell_1$', simplex: 'Simplex', poly: 'Polytope' };
  const [set, setSet] = useState<SetKey>('ball1');
  const [x, setX] = useState<P>([2.4, 1.1]);
  const [y, setY] = useState<P>([-2.6, 1.5]);
  const [z, setZ] = useState<P>([0.2, -0.3]);
  const [two, setTwo] = useState(false);
  const [V, setV] = useState<P[]>(POLY0);
  const narrow = useNarrow();

  const hull = useMemo(() => convexHull(V), [V]);
  const shape: P[] = set === 'box' ? BOX_POLY : set === 'ball2' ? BALL_POLY : set === 'ball1' ? L1_POLY : set === 'simplex' ? SIMPLEX_V : hull;

  const project = (u: P): Proj => {
    switch (set) {
      case 'box': {
        const r = projBox(u, BOX_LO, BOX_HI);
        return { p: [r[0], r[1]] };
      }
      case 'ball2': {
        const r = projBall2(u, [0, 0], BALL_R);
        return { p: [r[0], r[1]] };
      }
      case 'ball1': {
        const { x: r, theta } = projL1(u, L1_R);
        return { p: [r[0], r[1]], theta };
      }
      case 'simplex': {
        const { x: r, theta } = projSimplex(lift(u), SIMPLEX_Z);
        return { p: drop(r), theta, x3: r };
      }
      default:
        return { p: projectPolygon(u, hull) };
    }
  };

  const px = project(x);
  const p = px.p;
  const zc = project(z).p; // el punto de prueba siempre vive en C
  const qy = project(y);
  const d = norm(sub(x, p));
  const inC = d < 1e-9;
  const n = sub(x, p);
  const angle = (() => {
    const a = n;
    const b = sub(zc, p);
    if (norm(a) < 1e-9 || norm(b) < 1e-9) return null;
    return (Math.acos(Math.max(-1, Math.min(1, dot(a, b) / (norm(a) * norm(b))))) * 180) / Math.PI;
  })();
  const half = useMemo(() => {
    if (norm(n) < 1e-9) return null;
    return clipHalfPlane(bigBox(30), [-n[0], -n[1]], -dot(n, p));
  }, [p[0], p[1], n[0], n[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const dXY = norm(sub(x, y));
  const dPQ = norm(sub(p, qy.p));
  const zeros = set === 'ball1' ? px.p.filter((c) => Math.abs(c) < 1e-9).length : 0;
  const circle = useMemo(() => Array.from({ length: 97 }, (_, i): P => [q6(x[0] + d * Math.cos((2 * Math.PI * i) / 96)), q6(x[1] + d * Math.sin((2 * Math.PI * i) / 96))]), [x[0], x[1], d]);

  const reset = () => {
    setX([2.4, 1.1]);
    setY([-2.6, 1.5]);
    setZ([0.2, -0.3]);
    setV(POLY0);
    setTwo(false);
  };
  const lim = (u: P): P => [Math.max(-4.3, Math.min(4.3, u[0])), Math.max(-3, Math.min(3, u[1]))];

  const msg = (() => {
    if (en) {
      if (inC) return { tone: 'info' as const, text: '$\\vb{x}$ is already in $C$: its projection is itself and there is no hyperplane to draw.' };
      if (two) return { tone: 'good' as const, text: `$\\lVert \\Pi(\\vb{x}) - \\Pi(\\vb{y})\\rVert = ${num(dPQ, 2)} \\le ${num(dXY, 2)} = \\lVert \\vb{x} - \\vb{y}\\rVert$: projection **never moves two points farther apart**.` };
      if (set === 'ball1') return { tone: 'info' as const, text: `Projection onto the $\\ell_1$ ball subtracts the same threshold $\\theta = ${num(px.theta ?? 0, 2)}$ from each $\\lvert x_i\\rvert$ and zeros coordinates with $\\lvert x_i\\rvert \\le \\theta$: opposite each vertex, $\\vb{p}$ falls exactly on an axis (**sparsity**). Zero coordinates: ${zeros}.` };
      if (set === 'simplex') return { tone: 'info' as const, text: `Computed in $\\mathbb{R}^3$: $x_i = \\max(v_i - \\theta, 0)$ with $\\theta = ${num(px.theta ?? 0, 2)}$, the unique threshold yielding a sum of ${SIMPLEX_Z}. The plane has sum ${SIMPLEX_Z} and the triangle is the simplex.` };
      return { tone: 'info' as const, text: 'The dashed line through $\\vb{p}$, perpendicular to $\\vb{x} - \\vb{p}$, leaves all of $C$ on one side: it is the supporting hyperplane.' };
    }
    if (inC) return { tone: 'info' as const, text: '$\\vb{x}$ ya está en $C$: su proyección es él mismo y no hay hiperplano que dibujar.' };
    if (two) return { tone: 'good' as const, text: `$\\lVert \\Pi(\\vb{x}) - \\Pi(\\vb{y})\\rVert = ${num(dPQ, 2)} \\le ${num(dXY, 2)} = \\lVert \\vb{x} - \\vb{y}\\rVert$: proyectar **nunca separa** dos puntos.` };
    if (set === 'ball1') return { tone: 'info' as const, text: `La proyección sobre la bola $\\ell_1$ resta un mismo umbral $\\theta = ${num(px.theta ?? 0, 2)}$ a cada $\\lvert x_i\\rvert$ y anula las coordenadas con $\\lvert x_i\\rvert \\le \\theta$: frente a cada vértice, $\\vb{p}$ cae exactamente en un eje (**dispersión**). Coordenadas nulas: ${zeros}.` };
    if (set === 'simplex') return { tone: 'info' as const, text: `Se calcula en $\\mathbb{R}^3$: $x_i = \\max(v_i - \\theta, 0)$ con $\\theta = ${num(px.theta ?? 0, 2)}$, el único umbral que hace sumar ${SIMPLEX_Z}. El plano es el de suma ${SIMPLEX_Z} y el triángulo, el símplex.` };
    return { tone: 'info' as const, text: 'La recta discontinua que pasa por $\\vb{p}$, perpendicular a $\\vb{x} - \\vb{p}$, deja a todo $C$ de un lado: es el hiperplano de apoyo.' };
  })();

  return (
    <Widget
      onReset={reset}
      hint={en ? String.raw`Drag $\vb{x}$. The green point $\vb{z}$ always stays inside $C$: try it anywhere and observe that the angle at $\vb{p}$ is never below $90°$.` : String.raw`Arrastra $\vb{x}$. El punto verde $\vb{z}$ se queda siempre dentro de $C$: pruébalo en cualquier sitio y mira que el ángulo en $\vb{p}$ no baja de $90°$.`}
      controls={
        <>
          <Segmented<SetKey>
            label={en ? 'Set $C$' : 'Conjunto $C$'}
            value={set}
            options={(Object.keys(SETS) as SetKey[]).map((k) => ({ value: k, label: en ? setsEn[k] : SETS[k] }))}
            onChange={setSet}
          />
          <ControlGroup>
            <Toggle label={en ? String.raw`Second point $\vb{y}$ (nonexpansiveness)` : String.raw`Segundo punto $\vb{y}$ (no expansividad)`} checked={two} onChange={setTwo} color="var(--viz-4)" />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="$\lVert\vb{x} - \Pi_C(\vb{x})\rVert = \operatorname{dist}(\vb{x}, C)$" value={num(d, 3)} />
          <Readout label="$\Pi_C(\vb{x})$" value={set === 'simplex' && px.x3 ? `(${px.x3.map((c) => num(c, 2)).join(', ')})` : `(${num(p[0], 2)}, ${num(p[1], 2)})`} />
          <Readout label={en ? String.raw`Angle $\vb{x}$-$\vb{p}$-$\vb{z}$` : String.raw`Ángulo $\vb{x}$-$\vb{p}$-$\vb{z}$`} value={angle === null ? (en ? 'undefined' : 'no definido') : `${num(angle, 1)}°`} emphasis={angle !== null && angle >= 90 - 1e-6} />
          {two && <Readout label={en ? String.raw`$\lVert\vb{x}-\vb{y}\rVert$ and $\lVert\Pi\vb{x} - \Pi\vb{y}\rVert$` : String.raw`$\lVert\vb{x}-\vb{y}\rVert$ y $\lVert\Pi\vb{x} - \Pi\vb{y}\rVert$`} value={`${num(dXY, 2)} ${en ? 'and' : 'y'} ${num(dPQ, 2)}`} />}
          {two && <Readout label={en ? 'Ratio' : 'Cociente'} value={dXY > 1e-9 ? num(dPQ / dXY, 3) : (en ? 'undefined' : 'no definido')} emphasis />}
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </>
      }
    >
      <Plot x={[-4.5, 4.5]} y={[-3.2, 3.2]} height={narrow ? 340 : 430} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? 'A point in the plane, a convex set and the projection of the point onto the set' : 'Un punto del plano, un conjunto convexo y la proyección del punto sobre el conjunto'}>
        {half && <Polygon points={half} fill="var(--accent)" fillOpacity={0.06} stroke="none" width={0} />}
        <Polygon points={shape} fill="var(--viz-1)" fillOpacity={0.24} stroke="var(--viz-1)" width={2} />
        {!inC && <Curve points={circle} color="var(--ink-3)" width={1.25} dashed opacity={0.7} />}
        {!inC && <InfiniteLine point={p} direction={[-n[1], n[0]]} color="var(--accent)" width={1.75} dashed />}
        {!inC && <Segment from={x} to={p} color="var(--viz-5)" width={2.5} />}
        {!inC && angle !== null && <Segment from={p} to={zc} color="var(--viz-6)" width={1.5} dashed />}
        {two && <Segment from={x} to={y} color="var(--ink-3)" width={1.5} dashed />}
        {two && <Segment from={p} to={qy.p} color="var(--viz-4)" width={3.5} />}
        {two && <Segment from={y} to={qy.p} color="var(--viz-4)" width={1.5} dashed opacity={0.7} />}
        {set === 'simplex' && SIMPLEX_V.map((v, i) => (
          <PlotText key={i} at={v} offset={[v[0] < 0 ? -16 : v[0] > 0.2 ? 16 : 0, v[1] < -0.5 ? 16 : -14]}>{`e${i + 1}`}</PlotText>
        ))}
        <PointMark at={p} color="var(--viz-5)" r={6} />
        <PlotText at={p} offset={[-14, 14]} style={{ fill: 'var(--ink)' }}>
          p
        </PlotText>
        {two && <PointMark at={qy.p} color="var(--viz-4)" r={5} />}
        {two && (
          <PlotText at={qy.p} offset={[-14, 14]} style={{ fill: 'var(--ink)' }}>
            q
          </PlotText>
        )}
        {set === 'poly' && V.map((v, i) => <Draggable key={`v${i}`} value={v} onChange={(u) => setV((prev) => prev.map((w, j) => (j === i ? lim(u) : w)))} color="var(--viz-1)" r={6} snap={0.05} name={`${en ? 'vertex' : 'vértice'} ${i + 1}`} />)}
        <Draggable value={zc} onChange={(u) => setZ(lim(u))} color="var(--viz-6)" r={6} label="\vb{z}" labelOffset={[12, 12]} snap={0.05} name={en ? 'test point z in C' : 'punto de prueba z en C'} constrain={(u) => project(u).p} />
        {two && <Draggable value={y} onChange={(u) => setY(lim(u))} color="var(--viz-4)" r={7} label="\vb{y}" labelOffset={[12, -14]} snap={0.05} name={en ? 'second point y' : 'segundo punto y'} />}
        <Draggable value={x} onChange={(u) => setX(lim(u))} color="var(--viz-8)" r={8} label="\vb{x}" labelOffset={[12, -14]} snap={0.05} name={en ? 'point x' : 'punto x'} />
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'set $C$' : 'conjunto $C$', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'segment $\\vb{x} \\to \\Pi_C(\\vb{x})$' : 'segmento $\\vb{x} \\to \\Pi_C(\\vb{x})$', color: 'var(--viz-5)', kind: 'line' },
            { label: en ? 'supporting hyperplane at $\\vb{p}$' : 'hiperplano de apoyo en $\\vb{p}$', color: 'var(--accent)', kind: 'dash' },
            { label: en ? 'test point $\\vb{z} \\in C$' : 'punto de prueba $\\vb{z} \\in C$', color: 'var(--viz-6)', kind: 'dot' },
            { label: en ? 'tangent circle of radius $\\operatorname{dist}(\\vb{x}, C)$' : 'círculo tangente de radio $\\operatorname{dist}(\\vb{x}, C)$', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
