import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Segment, Curve, Polygon, PointMark, Segmented, Select, Toggle, Readout, Legend, RichText, rng, clamp, type Vec2 } from '@/widgets/kit';
import { PlotText, Rect, panelTitle, fx, frame, monoInterp, tabulate, normPdf, useNarrow, PANEL, Y_PANEL_X0, X_PANEL_Y0 } from './lib';

/*
  Interactivo 1 de m04-l10: estirar y comprimir densidad.
  Pregunta: si Y = g(X) con g creciente (o decreciente) y derivable, ¿cómo se reparte en Y la probabilidad de X?
  El lector deforma g con cinco nodos. Ocho franjas de X con la misma probabilidad (1/8) se transportan por g: donde g es
  empinada la franja de Y sale ancha y su densidad (masa / anchura) baja; donde es plana sale estrecha y sube.
  La curva negra es la fórmula p_Y(y) = p_X(g⁻¹(y)) |(g⁻¹)'(y)|; los puntos de la simulación la confirman.
*/

const XS = [-4, -2, 0, 2, 4];
const NB = 8; // franjas de igual probabilidad
const WIN: [number, number] = [-4, 4];
const GAP = 0.12;
const YCAP = 1.0; // densidad de Y que llena todo el ancho del panel derecho
const Y_SCALE = 0.42 / YCAP;

const BASES = {
  normal: { label: 'Normal', f: (x: number) => normPdf(x), a: -4, b: 4 },
  uniform: { label: 'Uniforme', f: () => 1, a: -3, b: 3 },
  bimodal: { label: 'Dos picos', f: (x: number) => 0.5 * normPdf(x, -1.6, 0.55) + 0.5 * normPdf(x, 1.6, 0.55), a: -4, b: 4 },
} as const;
type BaseKey = keyof typeof BASES;

const PRESETS: Record<string, { label: string; ys: number[] }> = {
  identity: { label: 'Identidad: Y = X', ys: [-4, -2, 0, 2, 4] },
  squeeze: { label: 'Mitad: Y = X/2', ys: [-2, -1, 0, 1, 2] },
  convex: { label: 'Convexa (tipo exponencial)', ys: [-4, -3.58, -2.66, -0.59, 4] },
  tanh: { label: 'Sigmoide: aplasta las colas', ys: [-3.47, -2.74, 0, 2.74, 3.47] },
  flat: { label: 'Centro plano (tipo x³)', ys: [-4, -0.5, 0, 0.5, 4] },
  down: { label: 'Decreciente: Y = −X', ys: [4, 2, 0, -2, -4] },
};

