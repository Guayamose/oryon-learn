import { useMemo, useState } from 'react';
import { Widget, Plot, Arrow, Draggable, Polygon, InfiniteLine, Segment, Curve, Segmented, Toggle, Readout, Callout, Legend, RichText, ControlGroup, num, useNarrow } from '@/widgets/kit';
import { conicHull2D, conePolygon, clipHalfPlane, bigBox, dot, unit, dir, DEG, PlotText, type P, type ConeKind } from './lib';

/*
  Interactivo 2 de m06-l02: el cono dual.
  Pregunta: ¿qué pasa con K* = {y : <y, x> >= 0 para todo x de K} cuando K se abre o se cierra?
  K es el cono generado por 2 a 4 vectores arrastrables; K* se calcula exactamente como intersección de semiplanos.
  Un punto de prueba y muestra los productos <y, g_i>: y está en K* si y solo si todos son no negativos.
*/

type Preset = 'narrow' | 'self' | 'wide';
const PRESETS: Record<Preset, P[]> = {
  narrow: [[2.6, 0.9], [1.7, 1.9], [2.3, 1.4], [2.1, 1.1]],
  self: [[2.4, 0], [0, 2.4], [1.2, 1.2], [0.6, 1.8]],
  wide: [[2.6, 0.4], [-1.7, 2.1], [0.4, 2.3], [-0.6, 1.7]],
};
// sin azul (K) ni naranja (K*) ni magenta (y), para no confundir los generadores con los conos
const GCOLORS = ['var(--viz-3)', 'var(--viz-7)', 'var(--viz-4)', 'var(--ink-2)'];
const GNAMES = ['\\vb{g}_1', '\\vb{g}_2', '\\vb{g}_3', '\\vb{g}_4'];

function dualKind(kind: ConeKind): ConeKind {
  switch (kind) {
    case 'origin':
      return 'plane';
    case 'ray':
      return 'halfplane';
    case 'wedge':
      return 'wedge';
    case 'line':
      return 'line';
    case 'halfplane':
      return 'ray';
    default:
      return 'origin';
  }
}
const KIND_TEXT: Record<ConeKind, string> = {
  origin: 'solo el origen',
  ray: 'un rayo',
  line: 'una recta',
  wedge: 'una cuña',
  halfplane: 'un semiplano',
  plane: 'todo el plano',
};

