import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Polygon, InfiniteLine, Segment, PointMark, Select, Slider, Readout, Callout, Legend, RichText, ControlGroup, num, useNarrow } from '@/widgets/kit';
import { convexHull, isConvexPoly, polyDist, clipHalfPlane, bigBox, add, sub, mul, dot, norm, unit, q6, PlotText, type P } from './lib';

/*
  Interactivo 3 de m06-l02: separar dos convexos.
  Pregunta: ¿cuándo existe una recta que deja un conjunto a cada lado, y cómo se encuentra?
  Dos conjuntos arrastrables. Se calcula el par de puntos más cercanos de sus envolventes convexas y se traza la recta
  perpendicular por el punto medio. Si algún conjunto no es convexo (la «C»), se pueden construir configuraciones
  disjuntas que ninguna recta separa: el hiperplano desaparece aunque los conjuntos no se toquen.
*/

type ShapeKey = 'ellipse' | 'triangle' | 'square' | 'pentagon' | 'cshape' | 'lshape';
const SHAPES: Record<ShapeKey, { label: string; pts: P[] }> = {
  ellipse: { label: 'Elipse', pts: Array.from({ length: 64 }, (_, i): P => [q6(1.1 * Math.cos((2 * Math.PI * i) / 64)), q6(0.7 * Math.sin((2 * Math.PI * i) / 64))]) },
  triangle: { label: 'Triángulo', pts: [[-1, -0.8], [1.15, -0.5], [0.1, 1.05]] },
  square: { label: 'Cuadrado', pts: [[-0.85, -0.85], [0.85, -0.85], [0.85, 0.85], [-0.85, 0.85]] },
  pentagon: { label: 'Pentágono', pts: Array.from({ length: 5 }, (_, i): P => [q6(1.05 * Math.cos((2 * Math.PI * i) / 5 + Math.PI / 2)), q6(1.05 * Math.sin((2 * Math.PI * i) / 5 + Math.PI / 2))]) },
  cshape: {
    label: 'Letra C (no convexo)',
    pts: [
      ...Array.from({ length: 31 }, (_, i): P => {
        const t = ((40 + (280 * i) / 30) * Math.PI) / 180;
        return [q6(1.5 * Math.cos(t)), q6(1.5 * Math.sin(t))];
      }),
      ...Array.from({ length: 31 }, (_, i): P => {
        const t = ((320 - (280 * i) / 30) * Math.PI) / 180;
        return [q6(0.85 * Math.cos(t)), q6(0.85 * Math.sin(t))];
      }),
    ],
  },
  lshape: { label: 'Letra L (no convexo)', pts: [[-1.2, -1.2], [1.2, -1.2], [1.2, -0.4], [-0.4, -0.4], [-0.4, 1.2], [-1.2, 1.2]] },
};
const OPTIONS = (Object.keys(SHAPES) as ShapeKey[]).map((k) => ({ value: k, label: SHAPES[k].label }));

interface SetState {
  shape: ShapeKey;
  c: P;
  rot: number; // grados
  s: number;
}
const A0: SetState = { shape: 'ellipse', c: [-1.9, 0.5], rot: 25, s: 1 };
const B0: SetState = { shape: 'triangle', c: [1.9, -0.4], rot: 10, s: 1.1 };

