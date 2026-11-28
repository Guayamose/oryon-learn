import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Curve, Polygon, Segment, Slider, Toggle, Button, Readout, Legend, RichText, usePlot, rng, clamp, type Vec2 } from '@/widgets/kit';
import { panelTitle, fx, useNarrow, PlotText } from './lib';

/*
  Interactivo 5 de m04-l10: Box-Muller en coordenadas polares.
  Pregunta: ¿por qué (√(−2 ln U₁) cos 2πU₂, √(−2 ln U₁) sen 2πU₂) son dos normales independientes?
  Se arrastra un cuadradito de área (2h)² en el cuadrado (u₁, u₂). Primero se convierte en un rectángulo en (r, θ),
  después en un sector curvo del plano. Su área cambia por el factor |det J| de cada paso, y la densidad cambia por el
  factor inverso: densidad × área, la masa del cuadradito, no se mueve. Los puntos muestran el reparto de masa.
*/

const RMAX = 3.8;
const TAU = 2 * Math.PI;
const toPolar = (u1: number, u2: number): Vec2 => [Math.sqrt(-2 * Math.log(u1)), TAU * u2];
const toXY = ([r, t]: Vec2): Vec2 => [r * Math.cos(t), r * Math.sin(t)];
const U1_OF_R = (r: number) => Math.exp(-0.5 * r * r);

const area = (pts: Vec2[]) => {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
};

/** Puntos pequeños en un solo grupo SVG (mucho más ligero que un PointMark por punto). */
function Dots({ pts, colors, r = 1.9, opacity = 0.7 }: { pts: Vec2[]; colors: string[]; r?: number; opacity?: number }) {
  const { sx, sy } = usePlot();
  return (
    <g opacity={opacity}>
      {pts.map((p, i) => (
        <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={colors[i] === 'var(--viz-2)' ? r + 1.2 : r} fill={colors[i]} />
      ))}
    </g>
  );
}