export default function DensityStretching({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [preset, setPreset] = useState('convex');
  const [ys, setYs] = useState<number[]>(PRESETS.convex.ys);
  const [baseKey, setBaseKey] = useState<BaseKey>('normal');
  const [probe, setProbe] = useState(0.6);
  const [sim, setSim] = useState(false);
  const narrow = useNarrow();

  const base = BASES[baseKey];
  const tab = useMemo(() => tabulate(base.f, base.a, base.b), [baseKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const pdfMax = useMemo(() => Math.max(...tab.pdf), [tab]);
  const m = useMemo(() => monoInterp(XS, ys), [ys]);
  const fr = useMemo(() => frame(WIN, WIN), []);
  const sX = 0.27 / pdfMax;

  // franjas de igual probabilidad: bordes en x, imágenes en y, alturas del histograma exacto
  const bins = useMemo(() => {
    const qs = Array.from({ length: NB + 1 }, (_, i) => tab.Q(i / NB));
    const yv = qs.map((q) => m.g(q));
    return Array.from({ length: NB }, (_, i) => {
      const lo = Math.min(yv[i], yv[i + 1]);
      const hi = Math.max(yv[i], yv[i + 1]);
      return { i, x0: qs[i], x1: qs[i + 1], y0: yv[i], y1: yv[i + 1], lo, hi, h: 1 / NB / Math.max(1e-9, hi - lo) };
    });
  }, [tab, m]);

  const pY = (y: number) => {
    const x = m.inv(y);
    return tab.pdfAt(x) / Math.abs(m.dg(x));
  };
  const ySpan = useMemo(() => {
    const lo = Math.min(...bins.map((b) => b.lo));
    const hi = Math.max(...bins.map((b) => b.hi));
    return [lo, hi] as [number, number];
  }, [bins]);

  // simulación: x = Q(U), y = g(x), histograma en 32 intervalos
  const simPts = useMemo(() => {
    if (!sim) return [];
    const r = rng(11);
    const nb = 32;
    const cnt = new Array(nb).fill(0);
    const M = 4000;
    for (let j = 0; j < M; j++) {
      const y = m.g(tab.Q(r.uniform()));
      const k = Math.floor(((y - WIN[0]) / (WIN[1] - WIN[0])) * nb);
      if (k >= 0 && k < nb) cnt[k]++;
    }
    const w = (WIN[1] - WIN[0]) / nb;
    return cnt.map((c, k) => ({ y: WIN[0] + (k + 0.5) * w, d: c / (M * w) })).filter((p) => p.d > 0);
  }, [sim, m, tab]);

  const gx = clamp(probe, base.a + 0.05, base.b - 0.05);
  const gy = m.g(gx);
  const slope = m.dg(gx);
  const px_ = tab.pdfAt(gx);
  const py_ = px_ / Math.abs(slope);
  const dlt = 0.3;

  const setKnot = (i: number, y: number) => {
    const inc = ys[4] >= ys[0];
    const lo = inc ? (i > 0 ? ys[i - 1] + GAP : -4) : i < 4 ? ys[i + 1] + GAP : -4;
    const hi = inc ? (i < 4 ? ys[i + 1] - GAP : 4) : i > 0 ? ys[i - 1] - GAP : 4;
    const next = [...ys];
    next[i] = clamp(y, lo, hi);
    setYs(next);
    setPreset('custom');
  };

  const colors = Array.from({ length: NB }, (_, i) => `var(--viz-${i + 1})`);
  const curvePts = (a: number, b: number, n = 22): Vec2[] => Array.from({ length: n + 1 }, (_, k) => { const x = a + ((b - a) * k) / n; return [fr.X(x), fr.Y(m.g(x))] as Vec2; });
  const pYcurve: Vec2[] = Array.from({ length: 161 }, (_, k) => {
    const y = ySpan[0] + ((ySpan[1] - ySpan[0]) * k) / 160;
    const v = Math.min(YCAP * 1.02, pY(y));
    return [Y_PANEL_X0 + v * Y_SCALE, fr.Y(y)] as Vec2;
  });
  const pXcurve: Vec2[] = Array.from({ length: 161 }, (_, k) => {
    const x = base.a + ((base.b - base.a) * k) / 160;
    return [fr.X(x), X_PANEL_Y0 - sX * tab.pdfAt(x)] as Vec2;
  });
  const tickLabel = { fontWeight: 400, fontSize: 11 } as const;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setPreset('convex');
        setYs(PRESETS.convex.ys);
        setBaseKey('normal');
        setProbe(0.6);
        setSim(false);
      }}
      hint={en ? "Drag the five graph nodes vertically to shape $g$, and the magenta point to move the probe. Each band has approximately probability $1/8$ under the tabulated distribution: compare its width in $y$ with its bar height." : "Arrastra los cinco nodos de la gráfica (solo en vertical) para dar forma a $g$, y el punto magenta para mover la sonda. Cada franja tiene probabilidad aproximadamente $1/8$ en la distribución tabulada: compara su anchura en $y$ con la altura de su barra."}
      controls={
        <>
          <Select label={en ? "Transformation $g$" : "Transformación $g$"} value={preset} options={[...Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: en ? ({ identity: "Identity: Y = X", squeeze: "Half: Y = X/2", convex: "Convex (exponential-like)", tanh: "Sigmoid: compresses tails", flat: "Flat center (like x³)", down: "Decreasing: Y = −X" } as Record<string, string>)[k] : v.label })), ...(preset === 'custom' ? [{ value: 'custom', label: (en ? "Your function" : 'Tu función') }] : [])]} onChange={(k) => { if (k !== 'custom') { setYs([...PRESETS[k].ys]); setPreset(k); } }} />
          <Segmented label={en ? "Law of $X$" : "Ley de $X$"} value={baseKey} options={Object.entries(BASES).map(([k, v]) => ({ value: k as BaseKey, label: en ? ({ normal: "Normal", uniform: "Uniform", bimodal: "Two peaks" } as Record<string, string>)[k] : v.label }))} onChange={setBaseKey} />
          <Toggle label={en ? "Compare with 4000 simulations" : "Comparar con 4000 simulaciones"} checked={sim} onChange={setSim} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Probe $x^*$, $y^* = g(x^*)$" : "Sonda $x^*$, $y^* = g(x^*)$"} value={`${fx(gx, 2)},  ${fx(gy, 2)}`} />
          <Readout label="$p_X(x^*)$" value={fx(px_, 3)} />
          <Readout label={en ? "$\\abs{g'(x^*)}$ (stretch factor)" : "$\\abs{g'(x^*)}$ (cuánto se estira)"} value={fx(Math.abs(slope), 3)} />
          <Readout label="$p_Y(y^*) = p_X(x^*) / \abs{g'(x^*)}$" value={fx(py_, 3)} emphasis />
          <Readout label={en ? "Approximate mass of each band" : "Masa aproximada de cada franja"} value="1/8 = 0.125" />
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Center: $y = g(x)$. Below, the tabulated density of $X$ in eight approximately equal-area bands; the normal is truncated and renormalized on the displayed interval. Right, the approximate density of $Y$: bar height = mass $1/8$ divided by band width." : "Centro: $y = g(x)$. Abajo, la densidad tabulada de $X$ en ocho franjas de área aproximadamente igual; la normal se trunca y renormaliza en el intervalo mostrado. A la derecha, la densidad aproximada de $Y$: altura = masa $1/8$ entre anchura de la franja."} />
        </div>
        <Plot x={PANEL.xDom} y={PANEL.yDom} equal={false} height={narrow ? 380 : 470} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 6, bottom: 6 }} ariaLabel={en ? "Graph of g, X density and Y density" : "Gráfica de g, densidad de X y densidad de Y"}>
          {/* marco de la gráfica */}
          {[-2, 0, 2].map((t) => (
            <g key={t}>
              <Segment from={[fr.X(t), 0]} to={[fr.X(t), 1]} color="var(--viz-grid)" width={1} />
              <Segment from={[0, fr.Y(t)]} to={[1, fr.Y(t)]} color="var(--viz-grid)" width={1} />
              <PlotText at={[fr.X(t), 0.025]} style={tickLabel}>{t === 0 ? '0' : fx(t, 0)}</PlotText>
              <PlotText at={[0.015, fr.Y(t)]} anchor="start" style={tickLabel}>{t === 0 ? '0' : fx(t, 0)}</PlotText>
            </g>
          ))}
          <Polygon points={[[0, 0], [1, 0], [1, 1], [0, 1]]} fill="none" fillOpacity={0} stroke="var(--viz-axis)" width={1.25} />
          <PlotText at={[0.5, 0.985]} style={{ fontWeight: 600, fontSize: 11 }}>{'y = g(x)'}</PlotText>
          <PlotText at={[0.98, 0.07]} anchor="end" style={{ fontWeight: 400, fontSize: 11 }}>x</PlotText>

          {/* paneles de densidad: ejes */}
          <Segment from={[0, X_PANEL_Y0]} to={[1, X_PANEL_Y0]} color="var(--ink-3)" width={1.25} />
          <Segment from={[Y_PANEL_X0, 0]} to={[Y_PANEL_X0, 1]} color="var(--ink-3)" width={1.25} />
          <PlotText at={[0.5, -0.385]} style={{ fontWeight: 600, fontSize: 11 }}>{en ? "density of X" : "densidad de X"}</PlotText>
          <PlotText at={[Y_PANEL_X0 + 0.2, 1.025]} style={{ fontWeight: 600, fontSize: 11 }}>{en ? "density of Y" : "densidad de Y"}</PlotText>

          {/* franjas: bandas translúcidas, tramo de g, área bajo p_X y barra de p_Y */}
          {bins.map((b, i) => {
            const c = colors[i];
            const xa = fr.X(b.x0);
            const xb = fr.X(b.x1);
            const hh = Math.min(YCAP * 1.02, b.h);
            const xpts: Vec2[] = Array.from({ length: 13 }, (_, k) => {
              const x = b.x0 + ((b.x1 - b.x0) * k) / 12;
              return [fr.X(x), X_PANEL_Y0 - sX * tab.pdfAt(x)] as Vec2;
            });
            return (
              <g key={i}>
                <Polygon points={[[xa, X_PANEL_Y0], ...xpts, [xb, X_PANEL_Y0]]} fill={c} fillOpacity={0.78} stroke="var(--viz-surface)" width={1} />
                <Rect x0={Y_PANEL_X0} x1={Y_PANEL_X0 + hh * Y_SCALE} y0={fr.Y(b.lo)} y1={fr.Y(b.hi)} fill={c} opacity={0.8} stroke="var(--viz-surface)" strokeWidth={1} />
                {b.h > YCAP * 1.02 && <PlotText at={[Y_PANEL_X0 + 0.43, fr.Y((b.lo + b.hi) / 2)]} style={{ fontSize: 10, fontWeight: 700 }}>▸</PlotText>}
                <Curve points={curvePts(b.x0, b.x1, 22)} color={c} width={4.5} />
              </g>
            );
          })}
          {/* conectores: cada borde de franja baja hasta la densidad de X y sale hacia la de Y */}
          {bins.map((b, i) => (
            <g key={`e${i}`}>
              <Segment from={[fr.X(b.x0), X_PANEL_Y0]} to={[fr.X(b.x0), fr.Y(b.y0)]} color="var(--ink-3)" width={1} dashed opacity={0.5} />
              <Segment from={[fr.X(b.x0), fr.Y(b.y0)]} to={[Y_PANEL_X0, fr.Y(b.y0)]} color="var(--ink-3)" width={1} dashed opacity={0.5} />
            </g>
          ))}
          <Segment from={[fr.X(bins[NB - 1].x1), X_PANEL_Y0]} to={[fr.X(bins[NB - 1].x1), fr.Y(bins[NB - 1].y1)]} color="var(--ink-3)" width={1} dashed opacity={0.5} />
          <Segment from={[fr.X(bins[NB - 1].x1), fr.Y(bins[NB - 1].y1)]} to={[Y_PANEL_X0, fr.Y(bins[NB - 1].y1)]} color="var(--ink-3)" width={1} dashed opacity={0.5} />
          {/* g fuera del soporte de X */}
          {base.b < 4 && (
            <>
              <Curve points={curvePts(-4, base.a, 6)} color="var(--ink-3)" width={1.5} dashed />
              <Curve points={curvePts(base.b, 4, 6)} color="var(--ink-3)" width={1.5} dashed />
            </>
          )}
          {/* contornos exactos */}
          <Curve points={pXcurve} color="var(--ink)" width={1.5} />
          <Curve points={pYcurve} color="var(--ink)" width={2} />
          {sim && simPts.map((p, i) => <PointMark key={i} at={[Y_PANEL_X0 + Math.min(YCAP * 1.02, p.d) * Y_SCALE, fr.Y(p.y)]} color="var(--ink)" r={2.8} hollow />)}

          {/* sonda: pequeña caja Δx → Δy y su lectura */}
          <Segment from={[0, fr.Y(gy)]} to={[Y_PANEL_X0 + Math.min(YCAP * 1.02, py_) * Y_SCALE, fr.Y(gy)]} color="var(--viz-5)" width={1.25} dashed />
          <Segment from={[fr.X(gx), X_PANEL_Y0]} to={[fr.X(gx), fr.Y(gy)]} color="var(--viz-5)" width={1.25} dashed />
          <Polygon
            points={[
              [fr.X(gx - dlt / 2), fr.Y(m.g(gx - dlt / 2))],
              [fr.X(gx + dlt / 2), fr.Y(m.g(gx - dlt / 2))],
              [fr.X(gx + dlt / 2), fr.Y(m.g(gx + dlt / 2))],
              [fr.X(gx - dlt / 2), fr.Y(m.g(gx + dlt / 2))],
            ]}
            fill="var(--viz-5)"
            fillOpacity={0.22}
            stroke="var(--viz-5)"
            width={1.25}
          />
          <PointMark at={[Y_PANEL_X0 + Math.min(YCAP * 1.02, py_) * Y_SCALE, fr.Y(gy)]} color="var(--viz-5)" r={5} />
          <PointMark at={[fr.X(gx), X_PANEL_Y0 - sX * px_]} color="var(--viz-5)" r={4.5} />

          {/* asas */}
          {XS.map((xv, i) => (
            <Draggable key={i} value={[fr.X(xv), fr.Y(ys[i])]} onChange={(p) => setKnot(i, WIN[0] + p[1] * (WIN[1] - WIN[0]))} constrain={(p) => [fr.X(xv), clamp(p[1], 0, 1)]} color="var(--ink)" r={5.5} name={`${en ? "g node at x" : "nodo de g en x"} = ${xv}`} />
          ))}
          <Draggable value={[fr.X(gx), fr.Y(gy)]} onChange={(p) => setProbe(WIN[0] + p[0] * (WIN[1] - WIN[0]))} constrain={(p) => { const x = clamp(WIN[0] + p[0] * (WIN[1] - WIN[0]), base.a + 0.05, base.b - 0.05); return [fr.X(x), fr.Y(m.g(x))]; }} color="var(--viz-5)" r={7} name={en ? "probe on the graph of g" : "sonda sobre la gráfica de g"} />
        </Plot>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: (en ? "eight bands of $X$ with approximate mass $1/8$" : 'ocho franjas de $X$ con masa aproximada $1/8$'), color: 'var(--viz-1)', kind: 'area' },
            { label: (en ? "formula $p_X(g^{-1}(y))\\,\\abs{(g^{-1})'(y)}$" : 'fórmula $p_X(g^{-1}(y))\\,\\abs{(g^{-1})\'(y)}$'), color: 'var(--ink)', kind: 'line' },
            { label: (en ? "simulation" : 'simulación'), color: 'var(--ink)', kind: 'dot' },
            { label: (en ? "probe" : 'sonda'), color: 'var(--viz-5)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
