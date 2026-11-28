import { useMemo, useState, type CSSProperties } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Draggable,
  PointMark,
  Slider,
  Select,
  Toggle,
  Readout,
  Callout,
  RichText,
  Legend,
  Tex,
  det2,
  matVec2,
  clamp,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { signColor, polygonArea, num, signedNum, tn, useNarrow, useMounted, RoundPolygon } from './lib';

/*
  Interactivo 5 de m02-l06: el determinante como escala local de volumen.
  Pregunta: ¿qué papel juega el determinante cuando la aplicación no es lineal?
  Un cuadradito Q de lado ε alrededor de x₀ se transforma por una aplicación no lineal f. Su imagen exacta f(Q)
  es un cuadrilátero curvo; la aproximación lineal f(x₀) + J_f(x₀)(x − x₀) es un paralelogramo de área
  |det J_f(x₀)| ε². Al reducir ε el cociente área(f(Q))/área(Q) tiende a |det J_f(x₀)|: es la idea del cambio de
  variables en integrales y de la fórmula de densidades de los flujos normalizantes.
*/

type MapKey = 'polar' | 'remolino' | 'acoplamiento';
type Box = { x: [number, number]; y: [number, number] };

interface MapSpec {
  label: string;
  f: (p: Vec2) => Vec2;
  /** encuadre común de los dos paneles (misma proporción: misma altura lado a lado) */
  view: Box;
  grid: Box;
  nx: number;
  ny: number;
  x0: Vec2;
  axes: [string, string];
  detTex: string;
  title: string;
}

const swirlAngle = (r: number) => 2.2 * Math.exp(-r * r);
const sCoup = (x: number) => 0.5 * Math.sin(1.6 * x);
const tCoup = (x: number) => 0.6 * Math.sin(1.1 * x + 0.5);

const MAPS: Record<MapKey, MapSpec> = {
  polar: {
    label: 'Coordenadas polares',
    f: ([r, th]) => [r * Math.cos(th), r * Math.sin(th)],
    view: { x: [-0.2, 2.3], y: [-0.2, 2.3] },
    grid: { x: [0, 2], y: [0, Math.PI / 2] },
    nx: 8,
    ny: 6,
    x0: [1.4, 0.6],
    axes: ['r', '\\theta'],
    detTex: '\\det \\mat{J}_f = r',
    title: '$f(r, \\theta) = (r\\cos\\theta,\\; r\\sin\\theta)$',
  },
  remolino: {
    label: 'Remolino (conserva áreas)',
    f: ([x, y]) => {
      const a = swirlAngle(Math.hypot(x, y));
      return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    },
    view: { x: [-2.25, 2.25], y: [-2.25, 2.25] },
    grid: { x: [-2, 2], y: [-2, 2] },
    nx: 8,
    ny: 8,
    x0: [0.9, 0.4],
    axes: ['x_1', 'x_2'],
    detTex: '\\det \\mat{J}_f = 1',
    title: '$f(\\vb{x}) = \\mat{R}_{\\alpha(\\norm{\\vb{x}})}\\,\\vb{x}$, giro que depende del radio',
  },
  acoplamiento: {
    label: 'Acoplamiento (RealNVP)',
    f: ([x1, x2]) => [x1, x2 * Math.exp(sCoup(x1)) + tCoup(x1)],
    view: { x: [-2.4, 2.4], y: [-2.75, 2.75] },
    grid: { x: [-2, 2], y: [-1.2, 1.2] },
    nx: 8,
    ny: 6,
    x0: [0.8, 0.3],
    axes: ['x_1', 'x_2'],
    detTex: '\\det \\mat{J}_f = e^{s(x_1)}',
    title: '$f(x_1, x_2) = (x_1,\\; x_2\\, e^{s(x_1)} + t(x_1))$',
  },
};

