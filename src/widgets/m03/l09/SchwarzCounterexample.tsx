import { useMemo, useState, type CSSProperties } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Segment,
  FunctionGraph,
  PointMark,
  HeatmapImage,
  Slider,
  Readout,
  Callout,
  RichText,
  useThemeTokens,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { Scene3D, Surface, Curve3D, Points3D } from '@/widgets/kit/Scene3D';
import { num, mixHex, PlotText } from './lib';

/*
  Interactivo 3 de m03-l09: cuando las derivadas cruzadas no conmutan.
  f(x, y) = xy(x² − y²)/(x² + y²), f(0, 0) = 0. El cociente doble
    Δ(h, k) = [f(h, k) − f(h, 0) − f(0, k) + f(0, 0)] / (hk) = (h² − k²)/(h² + k²)
  solo depende de h/k. Con h ≪ k (se deriva primero en x) vale −1: es ∂y(∂x f)(0, 0); con k ≪ h vale +1: es ∂x(∂y f)(0, 0).
  El panel derecho muestra que la causa es que las segundas derivadas, fuera del origen, valen
  g(θ) = cos 2θ (1 + 2 sin² 2θ) sobre el rayo de ángulo θ: no tienen límite en (0, 0).
*/

const f = (x: number, y: number) => {
  const d = x * x + y * y;
  return d === 0 ? 0 : (x * y * (x * x - y * y)) / d;
};
/** Δ(h, k) calculado como cociente doble, tal cual lo haría un programa. */
const delta = (h: number, k: number) => (f(h, k) - f(h, 0) - f(0, k) + f(0, 0)) / (h * k);
/** segunda derivada (cualquiera de las dos, coinciden fuera del origen) sobre el rayo de ángulo θ */
const g = (th: number) => {
  const c = Math.cos(2 * th);
  const s = Math.sin(2 * th);
  return c * (1 + 2 * s * s);
};

const LO = -7;
const HI = -1;
const SC = 2.5; // coordenadas 3D: el dominio [−1.2, 1.2]² entra en [−3, 3]²
const ZK = 3;