function place(st: SetState): P[] {
  const t = (st.rot * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  return SHAPES[st.shape].pts.map((p): P => [q6(st.c[0] + st.s * (c * p[0] - s * p[1])), q6(st.c[1] + st.s * (s * p[0] + c * p[1]))]);
}

export default function SeparatingHyperplane({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const shapeNames: Record<ShapeKey, string> = { ellipse: 'Ellipse', triangle: 'Triangle', square: 'Square', pentagon: 'Pentagon', cshape: 'Letter C (nonconvex)', lshape: 'Letter L (nonconvex)' };
  const options = en ? OPTIONS.map((o) => ({ ...o, label: shapeNames[o.value] })) : OPTIONS;
  const [A, setA] = useState<SetState>(A0);
  const [B, setB] = useState<SetState>(B0);
  const narrow = useNarrow();

  const polyA = useMemo(() => place(A), [A]);
  const polyB = useMemo(() => place(B), [B]);
  const hullA = useMemo(() => convexHull(polyA), [polyA]);
  const hullB = useMemo(() => convexHull(polyB), [polyB]);
  const convA = isConvexPoly(polyA);
  const convB = isConvexPoly(polyB);

  const real = polyDist(polyA, polyB); // distancia entre los conjuntos tal cual son
  const hh = polyDist(hullA, hullB); // distancia entre sus envolventes convexas
  const separable = !hh.overlap;

  const w = separable ? sub(hh.a, hh.b) : [0, 0];
  const nw = norm(w as P);
  const n: P = separable ? (unit(w as P) as P) : [1, 0];
  const mid: P = separable ? mul(add(hh.a, hh.b), 0.5) : [0, 0];
  const cOff = dot(n, mid);
  // franja del margen: entre las rectas que pasan por b (en B) y por a (en A)
  const slab = useMemo(() => {
    if (!separable) return null;
    let poly = bigBox(30);
    poly = clipHalfPlane(poly, n, dot(n, hh.b));
    poly = clipHalfPlane(poly, mul(n, -1) as P, -dot(n, hh.a));
    return poly;
  }, [separable, hh.a[0], hh.a[1], hh.b[0], hh.b[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  // mediatriz del par más cercano de los conjuntos reales (para el caso disjunto no separable)
  const fakeN: P = !real.overlap && real.d > 1e-9 ? unit(sub(real.a, real.b)) : [1, 0];
  const fakeMid: P = mul(add(real.a, real.b), 0.5);

  const sidesOK = separable && polyA.every((p) => dot(n, p) >= cOff - 1e-9) && polyB.every((p) => dot(n, p) <= cOff + 1e-9);

  const status = (() => {
    if (en) {
      if (separable) return { tone: 'good' as const, text: `A separating hyperplane exists. Its normal follows the shortest segment between the convex hulls, and the margin is $${num(nw, 2)}$.` };
      if (real.overlap) return { tone: 'warn' as const, text: 'The sets overlap: no separating hyperplane exists. Their distance is 0 and there is no shortest segment to orient the line.' };
      return { tone: 'warn' as const, text: 'The sets **do not touch**, yet no line separates them: the convex hull of the nonconvex set intersects the other. The theorem fails because convexity is absent.' };
    }
    if (separable) return { tone: 'good' as const, text: `Hay hiperplano separador. Su normal es la dirección del segmento más corto entre las envolventes convexas, y el margen vale $${num(nw, 2)}$.` };
    if (real.overlap) return { tone: 'warn' as const, text: 'Los conjuntos se solapan: no hay hiperplano separador. La distancia es 0 y no queda un segmento más corto que oriente la recta.' };
    return { tone: 'warn' as const, text: 'Los conjuntos **no se tocan** y aun así ninguna recta los separa: la envolvente convexa del conjunto no convexo corta al otro. Falla el teorema porque falta la convexidad.' };
  })();

  const reset = () => {
    setA(A0);
    setB(B0);
  };
  const clampC = (p: P): P => [Math.max(-4.6, Math.min(4.6, p[0])), Math.max(-2.9, Math.min(2.9, p[1]))];

  return (
    <Widget
      onReset={reset}
      hint={en ? 'Drag the centers of $A$ and $B$. Set $B$ to “C” and place $A$ inside its opening: the sets are disjoint but cannot be separated.' : 'Arrastra los centros de $A$ y $B$. Pon la «C» en $B$ y mete $A$ en su hueco: disjuntos, pero sin separación posible.'}
      controls={
        <>
          <ControlGroup title={en ? 'Set $A$ (blue)' : 'Conjunto $A$ (azul)'}>
            <Select label={en ? 'Shape' : 'Forma'} value={A.shape} options={options} onChange={(shape) => setA({ ...A, shape })} />
            <Slider label={en ? 'Rotation' : 'Giro'} value={A.rot} min={0} max={360} step={1} onChange={(rot) => setA({ ...A, rot })} format={(v) => `${v.toFixed(0)}°`} />
            <Slider label={en ? 'Size' : 'Tamaño'} value={A.s} min={0.4} max={1.6} step={0.05} onChange={(s) => setA({ ...A, s })} />
          </ControlGroup>
          <ControlGroup title={en ? 'Set $B$ (orange)' : 'Conjunto $B$ (naranja)'}>
            <Select label={en ? 'Shape' : 'Forma'} value={B.shape} options={options} onChange={(shape) => setB({ ...B, shape })} />
            <Slider label={en ? 'Rotation' : 'Giro'} value={B.rot} min={0} max={360} step={1} onChange={(rot) => setB({ ...B, rot })} format={(v) => `${v.toFixed(0)}°`} />
            <Slider label={en ? 'Size' : 'Tamaño'} value={B.s} min={0.4} max={1.6} step={0.05} onChange={(s) => setB({ ...B, s })} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? '$A$ convex' : '$A$ convexo'} value={convA ? (en ? 'yes' : 'sí') : 'no'} />
          <Readout label={en ? '$B$ convex' : '$B$ convexo'} value={convB ? (en ? 'yes' : 'sí') : 'no'} />
          <Readout label={en ? String.raw`Distance $\operatorname{dist}(A, B)$` : String.raw`Distancia $\operatorname{dist}(A, B)$`} value={real.overlap ? (en ? '0 (overlap)' : '0 (solapan)') : num(real.d, 2)} />
          <Readout label={en ? 'Separating hyperplane?' : '¿Hay hiperplano separador?'} value={separable ? (en ? 'yes' : 'sí') : 'no'} emphasis={separable} />
          {separable && <Readout label={en ? String.raw`Unit normal $\vb{n}$` : String.raw`Normal unitaria $\vb{n}$`} value={`(${num(n[0], 2)}, ${num(n[1], 2)})`} />}
          {separable && <Readout label={en ? String.raw`Margin $\lVert\vb{a}^\ast - \vb{b}^\ast\rVert$` : String.raw`Margen $\lVert\vb{a}^\ast - \vb{b}^\ast\rVert$`} value={num(nw, 3)} />}
          {separable && <Readout label={en ? 'All points on their side' : 'Todos los puntos a su lado'} value={sidesOK ? (en ? 'yes' : 'sí') : 'no'} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <Plot x={[-5, 5]} y={[-3.2, 3.2]} height={narrow ? 340 : 430} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? 'Two sets in the plane, their closest points and the separating hyperplane' : 'Dos conjuntos del plano, el par de puntos más cercanos y el hiperplano separador'}>
        {slab && <Polygon points={slab} fill="var(--accent)" fillOpacity={0.09} stroke="none" width={0} />}
        {/* envolventes convexas de los no convexos */}
        {!convA && <Polygon points={hullA} fill="none" fillOpacity={0} stroke="var(--viz-1)" width={1.5} />}
        {!convB && <Polygon points={hullB} fill="none" fillOpacity={0} stroke="var(--viz-2)" width={1.5} />}
        <Polygon points={polyA} fill="var(--viz-1)" fillOpacity={0.35} stroke="var(--viz-1)" width={2} />
        <Polygon points={polyB} fill="var(--viz-2)" fillOpacity={0.35} stroke="var(--viz-2)" width={2} />
        {separable && (
          <>
            <InfiniteLine point={mid} direction={[-n[1], n[0]]} color="var(--ink)" width={2.5} />
            <InfiniteLine point={hh.a} direction={[-n[1], n[0]]} color="var(--viz-1)" width={1} dashed opacity={0.8} />
            <InfiniteLine point={hh.b} direction={[-n[1], n[0]]} color="var(--viz-2)" width={1} dashed opacity={0.8} />
            <Segment from={hh.a} to={hh.b} color="var(--ink-2)" width={2} />
            <PointMark at={hh.a} color="var(--viz-1)" r={5} />
            <PointMark at={hh.b} color="var(--viz-2)" r={5} />
            <PlotText at={add(mid, mul([-n[1], n[0]], 2.9) as P)} offset={[0, -14]} style={{ fill: 'var(--ink)' }}>
              {`⟨n, x⟩ = ${num(cOff, 2)}`}
            </PlotText>
          </>
        )}
        {!separable && !real.overlap && (
          <>
            <Segment from={real.a} to={real.b} color="var(--viz-8)" width={2} dashed />
            <InfiniteLine point={fakeMid} direction={[-fakeN[1], fakeN[0]]} color="var(--viz-8)" width={1.75} dashed opacity={0.85} />
            <PointMark at={real.a} color="var(--viz-1)" r={4} />
            <PointMark at={real.b} color="var(--viz-2)" r={4} />
          </>
        )}
        <Draggable value={A.c} onChange={(p) => setA({ ...A, c: clampC(p) })} color="var(--viz-1)" r={8} label="A" labelOffset={[14, -14]} snap={0.05} name={en ? 'center of A' : 'centro de A'} />
        <Draggable value={B.c} onChange={(p) => setB({ ...B, c: clampC(p) })} color="var(--viz-2)" r={8} label="B" labelOffset={[14, -14]} snap={0.05} name={en ? 'center of B' : 'centro de B'} />
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'separating hyperplane (through midpoint)' : 'hiperplano separador (por el punto medio)', color: 'var(--ink)', kind: 'line' },
            { label: en ? 'margin: band between supports' : 'margen: franja entre los dos apoyos', color: 'var(--accent)', kind: 'area' },
            { label: en ? 'line that fails (closest pair of sets)' : 'recta que fallaría (par más cercano de los conjuntos)', color: 'var(--viz-8)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