/** Jacobiana por diferencias centradas (precisión ~1e-10, de sobra para las lecturas). */
function jac(f: (p: Vec2) => Vec2, p: Vec2): Mat2 {
  const h = 1e-5;
  const fx1 = f([p[0] + h, p[1]]);
  const fx0 = f([p[0] - h, p[1]]);
  const fy1 = f([p[0], p[1] + h]);
  const fy0 = f([p[0], p[1] - h]);
  return [
    [(fx1[0] - fx0[0]) / (2 * h), (fy1[0] - fy0[0]) / (2 * h)],
    [(fx1[1] - fx0[1]) / (2 * h), (fy1[1] - fy0[1]) / (2 * h)],
  ];
}

/** Contorno del cuadrado de lado e centrado en c, muestreado (antihorario). */
function squareBoundary(c: Vec2, e: number, n = 24): Vec2[] {
  const h = e / 2;
  const corners: Vec2[] = [
    [c[0] - h, c[1] - h],
    [c[0] + h, c[1] - h],
    [c[0] + h, c[1] + h],
    [c[0] - h, c[1] + h],
  ];
  const out: Vec2[] = [];
  for (let k = 0; k < 4; k++) {
    const a = corners[k];
    const b = corners[(k + 1) % 4];
    for (let i = 0; i < n; i++) out.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  }
  return out;
}

const PANEL_TITLE: CSSProperties = { fontSize: 'var(--text-xs)', fontWeight: 650, color: 'var(--ink-2)', margin: '0 0 4px 4px' };

