import { useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Segment,
  PointMark,
  Polygon,
  Region,
  Slider,
  Select,
  Readout,
  Legend,
  Callout,
  RichText,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, tickStyle, sinc, num } from './lib';

/*
  Interactivo 3 de m03-l15: estrecho en el tiempo, ancho en frecuencia.
  Pregunta: ¿se puede concentrar a la vez una función y su transformada?
  El lector elige una forma y su anchura s. Arriba, f y f̂ (normalizadas a altura 1) con las bandas ±Δx y ±Δξ,
  donde Δ² es la varianza de |f|² o |f̂|² normalizada. Abajo, el plano (Δx, Δξ) en escala log-log: la región
  prohibida Δx·Δξ < 1/(4π) sombreada y, para cada forma, la recta que recorre al cambiar s. Descubre: escalar no
  cambia el producto (las rectas son paralelas a la cota), la gaussiana va pegada a la cota, las demás formas
  quedan por encima en un factor fijo, el rectángulo tiene Δξ = ∞ y un paquete de ondas real se aleja al
  modularlo.
*/

type Shape = 'gauss' | 'exp2' | 'tri' | 'rect' | 'packet';
const SHAPES: { value: Shape; label: string }[] = [
  { value: 'gauss', label: 'Gaussiana' },
  { value: 'exp2', label: 'Exponencial doble' },
  { value: 'tri', label: 'Triángulo' },
  { value: 'rect', label: 'Rectángulo' },
  { value: 'packet', label: 'Paquete de ondas (gaussiana × coseno)' },
];
const S_RANGE: Record<Shape, [number, number]> = {
  gauss: [0.1, 1.5],
  exp2: [0.1, 1.2],
  tri: [0.25, 3],
  rect: [0.1, 2],
  packet: [0.15, 1.5],
};
const S_DEFAULT: Record<Shape, number> = { gauss: 0.5, exp2: 0.4, tri: 1, rect: 0.6, packet: 0.5 };
const BOUND = 1 / (4 * Math.PI);
const PI2 = Math.PI * Math.PI;
/** cociente (Δx·Δξ)/cota para las formas cuyo producto no depende de s */
const RATIO: Partial<Record<Shape, number>> = { gauss: 1, exp2: Math.SQRT2, tri: Math.sqrt(1.2) };

function spreads(shape: Shape, s: number, xi0: number): { dx: number; dxi: number } {
  switch (shape) {
    case 'gauss':
      return { dx: s / Math.SQRT2, dxi: 1 / (2 * Math.SQRT2 * Math.PI * s) };
    case 'exp2':
      return { dx: s / Math.SQRT2, dxi: 1 / (2 * Math.PI * s) };
    case 'tri':
      return { dx: s / Math.sqrt(10), dxi: Math.sqrt(3) / (2 * Math.PI * s) };
    case 'rect':
      return { dx: s / Math.sqrt(3), dxi: Infinity };
    case 'packet': {
      const E = Math.exp(-4 * PI2 * s * s * xi0 * xi0);
      const dx2 = (s * s) / 2 - (4 * PI2 * xi0 * xi0 * s ** 4 * E) / (1 + E);
      const dxi2 = 1 / (8 * PI2 * s * s) + (xi0 * xi0) / (1 + E);
      return { dx: Math.sqrt(Math.max(dx2, 1e-12)), dxi: Math.sqrt(dxi2) };
    }
  }
}

function fx(shape: Shape, s: number, xi0: number): (x: number) => number {
  switch (shape) {
    case 'gauss':
      return (x) => Math.exp((-x * x) / (2 * s * s));
    case 'exp2':
      return (x) => Math.exp(-Math.abs(x) / s);
    case 'tri':
      return (x) => Math.max(0, 1 - Math.abs(x) / s);
    case 'rect':
      return (x) => (Math.abs(x) <= s ? 1 : 0);
    case 'packet':
      return (x) => Math.exp((-x * x) / (2 * s * s)) * Math.cos(2 * Math.PI * xi0 * x);
  }
}

/** Transformada normalizada (máximo 1 en valor absoluto). */
function fhat(shape: Shape, s: number, xi0: number): (xi: number) => number {
  switch (shape) {
    case 'gauss':
      return (xi) => Math.exp(-2 * PI2 * s * s * xi * xi);
    case 'exp2':
      return (xi) => 1 / (1 + 4 * PI2 * s * s * xi * xi);
    case 'tri':
      return (xi) => sinc(s * xi) ** 2;
    case 'rect':
      return (xi) => sinc(2 * s * xi);
    case 'packet': {
      const g = (u: number) => Math.exp(-2 * PI2 * s * s * u * u);
      const m = Math.max(g(0) + g(2 * xi0), 1e-12);
      return (xi) => (g(xi - xi0) + g(xi + xi0)) / m;
    }
  }
}