export default function SchwarzCounterexample({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [pt, setPt] = useState<Vec2>([-6, -3]);
  const [m, setM] = useState(4);
  const [thDeg, setThDeg] = useState(20);
  const narrow = useNarrow();
  const tk = useThemeTokens();

  const h = 10 ** pt[0];
  const k = 10 ** pt[1];
  const D = delta(h, k);
  const th = (thDeg * Math.PI) / 180;

  const color = useMemo(() => {
    return (v: number) => {
      const x = Math.max(-1, Math.min(1, v));
      return x < 0 ? mixHex(tk.divMid, tk.divNeg, -x) : mixHex(tk.divMid, tk.divPos, x);
    };
  }, [tk.divMid, tk.divNeg, tk.divPos]);
  const dMap = useMemo(() => (x: number, y: number) => (10 ** (2 * x) - 10 ** (2 * y)) / (10 ** (2 * x) + 10 ** (2 * y)), []);

  const f3 = useMemo(() => (u: number, v: number) => ZK * f(u / SC, v / SC), []);
  const ray = useMemo(() => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 30; i++) {
      const r = (1.15 * i) / 30;
      pts.push([r * SC * Math.cos(th), r * SC * Math.sin(th), ZK * f(r * Math.cos(th), r * Math.sin(th)) + 0.04]);
    }
    return pts;
  }, [th]);

  const rows = [1, 2, 3, 4, 5, 6].map((j) => {
    const outer = 10 ** -j;
    const inner = outer * 10 ** -m;
    return { j, a: delta(inner, outer), b: delta(outer, inner) };
  });

  const reset = () => {
    setPt([-6, -3]);
    setM(4);
    setThDeg(20);
  };
  const clampPt = (p: Vec2): Vec2 => [Math.min(HI, Math.max(LO, p[0])), Math.min(HI, Math.max(LO, p[1]))];
  const grid2: CSSProperties = { display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' };
  const cell: CSSProperties = { padding: '0.22rem 0.5rem', textAlign: 'right', fontVariantNumeric: 'tabular-nums', borderBottom: '1px solid var(--border, var(--viz-grid))' };
  const head: CSSProperties = { ...cell, font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Drag the point across the step plane $(\\log h, \\log k)$: the color only depends on the diagonal. Then lower the ratio of the inner and outer steps toward 0: the two mixed derivatives agree at $0$." : "Arrastra el punto por el plano de pasos $(\\log h, \\log k)$: el color solo depende de la diagonal. Después baja la razón entre el paso interior y el exterior hasta 0: las dos derivadas cruzadas coinciden en $0$."}
      controls={
        <>
          <Slider label={en ? "Step ratio $10^{-m}$" : "Razón de pasos $10^{-m}$"} value={m} min={0} max={6} step={0.5} onChange={setM} format={(v) => `m = ${v.toFixed(1)}`} />
          <Slider label={en ? "Ray angle $\\theta$" : "Ángulo $\\theta$ del rayo"} value={thDeg} min={0} max={180} step={1} onChange={setThDeg} format={(v) => `${v.toFixed(0)}°`} color={ROLE.u} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Step $h$ (in $x$)" : "Paso $h$ (en $x$)"} value={`10^{${num(pt[0], 1)}}`.replace('−', '-')} tex />
          <Readout label={en ? "Step $k$ (in $y$)" : "Paso $k$ (en $y$)"} value={`10^{${num(pt[1], 1)}}`.replace('−', '-')} tex />
          <Readout label="$\Delta(h, k)$" value={num(D, 6)} emphasis />
          <Readout label={en ? "Second derivative along ray $\\theta$" : "Segunda derivada sobre el rayo $\\theta$"} value={num(g(th), 4)} color={ROLE.u} />
          <Callout tone="warn">
            <RichText text={en ? "$\\Delta(h,k) = (h^2 - k^2)/(h^2 + k^2)$ depends only on $h/k$: the double limit as $(h,k) \\to (0,0)$ does not exist, and the order of the limits matters." : "$\\Delta(h,k) = (h^2 - k^2)/(h^2 + k^2)$ solo depende de $h/k$: el límite doble cuando $(h,k) \\to (0,0)$ no existe, y el orden de los límites importa."} />
          </Callout>
        </>
      }
    >
      <div style={grid2}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "$f(x,y) = \\dfrac{xy(x^2-y^2)}{x^2+y^2}$: four lobes around the origin" : "$f(x,y) = \\dfrac{xy(x^2-y^2)}{x^2+y^2}$: cuatro lóbulos alrededor del origen"} />
          </div>
          <Scene3D height={narrow ? 250 : 300} camera={[6.4, -7.2, 5.4]} extent={3} axes={false} ariaLabel={en ? "Surface f with a ray from the origin" : "Superficie f con un rayo desde el origen"}>
            <Surface f={f3} x={[-3, 3]} y={[-3, 3]} resolution={72} opacity={0.95} />
            <Curve3D points={ray} color={tk.viz[0]} width={3} />
            <Points3D points={[[0, 0, 0.03]]} color={tk.viz[7]} size={0.09} />
          </Scene3D>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Double quotient $\\Delta(h,k)$ by step size, on a logarithmic scale" : "Cociente doble $\\Delta(h,k)$ según los pasos, en escala logarítmica"} />
          </div>
          <Plot x={[LO, HI]} y={[LO, HI]} height={narrow ? 270 : 300} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 4, top: 4, bottom: 4 }} ariaLabel={en ? "Double quotient map as a function of the logarithms of h and k" : "Mapa del cociente doble en función de los logaritmos de h y k"}>
            <HeatmapImage f={dMap} color={color} resolution={96} opacity={0.92} />
            <Segment from={[LO, LO]} to={[HI, HI]} color="var(--ink)" width={1.5} dashed />
            <PlotText at={[-1.4, -1.9]} anchor="end" style={{ fontSize: 11.5 }}>h = k:  Δ = 0</PlotText>
            <PlotText at={[LO + 0.15, HI - 0.45]} anchor="start" style={{ fontSize: 11.5 }}>h ≪ k:  Δ → −1</PlotText>
            <PlotText at={[HI - 0.15, LO + 0.45]} anchor="end" style={{ fontSize: 11.5 }}>k ≪ h:  Δ → +1</PlotText>
            <PlotText at={[(LO + HI) / 2, LO + 0.3]} style={{ fontSize: 11, fontWeight: 500 }}>log₁₀ h →</PlotText>
            <PlotText at={[LO + 0.25, (LO + HI) / 2]} anchor="start" offset={[0, 0]} style={{ fontSize: 11, fontWeight: 500 }}>log₁₀ k ↑</PlotText>
            <Draggable value={pt} onChange={(p) => setPt(clampPt(p))} color={ROLE.u} r={7} name={en ? "steps h and k (logarithmic scale)" : "pasos h y k (escala logarítmica)"} />
          </Plot>
        </div>
      </div>
      <div style={{ ...grid2, marginTop: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Both mixed derivatives at the origin, with decreasing steps" : "Las dos derivadas cruzadas en el origen, con pasos decrecientes"} />
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', font: '0.84rem var(--font-sans)' }}>
            <thead>
              <tr>
                <th style={{ ...head, textAlign: 'left' }}>{en ? 'outer step' : 'paso exterior'}</th>
                <th style={head}><RichText text="$\partial_y(\partial_x f)$" /></th>
                <th style={head}><RichText text="$\partial_x(\partial_y f)$" /></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.j}>
                  <td style={{ ...cell, textAlign: 'left' }}>{`10⁻${'⁰¹²³⁴⁵⁶⁷⁸⁹'[r.j]}`}</td>
                  <td style={{ ...cell, color: 'var(--viz-1)' }}>{num(r.a, 6)}</td>
                  <td style={{ ...cell, color: 'var(--viz-2)' }}>{num(r.b, 6)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Second mixed derivative away from the origin along the ray at angle $\\theta$ (no limit at 0)" : "Segunda derivada cruzada fuera del origen, sobre el rayo de ángulo $\\theta$ (no tiene límite en 0)"} />
          </div>
          <Plot x={[0, 180]} y={[-1.7, 1.7]} equal={false} height={narrow ? 150 : 170} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, top: 6, bottom: 6 }} ariaLabel={en ? "Second mixed derivative versus ray angle" : "Segunda derivada cruzada en función del ángulo del rayo"}>
            {[1, -1].map((c) => (
              <Segment key={c} from={[0, c]} to={[180, c]} color="var(--ink-3)" width={1} dashed />
            ))}
            <Segment from={[0, 0]} to={[180, 0]} color="var(--viz-axis)" width={1.25} />
            <PlotText at={[178, 1]} anchor="end" offset={[0, -9]} style={{ fontSize: 11, fontWeight: 500 }}>+1</PlotText>
            <PlotText at={[178, -1]} anchor="end" offset={[0, -9]} style={{ fontSize: 11, fontWeight: 500 }}>−1</PlotText>
            <FunctionGraph f={(d) => g((d * Math.PI) / 180)} color={ROLE.w} width={2.25} domain={[0, 180]} />
            <Segment from={[thDeg, -1.7]} to={[thDeg, 1.7]} color="var(--ink-2)" width={1} opacity={0.5} />
            <PointMark at={[thDeg, g(th)]} color={ROLE.u} r={5.5} />
            <PlotText at={[2, -1.45]} anchor="start" style={{ fontSize: 11, fontWeight: 500 }}>0°</PlotText>
            <PlotText at={[178, -1.45]} anchor="end" style={{ fontSize: 11, fontWeight: 500 }}>180°</PlotText>
          </Plot>
        </div>
      </div>
    </Widget>
  );
}