/** El determinante de la jacobiana como factor local de áreas, con tres aplicaciones no lineales. */
export default function LocalVolume({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<MapKey>('polar');
  const spec = MAPS[key];
  const [x0, setX0] = useState<Vec2>(spec.x0);
  const [eps, setEps] = useState(0.5);
  const [lin, setLin] = useState(true);
  const narrow = useNarrow();
  const mounted = useMounted();

  const f = spec.f;
  const gridLines = useMemo(() => {
    const { x, y } = spec.grid;
    const dom: Vec2[][] = [];
    const N = 64;
    for (let i = 0; i <= spec.nx; i++) {
      const xv = x[0] + ((x[1] - x[0]) * i) / spec.nx;
      dom.push(Array.from({ length: N + 1 }, (_, k) => [xv, y[0] + ((y[1] - y[0]) * k) / N] as Vec2));
    }
    for (let j = 0; j <= spec.ny; j++) {
      const yv = y[0] + ((y[1] - y[0]) * j) / spec.ny;
      dom.push(Array.from({ length: N + 1 }, (_, k) => [x[0] + ((x[1] - x[0]) * k) / N, yv] as Vec2));
    }
    return { dom, img: dom.map((l) => l.map(f)) };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const J = jac(f, x0);
  const dJ = det2(J);
  const Q = squareBoundary(x0, eps);
  const fQ = Q.map(f);
  const ratio = Math.abs(polygonArea(fQ)) / (eps * eps);
  const relErr = Math.abs(dJ) > 1e-9 ? Math.abs(ratio - Math.abs(dJ)) / Math.abs(dJ) : NaN;
  const fx0 = f(x0);
  const h = eps / 2;
  const linPar: Vec2[] = (
    [
      [-h, -h],
      [h, -h],
      [h, h],
      [-h, h],
    ] as Vec2[]
  ).map((d) => {
    const v = matVec2(J, d);
    return [fx0[0] + v[0], fx0[1] + v[1]] as Vec2;
  });
  const color = signColor(dJ);
  const constrain = (p: Vec2): Vec2 => [clamp(p[0], spec.grid.x[0] + h, spec.grid.x[1] - h), clamp(p[1], spec.grid.y[0] + h, spec.grid.y[1] - h)];

  const choose = (k: MapKey) => {
    setKey(k);
    setX0(MAPS[k].x0);
  };

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag $\\vb{x}_0$ in the left panel and reduce $\\varepsilon$: the area ratio approaches $\\abs{\\det \\mat{J}_f(\\vb{x}_0)}$." : "Arrastra el punto $\\vb{x}_0$ en el panel izquierdo y reduce $\\varepsilon$: el cociente de áreas tiende a $\\abs{\\det \\mat{J}_f(\\vb{x}_0)}$."}
      onReset={() => {
        choose('polar');
        setEps(0.5);
        setLin(true);
      }}
      controls={
        <>
          <Select label={en ? "Map $f$" : "Aplicación $f$"} value={key} onChange={(k) => choose(k as MapKey)} options={(Object.keys(MAPS) as MapKey[]).map((k) => ({ value: k, label: en ? ({ polar: 'Polar coordinates', remolino: 'Swirl (area-preserving)', acoplamiento: 'Coupling (RealNVP)' } as const)[k] : MAPS[k].label }))} />
          <Slider label={en ? "Square side length $\\varepsilon$" : "Lado del cuadradito $\\varepsilon$"} value={eps} min={0.04} max={0.8} step={0.01} onChange={(v) => { setEps(v); setX0((p) => [clamp(p[0], spec.grid.x[0] + v / 2, spec.grid.x[1] - v / 2), clamp(p[1], spec.grid.y[0] + v / 2, spec.grid.y[1] - v / 2)]); }} />
          <Toggle label={en ? "Linear approximation" : "Aproximación lineal"} checked={lin} onChange={setLin} color="var(--ink-2)" />
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', lineHeight: 1.5 }}>
            <RichText text={en ? spec.title.replace('giro que depende del radio', 'rotation depending on radius') : spec.title} />
            {key === 'acoplamiento' && (
              <div style={{ marginTop: 4 }}>
                <RichText text={en ? "with $s(x_1) = 0.5\\sin(1.6x_1)$ and $t(x_1) = 0.6\\sin(1.1x_1 + 0.5)$" : "con $s(x_1) = 0.5\\sin(1.6x_1)$ y $t(x_1) = 0.6\\sin(1.1x_1 + 0.5)$"} />
              </div>
            )}
            {key === 'remolino' && (
              <div style={{ marginTop: 4 }}>
                <RichText text={en ? "with $\\alpha(\\rho) = 2.2\\,e^{-\\rho^2}$" : "con $\\alpha(\\rho) = 2.2\\,e^{-\\rho^2}$"} />
              </div>
            )}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\vb{x}_0$" value={`(${num(x0[0])}, ${num(x0[1])})`} />
          <Readout label="$\det \mat{J}_f(\vb{x}_0)$" value={signedNum(dJ, 3)} emphasis color={color} />
          <Readout label={en ? "$\\text{area}(f(Q)) / \\text{area}(Q)$" : "$\\text{área}(f(Q)) / \\text{área}(Q)$"} value={num(ratio, 3)} />
          <Readout label={en ? "Relative difference" : "Diferencia relativa"} value={Number.isFinite(relErr) ? `${num(100 * relErr, 2)} %` : en ? 'undefined' : 'no definida'} />
          <div style={{ textAlign: 'center', paddingTop: 4 }}>
            <Tex>{spec.detTex}</Tex>
          </div>
          {key === 'remolino' ? (
            <Callout tone="info">
              <RichText text={en ? "The shapes twist considerably, but none changes area: $\\det \\mat{J}_f = 1$ everywhere." : "Las figuras se retuercen mucho, pero ninguna cambia de área: $\\det \\mat{J}_f = 1$ en todo punto."} />
            </Callout>
          ) : key === 'polar' && x0[0] < 0.35 ? (
            <Callout tone="info">
              <RichText text={en ? "Near $r = 0$ the square shrinks toward the origin: $\\det \\mat{J}_f = r \\to 0$ and polar coordinates cease to be invertible." : "Cerca de $r = 0$ el cuadradito se encoge hacia el origen: $\\det \\mat{J}_f = r \\to 0$ y las coordenadas polares dejan de ser invertibles."} />
            </Callout>
          ) : key === 'polar' ? (
            <Callout tone="info">
              <RichText text={en ? "Here the ratio equals $r_0$ exactly for every $\\varepsilon$: $\\det \\mat{J}_f = r$ is linear and its mean over $Q$ equals its central value. For the coupling map, this holds only in the limit." : "Aquí el cociente vale $r_0$ exactamente para todo $\\varepsilon$: $\\det \\mat{J}_f = r$ es lineal y su media sobre $Q$ es su valor central. Con el acoplamiento, solo en el límite."} />
            </Callout>
          ) : null}
        </>
      }
    >
      <div style={{ padding: '0 2px 8px' }}>
        <Legend
          items={[
            { label: en ? 'square $Q$ and its exact image $f(Q)$' : 'cuadradito $Q$ y su imagen exacta $f(Q)$', color: color, kind: 'area' },
            { label: en ? 'linear approximation $f(\\vb{x}_0) + \\mat{J}_f(\\vb{x}_0)(Q - \\vb{x}_0)$' : 'aproximación lineal $f(\\vb{x}_0) + \\mat{J}_f(\\vb{x}_0)(Q - \\vb{x}_0)$', color: 'var(--ink)', kind: 'dash' },
          ]}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : '1fr 1fr', gap: narrow ? 10 : 14 }}>
        <div>
          <div style={PANEL_TITLE}>
            <RichText text={en ? `Input: coordinates $(${spec.axes[0]}, ${spec.axes[1]})$` : `Partida: coordenadas $(${spec.axes[0]}, ${spec.axes[1]})$`} />
          </div>
          <Plot x={spec.view.x} y={spec.view.y} ariaLabel={en ? "Input space with the square Q" : "Espacio de partida con el cuadradito Q"}>
            {gridLines.dom.map((l, i) => (
              <Curve key={i} points={l} color="var(--ink-3)" width={1} opacity={0.45} />
            ))}
            <RoundPolygon points={Q} fill={color} fillOpacity={0.25} stroke={color} width={1.6} />
            <Draggable value={x0} onChange={(p) => setX0(constrain(p))} snap={0.01} color="var(--ink-2)" r={5} label="\vb{x}_0" labelOffset={[14, -14]} name={en ? "point x0" : "punto x0"} />
          </Plot>
        </div>
        <div>
          <div style={PANEL_TITLE}>
            <RichText text={en ? "Output: image under $f$" : "Llegada: imagen por $f$"} />
          </div>
          <Plot x={spec.view.x} y={spec.view.y} ariaLabel={en ? "Image of the grid and square under f" : "Imagen de la cuadrícula y del cuadradito por f"}>
            {gridLines.img.map((l, i) => (
              <Curve key={i} points={l} color="var(--ink-3)" width={1} opacity={0.45} />
            ))}
            <RoundPolygon points={fQ} fill={color} fillOpacity={0.25} stroke={color} width={1.6} />
            {lin && <Curve points={[...linPar, linPar[0]]} color="var(--ink)" width={1.4} dashed />}
            {/* PointMark escribe la coordenada completa: con f trigonométrica, solo en el cliente */}
            {mounted && <PointMark at={fx0} r={4} color="var(--ink-2)" label="f(\vb{x}_0)" labelOffset={[18, -14]} />}
          </Plot>
        </div>
      </div>
      <div style={{ padding: '0.5rem 0.25rem 0', textAlign: 'center', fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
        <RichText text={en ? `$\\text{area}(f(Q)) \\approx \\abs{\\det \\mat{J}_f(\\vb{x}_0)}\\,\\varepsilon^2 = ${tn(Math.abs(dJ), 3)} \\times ${tn(eps * eps, 4)}$, with relative error vanishing as we reduce $\\varepsilon$.` : `$\\text{área}(f(Q)) \\approx \\abs{\\det \\mat{J}_f(\\vb{x}_0)}\\,\\varepsilon^2 = ${tn(Math.abs(dJ), 3)} \\times ${tn(eps * eps, 4)}$, con error relativo que se anula al reducir $\\varepsilon$.`} />
      </div>
    </Widget>
  );
}