export default function BoxMullerPolar({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [c, setC] = useState<Vec2>([0.3, 0.35]);
  const [h, setH] = useState(0.05);
  const [count, setCount] = useState(600);
  const [seed, setSeed] = useState(3);
  const [guides, setGuides] = useState(true);
  const narrow = useNarrow();

  const cx = clamp(c[0], h + 0.004, 1 - h);
  const cy = clamp(c[1], h, 1 - h);

  const uPts = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: count }, () => [Math.max(1e-4, r.uniform()), r.uniform()] as Vec2);
  }, [count, seed]);
  const inside = (u: Vec2) => Math.abs(u[0] - cx) <= h && Math.abs(u[1] - cy) <= h;
  const cols = uPts.map((u) => (inside(u) ? 'var(--viz-2)' : 'var(--viz-1)'));
  const pB = uPts.map((u) => toPolar(u[0], u[1]));
  const pC = pB.map(toXY);

  // borde del cuadradito en cada espacio
  const edge: Vec2[] = [];
  const N = 24;
  for (let k = 0; k < N; k++) edge.push([cx - h + (2 * h * k) / N, cy - h]);
  for (let k = 0; k < N; k++) edge.push([cx + h, cy - h + (2 * h * k) / N]);
  for (let k = 0; k < N; k++) edge.push([cx + h - (2 * h * k) / N, cy + h]);
  for (let k = 0; k < N; k++) edge.push([cx - h, cy + h - (2 * h * k) / N]);
  const eB = edge.map((u) => toPolar(u[0], u[1]));
  const eC = eB.map(toXY);
  const aA = (2 * h) ** 2;
  const aB = area(eB);
  const aC = area(eC);

  const [r0] = toPolar(cx, cy);
  const det1 = TAU / (r0 * cx); // |∂(r, θ)/∂(u₁, u₂)| = 2π / (r u₁)
  const det2 = r0; // |∂(x, y)/∂(r, θ)| = r
  const pRT = (r0 * Math.exp(-0.5 * r0 * r0)) / TAU;
  const pXY = Math.exp(-0.5 * r0 * r0) / TAU;
  const ring = [1, 2, 3];
  const margin = { left: 28, right: 8, top: 8, bottom: 22 };
  const ph = narrow ? 300 : 232;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setC([0.3, 0.35]);
        setH(0.05);
        setCount(600);
        setSeed(3);
        setGuides(true);
      }}
      hint={en ? "Drag the orange square around the square on the left. Its area stretches at each step, but the mass it encloses (density times area) is the same in all three spaces." : "Arrastra el cuadradito naranja por el cuadrado de la izquierda. Su área se estira en cada paso, pero la masa que encierra (densidad por área) es la misma en los tres espacios."}
      controls={
        <>
          <Slider label={en ? "Small square size: half-side $h$" : "Tamaño del cuadradito: semilado $h$"} value={h} min={0.02} max={0.15} step={0.005} onChange={setH} />
          <Slider label={en ? "Points $(U_1, U_2)$" : "Puntos $(U_1, U_2)$"} value={count} min={100} max={1500} step={50} onChange={setCount} format={(v) => String(v)} />
          <Toggle label={en ? "Show circles and rays" : "Mostrar círculos y rayos"} checked={guides} onChange={setGuides} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "Another batch of points" : "Otra tanda de puntos"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Areas: square → $(r, \\theta)$ → plane" : "Áreas: cuadrado → $(r, \\theta)$ → plano"} value={`${fx(aA, 4)} → ${fx(aB, 4)} → ${fx(aC, 4)}`} />
          <Readout label={en ? "$\\abs{\\det J_1} = 2\\pi/(r u_1)$ and $\\abs{\\det J_2} = r$" : "$\\abs{\\det J_1} = 2\\pi/(r u_1)$ y $\\abs{\\det J_2} = r$"} value={`${fx(det1, 2)} ${en ? "and" : "y"} ${fx(det2, 3)}`} />
          <Readout label={en ? "Area ratio (measured) versus $\\abs{\\det J_1}\\abs{\\det J_2} = 2\\pi e^{r^2/2}$" : "Cociente de áreas (medido) frente a $\\abs{\\det J_1}\\abs{\\det J_2} = 2\\pi e^{r^2/2}$"} value={`${fx(aC / aA, 1)} ${en ? "versus" : "frente a"} ${fx(det1 * det2, 1)}`} emphasis />
          <Readout label={en ? "Density × area in each space" : "Densidad × área en cada espacio"} value={`${fx(aA, 4)}, ${fx(pRT * aB, 4)}, ${fx(pXY * aC, 4)}`} />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap: '0.5rem 0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}><RichText text={en ? "1. Square $(u_1, u_2)$: density 1" : "1. Cuadrado $(u_1, u_2)$: densidad 1"} /></div>
          <Plot x={[0, 1]} y={[0, 1]} equal={false} height={ph} grid={false} margin={margin} xStep={0.5} yStep={0.5} ariaLabel={en ? "Unit square with small square" : "Cuadrado unidad con el cuadradito"}>
            {guides && ring.map((r, i) => <Segment key={r} from={[U1_OF_R(r), 0]} to={[U1_OF_R(r), 1]} color={`var(--viz-${[4, 6, 7][i]})`} width={1.25} dashed />)}
            {guides && [0.25, 0.5, 0.75].map((u) => <Segment key={u} from={[0, u]} to={[1, u]} color="var(--ink-3)" width={1} dashed opacity={0.6} />)}
            <Dots pts={uPts} colors={cols} />
            <Polygon points={edge} fill="var(--viz-2)" fillOpacity={0.4} stroke="var(--viz-2)" width={2} />
            <Draggable value={[cx, cy]} onChange={(p) => setC([clamp(p[0], h + 0.004, 1 - h), clamp(p[1], h, 1 - h)])} color="var(--viz-2)" r={6.5} name={en ? "center of the small square" : "centro del cuadradito"} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}><RichText text={en ? "2. Radius and angle: $r = \\sqrt{-2\\ln u_1}$, $\\theta = 2\\pi u_2$" : "2. Radio y ángulo: $r = \\sqrt{-2\\ln u_1}$, $\\theta = 2\\pi u_2$"} /></div>
          <Plot x={[0, RMAX]} y={[0, TAU]} equal={false} height={ph} grid={false} margin={margin} xStep={1} yStep={100} ariaLabel={en ? "Radius-angle plane" : "Plano de radio y ángulo"}>
            {[['π', Math.PI], ['2π', TAU]].map(([t, v]) => <PlotText key={t as string} at={[0.02, v as number]} anchor="start" offset={[0, t === '2π' ? 9 : -8]} style={{ fontWeight: 400, fontSize: 11 }}>{t as string}</PlotText>)}
            {guides && ring.map((r, i) => <Segment key={r} from={[r, 0]} to={[r, TAU]} color={`var(--viz-${[4, 6, 7][i]})`} width={1.25} dashed />)}
            {guides && [0.25, 0.5, 0.75].map((u) => <Segment key={u} from={[0, TAU * u]} to={[RMAX, TAU * u]} color="var(--ink-3)" width={1} dashed opacity={0.6} />)}
            <Dots pts={pB} colors={cols} />
            <Polygon points={eB} fill="var(--viz-2)" fillOpacity={0.4} stroke="var(--viz-2)" width={2} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}><RichText text={en ? "3. Plane $(z_1, z_2) = (r\\cos\\theta, r\\sin\\theta)$" : "3. Plano $(z_1, z_2) = (r\\cos\\theta, r\\sin\\theta)$"} /></div>
          <Plot x={[-3.6, 3.6]} y={[-3.6, 3.6]} height={ph} grid={false} margin={margin} xStep={1} yStep={1} ariaLabel={en ? "Plane of the two normals" : "Plano de las dos normales"}>
            {guides && ring.map((r, i) => <Curve key={r} points={Array.from({ length: 73 }, (_, k) => [r * Math.cos((TAU * k) / 72), r * Math.sin((TAU * k) / 72)] as Vec2)} color={`var(--viz-${[4, 6, 7][i]})`} width={1.25} dashed />)}
            {guides && [0.25, 0.5, 0.75, 1].map((u) => <Segment key={u} from={[0, 0]} to={[3.6 * Math.cos(TAU * u), 3.6 * Math.sin(TAU * u)]} color="var(--ink-3)" width={1} dashed opacity={0.6} />)}
            <Dots pts={pC} colors={cols} />
            <Polygon points={eC} fill="var(--viz-2)" fillOpacity={0.4} stroke="var(--viz-2)" width={2} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: (en ? "small square and points falling inside it" : 'cuadradito y los puntos que caen en él'), color: 'var(--viz-2)', kind: 'area' },
            { label: '$r = 1$', color: 'var(--viz-4)', kind: 'dash' },
            { label: '$r = 2$', color: 'var(--viz-6)', kind: 'dash' },
            { label: (en ? "$r = 3$ (circles: level sets of $u_1 = e^{-r^2/2}$)" : '$r = 3$ (círculos: líneas de nivel de $u_1 = e^{-r^2/2}$)'), color: 'var(--viz-7)', kind: 'dash' },
            { label: '$\\theta = 90°, 180°, 270°$', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