export default function DualCone({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<Preset>('narrow');
  const [gs, setGs] = useState<P[]>(PRESETS.narrow);
  const [k, setK] = useState<'2' | '3' | '4'>('2');
  const [y, setY] = useState<P>([0.9, 1.5]);
  const [polar, setPolar] = useState(false);
  const narrow = useNarrow();

  const n = Number(k);
  const G = gs.slice(0, n);
  const key = G.map((g) => g.join()).join('|');
  const cone = useMemo(() => conicHull2D(G), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const kPoly = conePolygon(cone);

  // K* = intersección de los semiplanos <y, g_i> >= 0, recortando una caja grande
  const dualPoly = useMemo(() => {
    let poly = bigBox(30);
    for (const g of G) poly = clipHalfPlane(poly, g, 0);
    return poly;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const dk = dualKind(cone.kind);
  const dualSpan = cone.kind === 'wedge' ? Math.PI - cone.span : cone.kind === 'ray' ? Math.PI : cone.kind === 'halfplane' ? 0 : 0;

  const prods = G.map((g) => dot(y, g));
  const yInDual = prods.every((p) => p >= -1e-9);
  const selfDual = cone.kind === 'wedge' && Math.abs(cone.span - Math.PI / 2) < 0.012;
  // en K = K*? (cuña de 90° cuyo dual es ella misma: coincide cuando sus bordes son perpendiculares a los del dual)
  const reset = () => {
    setPreset('narrow');
    setGs(PRESETS.narrow);
    setK('2');
    setY([0.9, 1.5]);
    setPolar(false);
  };
  const choose = (p: Preset) => {
    setPreset(p);
    setGs(PRESETS[p]);
  };
  const setG = (i: number, p: P) => setGs((prev) => prev.map((g, j) => (j === i ? [Math.max(-4, Math.min(4, p[0])), Math.max(-2.9, Math.min(2.9, p[1]))] : g)));

  const bnd = (poly: P[]): P[] => poly; // helper de lectura
  const polarPoly = dualPoly.map((p): P => [-p[0], -p[1]]);

  const desc = (kind: ConeKind, span: number) => (kind === 'wedge' ? `${en ? 'wedge of' : 'cuña de'} ${num(span * DEG, 0)}°` : en ? ({ origin: 'only the origin', ray: 'a ray', line: 'a line', wedge: 'a wedge', halfplane: 'a half-plane', plane: 'the whole plane' } as Record<ConeKind, string>)[kind] : KIND_TEXT[kind]);

  const message = (() => {
    if (en) {
      if (selfDual) return { tone: 'good' as const, text: 'A $90°$ wedge: $K^* = K$. This is a quadrant; self-duality also appears for the orthant, second-order cone and semidefinite cone.' };
      if (cone.kind === 'wedge') return { tone: 'info' as const, text: `$K$ opens ${num(cone.span * DEG, 0)}° and $K^\\ast$ opens ${num((Math.PI - cone.span) * DEG, 0)}°: the larger $K$ is, the smaller $K^*$ is. The two angles add to $180°$.` };
      if (cone.kind === 'ray') return { tone: 'info' as const, text: 'One ray: $K^*$ is the half-plane facing it.' };
      if (cone.kind === 'line') return { tone: 'info' as const, text: 'A subspace: $K^*$ is its orthogonal complement, another line.' };
      if (cone.kind === 'halfplane') return { tone: 'info' as const, text: 'A half-plane: $K^*$ is the ray perpendicular to its boundary.' };
      if (cone.kind === 'plane') return { tone: 'warn' as const, text: '$K$ is the whole plane (not pointed): $K^* = \\{\\vb{0}\\}$.' };
      return { tone: 'info' as const, text: 'No nonzero generators.' };
    }
    if (selfDual) return { tone: 'good' as const, text: 'Cuña de $90°$: $K^* = K$. Es el cuadrante, y la autodualidad es la que verás para el ortante, el cono de segundo orden y el semidefinido.' };
    if (cone.kind === 'wedge') return { tone: 'info' as const, text: `$K$ abre ${num(cone.span * DEG, 0)}° y $K^\\ast$ abre ${num((Math.PI - cone.span) * DEG, 0)}°: cuanto más grande es $K$, más pequeño es $K^*$. Los dos ángulos suman $180°$.` };
    if (cone.kind === 'ray') return { tone: 'info' as const, text: 'Un solo rayo: $K^*$ es el semiplano que mira hacia él.' };
    if (cone.kind === 'line') return { tone: 'info' as const, text: 'Un subespacio: $K^*$ es su complemento ortogonal, otra recta.' };
    if (cone.kind === 'halfplane') return { tone: 'info' as const, text: 'Un semiplano: $K^*$ es el rayo perpendicular a su borde.' };
    if (cone.kind === 'plane') return { tone: 'warn' as const, text: '$K$ es todo el plano (no es puntiagudo): $K^* = \\{\\vb{0}\\}$.' };
    return { tone: 'info' as const, text: 'Sin generadores no nulos.' };
  })();

  return (
    <Widget
      onReset={reset}
      hint={en ? String.raw`Drag the generators $\vb{g}_i$ (cone $K$ consists of their nonnegative combinations) and the test point $\vb{y}$.` : String.raw`Arrastra los generadores $\vb{g}_i$ (el cono $K$ es todo lo que generan con pesos no negativos) y el punto de prueba $\vb{y}$.`}
      controls={
        <>
          <Segmented<Preset>
            label={en ? 'Initial configuration' : 'Configuración inicial'}
            value={preset}
            options={[
              { value: 'narrow', label: en ? 'Narrow' : 'Estrecho' },
              { value: 'self', label: en ? 'Quadrant' : 'Cuadrante' },
              { value: 'wide', label: en ? 'Wide' : 'Ancho' },
            ]}
            onChange={choose}
          />
          <Segmented<'2' | '3' | '4'>
            label={en ? 'Generators' : 'Generadores'}
            value={k}
            options={[
              { value: '2', label: '2' },
              { value: '3', label: '3' },
              { value: '4', label: '4' },
            ]}
            onChange={setK}
          />
          <ControlGroup>
            <Toggle label={en ? 'Show polar cone $-K^*$' : 'Mostrar el cono polar $-K^*$'} checked={polar} onChange={setPolar} color="var(--ink-3)" />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? '$K$ is' : '$K$ es'} value={desc(cone.kind, cone.span)} />
          <Readout label={en ? '$K^*$ is' : '$K^*$ es'} value={desc(dk, dualSpan)} emphasis={selfDual} />
          {G.map((g, i) => (
            <Readout key={i} label={`$\\langle \\vb{y}, ${GNAMES[i]}\\rangle$`} value={num(prods[i], 2)} color={GCOLORS[i]} emphasis={prods[i] >= -1e-9} />
          ))}
          <Readout label="$\vb{y} \in K^*$" value={yInDual ? (en ? 'yes' : 'sí') : 'no'} emphasis={yInDual} />
          <Callout tone={message.tone}>
            <RichText text={message.text} />
          </Callout>
        </>
      }
    >
      <Plot x={[-4.5, 4.5]} y={[-3.2, 3.2]} height={narrow ? 340 : 430} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? 'A cone K generated by vectors and its dual cone K*' : 'Un cono K generado por vectores y su cono dual K*'}>
        {/* K* y su frontera */}
        <Polygon points={bnd(dualPoly)} fill="var(--viz-2)" fillOpacity={0.2} stroke="var(--viz-2)" width={1.75} />
        {polar && <Polygon points={polarPoly} fill="var(--ink-3)" fillOpacity={0.06} stroke="var(--ink-3)" width={1.25} />}
        {/* K */}
        {kPoly && <Polygon points={kPoly} fill="var(--viz-1)" fillOpacity={0.22} stroke="var(--viz-1)" width={1.75} />}
        {cone.kind === 'line' && <InfiniteLine point={[0, 0]} direction={dir(cone.a0)} color="var(--viz-1)" width={3.5} />}
        {cone.kind === 'ray' && <Segment from={[0, 0]} to={[dir(cone.a0)[0] * 30, dir(cone.a0)[1] * 30]} color="var(--viz-1)" width={3.5} />}
        {/* los semiplanos <y, g_i> = 0: rectas perpendiculares a cada generador */}
        {G.map((g, i) => (
          <InfiniteLine key={`h${i}`} point={[0, 0]} direction={[-g[1], g[0]]} color={GCOLORS[i]} width={1} dashed opacity={0.55} />
        ))}
        {G.map((g, i) => (
          <Arrow key={`a${i}`} to={g} color={GCOLORS[i]} width={2.5} />
        ))}
        {/* y y sus productos */}
        <Arrow to={y} color="var(--viz-5)" width={2.5} />
        {G.map((g, i) => {
          const u = unit(g);
          const t = dot(y, u);
          return <Curve key={`p${i}`} points={[y, [u[0] * t, u[1] * t]]} color={GCOLORS[i]} width={1.5} dashed opacity={0.8} />;
        })}
        {G.map((g, i) => (
          <Draggable key={`d${i}`} value={g} onChange={(p) => setG(i, p)} color={GCOLORS[i]} r={7} label={GNAMES[i]} labelOffset={[12, -14]} snap={0.05} name={`${en ? 'generator' : 'generador'} g${i + 1}`} />
        ))}
        <Draggable value={y} onChange={(p) => setY([Math.max(-4, Math.min(4, p[0])), Math.max(-2.9, Math.min(2.9, p[1]))])} color="var(--viz-5)" r={7} label="\vb{y}" labelOffset={[12, -14]} snap={0.05} name={en ? 'test point y' : 'punto de prueba y'} />
        <PlotText at={y} anchor={y[0] >= 0 ? 'end' : 'start'} offset={[y[0] >= 0 ? -14 : 14, 0]} style={{ fill: yInDual ? 'var(--ink)' : 'var(--viz-8)' }}>
          {yInDual ? 'y ∈ K*' : 'y ∉ K*'}
        </PlotText>
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'cone $K$ (generated by $\\vb{g}_i$)' : 'cono $K$ (generado por los $\\vb{g}_i$)', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'dual cone $K^*$' : 'cono dual $K^*$', color: 'var(--viz-2)', kind: 'area' },
            { label: en ? 'lines $\\langle\\vb{y},\\vb{g}_i\\rangle = 0$ (colored by $\\vb{g}_i$)' : 'rectas $\\langle\\vb{y},\\vb{g}_i\\rangle = 0$ (color de cada $\\vb{g}_i$)', color: 'var(--ink-3)', kind: 'dash' },
            { label: en ? 'test point $\\vb{y}$' : 'punto de prueba $\\vb{y}$', color: 'var(--viz-5)', kind: 'arrow' },
          ]}
        />
      </div>
    </Widget>
  );
}