const C_X = ROLE.u;
const C_XI = ROLE.e1;
const C_P = ROLE.w;
const LXR: [number, number] = [-1.45, 0.35];
const LYR: [number, number] = [-1.45, 0.55];
const l10 = Math.log10;

export default function UncertaintyPrinciple({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [shape, setShape] = useState<Shape>('gauss');
  const [s, setS] = useState(S_DEFAULT.gauss);
  const [xi0, setXi0] = useState(0.8);
  const narrow = useNarrow();

  const { dx, dxi } = spreads(shape, s, xi0);
  const prod = dx * dxi;
  const f = fx(shape, s, xi0);
  const F = fhat(shape, s, xi0);
  const inf = !Number.isFinite(dxi);

  // trayectoria de la forma actual al recorrer s
  const traj: Vec2[] = [];
  const [s0, s1] = S_RANGE[shape];
  if (!inf)
    for (let i = 0; i <= 120; i++) {
      const si = s0 * (s1 / s0) ** (i / 120);
      const p = spreads(shape, si, xi0);
      traj.push([l10(p.dx), l10(p.dxi)]);
    }
  const boundY = (lx: number) => l10(BOUND) - lx;

  const status = (() => {
    if (shape === 'gauss') return { tone: 'good' as const, text: (en ? 'The Gaussian attains the bound: $\\Delta x\\,\\Delta\\xi = 1/(4\\pi)$ for any $s$. Narrowing it in $x$ widens it in $\\xi$ by the same factor.' : 'La gaussiana alcanza la cota: $\\Delta x\\,\\Delta\\xi = 1/(4\\pi)$ para cualquier $s$. Estrecharla en $x$ la ensancha en $\\xi$ en la misma proporción.') };
    if (shape === 'rect') return { tone: 'warn' as const, text: (en ? '$\\hat f$ is a sinc: $|\\hat f(\\xi)|^2 \\sim 1/\\xi^2$, so $\\xi^2|\\hat f|^2$ is not integrable and $\\Delta\\xi = \\infty$. Jumps cost infinite bandwidth.' : '$\\hat f$ es un seno cardinal: $|\\hat f(\\xi)|^2 \\sim 1/\\xi^2$, así que $\\xi^2|\\hat f|^2$ no es integrable y $\\Delta\\xi = \\infty$. Los saltos cuestan infinita anchura de banda.') };
    if (shape === 'packet') return { tone: 'info' as const, text: (en ? 'A real cosine has two peaks at $\\pm\\xi_0$: spread around $\\xi = 0$ grows with $\\xi_0$ and the product moves away from the bound. With $\\xi_0 = 0$ you return to the Gaussian.' : 'Un coseno real tiene dos picos en $\\pm\\xi_0$: la dispersión alrededor de $\\xi = 0$ crece con $\\xi_0$ y el producto se aleja de la cota. Con $\\xi_0 = 0$ vuelves a la gaussiana.') };
    return { tone: 'info' as const, text: en ? `Product ${num(RATIO[shape]!, 3)} times the bound for any $s$: changing scale moves the point along its line, and only shape determines the distance to the bound.` : `Producto ${num(RATIO[shape]!, 3)} veces la cota, sea cual sea $s$: cambiar la escala desliza el punto por su recta, y solo la forma decide la distancia a la cota.` };
  })();

  const reset = () => {
    setShape('gauss');
    setS(S_DEFAULT.gauss);
    setXi0(0.8);
  };

  const topH = narrow ? 170 : 200;
  const xPts: Vec2[] = Array.from({ length: 801 }, (_, i) => {
    const x = -4 + i * 0.01;
    return [x, f(x)];
  });
  const xiPts: Vec2[] = Array.from({ length: 801 }, (_, i) => {
    const xi = -3 + i * 0.0075;
    return [xi, F(xi)];
  });
  const pt: Vec2 = [l10(dx), inf ? LYR[1] : l10(dxi)];

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Change width $s$ and shape. Below, each point represents a function: it cannot enter the shaded region." : "Cambia la anchura $s$ y la forma. Abajo, cada punto es una función: no puede entrar en la zona sombreada."}
      controls={
        <>
          <Select
            label={en ? "Shape of $f$" : "Forma de $f$"}
            value={shape}
            options={en ? SHAPES.map((v) => ({ ...v, label: ({ gauss: 'Gaussian', exp2: 'Two-sided exponential', tri: 'Triangle', rect: 'Rectangle', packet: 'Wave packet (Gaussian × cosine)' } as const)[v.value] })) : SHAPES}
            onChange={(k) => {
              setShape(k);
              setS(S_DEFAULT[k]);
            }}
          />
          <Slider label={en ? "Width $s$" : "Anchura $s$"} value={s} min={S_RANGE[shape][0]} max={S_RANGE[shape][1]} step={0.01} onChange={setS} format={(v) => num(v, 2)} color={C_X} />
          {shape === 'packet' && <Slider label={en ? "Frequency $\\xi_0$" : "Frecuencia $\\xi_0$"} value={xi0} min={0} max={1.5} step={0.01} onChange={setXi0} format={(v) => num(v, 2)} color={C_XI} />}
        </>
      }
      readouts={
        <>
          <Readout label="$\Delta x$" value={num(dx, 3)} color={C_X} />
          <Readout label="$\Delta \xi$" value={inf ? '∞' : num(dxi, 3)} color={C_XI} />
          <Readout label="$\Delta x\,\Delta\xi$" value={inf ? '∞' : num(prod, 4)} emphasis />
          <Readout label={en ? "Bound $1/(4\\pi)$" : "Cota $1/(4\\pi)$"} value={num(BOUND, 4)} />
          <Readout label={en ? "Product / bound" : "Producto / cota"} value={inf ? '∞' : num(prod / BOUND, 3)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.6rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
            <RichText text={en ? "$f(x)$ and the band $\\pm\\Delta x$" : "$f(x)$ y la banda $\\pm\\Delta x$"} />
          </div>
          <Plot x={[-4, 4]} y={[-1.32, 1.12]} equal={false} height={topH} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, top: 4, bottom: 18 }} ariaLabel={en ? "Function f and its spread" : "La función f y su dispersión"}>
            <Polygon points={[[-dx, -1.1], [dx, -1.1], [dx, 1.12], [-dx, 1.12]]} fill={C_X} fillOpacity={0.12} stroke="none" width={0} />
            {[-4, -2, 0, 2, 4].map((t) => (
              <PlotText key={t} at={[t, -1.2]} anchor={t === -4 ? 'start' : t === 4 ? 'end' : 'middle'} offset={[t === -4 ? 2 : t === 4 ? -2 : 0, 0]} style={tickStyle}>
                {String(t).replace('-', '−')}
              </PlotText>
            ))}
            <Segment from={[-4, 0]} to={[4, 0]} color="var(--viz-axis)" width={1.25} />
            <Region f={f} a={-4} b={4} color={C_X} opacity={0.1} samples={400} />
            <Curve points={xPts} color={C_X} width={2.25} />
            {[-dx, dx].map((t) => (
              <Segment key={t} from={[t, -1.1]} to={[t, 1.12]} color={C_X} width={1.25} dashed />
            ))}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
            <RichText text={en ? "$\\hat f(\\xi)$ (normalized) and the band $\\pm\\Delta\\xi$" : "$\\hat f(\\xi)$ (normalizada) y la banda $\\pm\\Delta\\xi$"} />
          </div>
          <Plot x={[-3, 3]} y={[-0.52, 1.12]} equal={false} height={topH} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, top: 4, bottom: 18 }} ariaLabel={en ? "The transform and its spread" : "La transformada y su dispersión"}>
            {!inf && <Polygon points={[[-dxi, -0.35], [dxi, -0.35], [dxi, 1.12], [-dxi, 1.12]]} fill={C_XI} fillOpacity={0.12} stroke="none" width={0} />}
            {[-3, -2, -1, 0, 1, 2, 3].map((t) => (
              <PlotText key={t} at={[t, -0.44]} anchor={t === -3 ? 'start' : t === 3 ? 'end' : 'middle'} offset={[t === -3 ? 2 : t === 3 ? -2 : 0, 0]} style={tickStyle}>
                {String(t).replace('-', '−')}
              </PlotText>
            ))}
            <Segment from={[-3, 0]} to={[3, 0]} color="var(--viz-axis)" width={1.25} />
            <Curve points={xiPts} color={C_XI} width={2.25} />
            {!inf &&
              [-dxi, dxi].map((t) => (
                <Segment key={t} from={[t, -0.35]} to={[t, 1.12]} color={C_XI} width={1.25} dashed />
              ))}
            {inf && (
              <PlotText at={[2.9, 0.9]} anchor="end" style={{ fill: C_XI }}>
                {'Δξ = ∞'}
              </PlotText>
            )}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={en ? "The $(\\Delta x, \\Delta\\xi)$ plane on log-log axes: no function lies below the bound" : "El plano $(\\Delta x, \\Delta\\xi)$ en escala log-log: debajo de la cota no hay ninguna función"} />
        </div>
        <Plot x={[LXR[0] - 0.14, LXR[1]]} y={[LYR[0] - 0.17, LYR[1]]} equal={false} height={narrow ? 230 : 260} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 8, top: 6, bottom: 4 }} ariaLabel={en ? "Spread plane with the Heisenberg bound" : "Plano de dispersiones con la cota de Heisenberg"}>
          {[-1, 0].map((e) => (
            <g key={`x${e}`}>
              <Segment from={[e, LYR[0]]} to={[e, LYR[1]]} color="var(--viz-grid)" width={1} />
              <PlotText at={[e, LYR[0] - 0.09]} style={tickStyle}>
                {e === 0 ? '1' : '0.1'}
              </PlotText>
            </g>
          ))}
          {[-1, 0].map((e) => (
            <g key={`y${e}`}>
              <Segment from={[LXR[0], e]} to={[LXR[1], e]} color="var(--viz-grid)" width={1} />
              <PlotText at={[LXR[0], e]} anchor="end" offset={[-5, 0]} style={tickStyle}>
                {e === 0 ? '1' : '0.1'}
              </PlotText>
            </g>
          ))}
          <PlotText at={[LXR[1], LYR[0] - 0.09]} anchor="end" offset={[-2, 0]} style={{ ...tickStyle, fontWeight: 600 }}>
            {'Δx'}
          </PlotText>
          <PlotText at={[LXR[0], LYR[1]]} anchor="end" offset={[-5, 9]} style={{ ...tickStyle, fontWeight: 600 }}>
            {'Δξ'}
          </PlotText>
          <Polygon
            points={[
              [LXR[0], LYR[0]],
              [LXR[1], LYR[0]],
              [LXR[1], boundY(LXR[1])],
              [LXR[0], boundY(LXR[0])],
            ]}
            fill="var(--ink-3)"
            fillOpacity={0.18}
            stroke="none"
            width={0}
          />
          <Segment from={[LXR[0], boundY(LXR[0])]} to={[LXR[1], boundY(LXR[1])]} color="var(--ink-2)" width={2} />
          <PlotText at={[LXR[0] + 0.04, LYR[0] + 0.12]} anchor="start" style={{ ...tickStyle, fill: 'var(--ink-2)', fontWeight: 600 }}>
            {'Δx·Δξ < 1/(4π): imposible'}
          </PlotText>
          {(['exp2', 'tri'] as Shape[]).map((k) => {
            const c = l10(RATIO[k]!);
            return <Segment key={k} from={[LXR[0], boundY(LXR[0]) + c]} to={[LXR[1], boundY(LXR[1]) + c]} color="var(--ink-3)" width={1} dashed opacity={shape === k ? 0 : 0.8} />;
          })}
          {traj.length > 1 && <Curve points={traj} color={C_P} width={3} opacity={0.55} />}
          {inf ? (
            <>
              <Segment from={[pt[0], LYR[1] - 0.35]} to={[pt[0], LYR[1] - 0.04]} color={C_P} width={2.5} />
              <PlotText at={[pt[0], LYR[1] - 0.45]} style={{ fill: C_P }}>
                {'Δξ = ∞'}
              </PlotText>
            </>
          ) : (
            <PointMark at={pt} color={C_P} r={6} />
          )}
        </Plot>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'bound $\\Delta x\\,\\Delta\\xi = 1/(4\\pi)$ (Gaussians)' : 'cota $\\Delta x\\,\\Delta\\xi = 1/(4\\pi)$ (gaussianas)', color: 'var(--ink-2)', kind: 'line' },
            { label: en ? 'two-sided exponential ($\\sqrt 2$ times) and triangle ($\\sqrt{1.2}$ times)' : 'exponencial doble ($\\sqrt 2$ veces) y triángulo ($\\sqrt{1.2}$ veces)', color: 'var(--ink-3)', kind: 'dash' },
            { label: en ? 'path of chosen shape as $s$ varies' : 'recorrido de la forma elegida al variar $s$', color: C_P, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
