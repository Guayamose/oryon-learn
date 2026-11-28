import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Segment, Curve, Polygon, PointMark, Select, Slider, Toggle, Readout, Legend, RichText, rng, clamp, type Vec2 } from '@/widgets/kit';
import { PlotText, Rect, panelTitle, fx, frame, normPdf, useNarrow, PANEL, Y_PANEL_X0, X_PANEL_Y0 } from './lib';

/*
  Interactivo 2 de m04-l10: transformaciones que no son inyectivas.
  Pregunta: si g pliega la recta (x², |x|, un cúbico, un seno), ¿cómo se reparte la probabilidad de Y = g(X)?
  La densidad de Y en un nivel y* es la SUMA de las contribuciones p_X(x_k)/|g'(x_k)| de todas las preimágenes x_k de y*.
  Donde g' se anula (valores críticos) la contribución se dispara: la densidad de Y tiene una singularidad integrable.
  La simulación confirma la suma, no cada término por separado.
*/

const XW: [number, number] = [-5, 5];
const CAP = 1.5; // densidad de Y que llena el panel derecho
const Y_SCALE = 0.42 / CAP;
const SX = 0.27 / 0.4;

interface MapDef {
  label: string;
  g: (x: number, a: number) => number;
  dg: (x: number, a: number) => number;
  yr: [number, number];
}
const MAPS: Record<string, MapDef> = {
  sq: { label: 'Y = X²', g: (x) => x * x, dg: (x) => 2 * x, yr: [-0.6, 9] },
  abs: { label: 'Y = |X|', g: (x) => Math.abs(x), dg: (x) => (x < 0 ? -1 : 1), yr: [-0.4, 4.5] },
  cubic: { label: 'Y = X³ − 3aX', g: (x, a) => x ** 3 - 3 * a * x, dg: (x, a) => 3 * x * x - 3 * a, yr: [-8, 8] },
  sin: { label: 'Y = sen X', g: (x) => Math.sin(x), dg: (x) => Math.cos(x), yr: [-1.5, 1.5] },
};
const BRANCH = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];

/** Preimágenes de y por barrido y bisección (g continua), ordenadas de izquierda a derecha. */
function preimages(g: (x: number) => number, y: number): number[] {
  const out: number[] = [];
  const n = 400;
  let xp = XW[0];
  let fp = g(xp) - y;
  for (let i = 1; i <= n; i++) {
    const x = XW[0] + ((XW[1] - XW[0]) * i) / n;
    const f = g(x) - y;
    if (fp === 0) out.push(xp);
    else if (fp * f < 0) {
      let lo = xp;
      let hi = x;
      for (let k = 0; k < 42; k++) {
        const mid = 0.5 * (lo + hi);
        if ((g(mid) - y) * fp > 0) lo = mid;
        else hi = mid;
      }
      out.push(0.5 * (lo + hi));
    }
    xp = x;
    fp = f;
  }
  return out;
}

export default function FoldedPreimages({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [mapKey, setMapKey] = useState('sq');
  const [a, setA] = useState(1);
  const [mu, setMu] = useState(0);
  const [level, setLevel] = useState(1.2);
  const [sim, setSim] = useState(false);
  const narrow = useNarrow();

  const def = MAPS[mapKey];
  const g = (x: number) => def.g(x, a);
  const dg = (x: number) => def.dg(x, a);
  const pX = (x: number) => normPdf(x, mu, 1);
  const fr = useMemo(() => frame(XW, def.yr), [mapKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const contrib = (y: number) => preimages(g, y).map((x) => ({ x, c: Math.abs(dg(x)) > 1e-9 ? pX(x) / Math.abs(dg(x)) : 0 }));

  // densidad de Y apilada por rama (se recalcula al mover cualquier parámetro)
  const NS = 200;
  const stack = useMemo(() => {
    const rows: number[][] = [];
    for (let j = 0; j <= NS; j++) {
      const y = def.yr[0] + ((def.yr[1] - def.yr[0]) * j) / NS;
      const cs = contrib(y).map((q) => q.c);
      const cum: number[] = [];
      cs.reduce((s, c, k) => (cum[k] = s + c), 0);
      rows.push(cum);
    }
    return rows;
  }, [mapKey, a, mu]); // eslint-disable-line react-hooks/exhaustive-deps

  const simPts = useMemo(() => {
    if (!sim) return [];
    const r = rng(5);
    const nb = 36;
    const cnt = new Array(nb).fill(0);
    const M = 6000;
    const [y0, y1] = def.yr;
    for (let j = 0; j < M; j++) {
      const y = g(r.normal(mu, 1));
      const k = Math.floor(((y - y0) / (y1 - y0)) * nb);
      if (k >= 0 && k < nb) cnt[k]++;
    }
    const w = (y1 - y0) / nb;
    return cnt.map((c, k) => ({ y: y0 + (k + 0.5) * w, d: c / (M * w) })).filter((p) => p.d > 0);
  }, [sim, mapKey, a, mu]); // eslint-disable-line react-hooks/exhaustive-deps

  const lv = clamp(level, def.yr[0] + 0.05, def.yr[1] - 0.05);
  const roots = contrib(lv);
  const total = roots.reduce((s, q) => s + q.c, 0);
  const dy = (def.yr[1] - def.yr[0]) * 0.012;
  const gCurve: Vec2[] = Array.from({ length: 301 }, (_, k) => {
    const x = XW[0] + ((XW[1] - XW[0]) * k) / 300;
    const y = g(x);
    return [fr.X(x), y < def.yr[0] - 1 || y > def.yr[1] + 1 ? NaN : fr.Y(y)] as Vec2;
  });
  const xCurve: Vec2[] = Array.from({ length: 201 }, (_, k) => {
    const x = XW[0] + ((XW[1] - XW[0]) * k) / 200;
    return [fr.X(x), X_PANEL_Y0 - SX * pX(x)] as Vec2;
  });
  const maxBranches = Math.max(...stack.map((r) => r.length), 1);
  const tick = { fontWeight: 400, fontSize: 11 } as const;
  const yTicks = mapKey === 'cubic' ? [-6, -3, 0, 3, 6] : mapKey === 'sin' ? [-1, 0, 1] : mapKey === 'abs' ? [0, 2, 4] : [0, 3, 6];

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setMapKey('sq');
        setA(1);
        setMu(0);
        setLevel(1.2);
        setSim(false);
      }}
      hint={en ? "Drag the point on the right axis (or use the arrow keys) to change level $y^*$. Each color is a preimage of $y^*$, numbered left to right; the density of $Y$ is the stacked sum of their contributions." : "Arrastra el punto del eje derecho (o usa las flechas) para subir y bajar el nivel $y^*$. Cada color es una preimagen de $y^*$, numeradas de izquierda a derecha; la densidad de $Y$ es la suma apilada de sus contribuciones."}
      controls={
        <>
          <Select label={en ? "Transformation $g$" : "Transformación $g$"} value={mapKey} options={Object.entries(MAPS).map(([k, v]) => ({ value: k, label: en && k === "sin" ? "Y = sin X" : v.label }))} onChange={setMapKey} />
          <Slider label={en ? "Cubic parameter $a$" : "Parámetro $a$ del cúbico"} value={a} min={-1} max={2} step={0.05} onChange={setA} disabled={mapKey !== 'cubic'} />
          <Slider label={en ? "Mean of $X \\sim \\Normal(\\mu, 1)$" : "Media de $X \\sim \\Normal(\\mu, 1)$"} value={mu} min={-2} max={2} step={0.1} onChange={setMu} format={(v) => fx(v, 1)} />
          <Toggle label={en ? "Compare with 6000 simulations" : "Comparar con 6000 simulaciones"} checked={sim} onChange={setSim} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Level $y^*$" : "Nivel $y^*$"} value={fx(lv, 2)} />
          <Readout label={en ? "Preimages $x_k$" : "Preimágenes $x_k$"} value={roots.length ? roots.map((q) => fx(q.x, 2)).join(',  ') : (en ? "none: density 0" : 'ninguna: densidad 0')} />
          <Readout label="$p_X(x_k)/\abs{g'(x_k)}$" value={roots.length ? roots.map((q) => fx(q.c, 3)).join(' + ') : '0'} />
          <Readout label={en ? "$p_Y(y^*)$ = sum" : "$p_Y(y^*)$ = suma"} value={fx(total, 3)} emphasis />
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Center: $y = g(x)$. Below, $p_X$. Right, $p_Y$ stacked by branch (clipped at 1.5: the peaks are integrable singularities)" : "Centro: $y = g(x)$. Abajo, $p_X$. A la derecha, $p_Y$ apilada por ramas (cortada en 1.5: las puntas son singularidades integrables)"} />
        </div>
        <Plot x={PANEL.xDom} y={PANEL.yDom} equal={false} height={narrow ? 380 : 450} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 6, bottom: 6 }} ariaLabel={en ? "Graph of g, X density and Y density stacked by branch" : "Gráfica de g, densidad de X y densidad de Y apilada por ramas"}>
          {[-4, -2, 0, 2, 4].map((t) => (
            <g key={t}>
              <Segment from={[fr.X(t), 0]} to={[fr.X(t), 1]} color="var(--viz-grid)" width={1} />
              <PlotText at={[fr.X(t), 0.025]} style={tick}>{fx(t, 0)}</PlotText>
            </g>
          ))}
          {yTicks.map((t) => (
            <g key={t}>
              <Segment from={[0, fr.Y(t)]} to={[1, fr.Y(t)]} color="var(--viz-grid)" width={1} />
              <PlotText at={[0.015, fr.Y(t) + 0.03]} anchor="start" style={tick}>{fx(t, 0)}</PlotText>
            </g>
          ))}
          <Polygon points={[[0, 0], [1, 0], [1, 1], [0, 1]]} fill="none" fillOpacity={0} stroke="var(--viz-axis)" width={1.25} />
          <Segment from={[0, X_PANEL_Y0]} to={[1, X_PANEL_Y0]} color="var(--ink-3)" width={1.25} />
          <Segment from={[Y_PANEL_X0, 0]} to={[Y_PANEL_X0, 1]} color="var(--ink-3)" width={1.25} />
          <PlotText at={[0.5, -0.385]} style={{ fontWeight: 600, fontSize: 11 }}>{en ? "density of X" : "densidad de X"}</PlotText>
          <PlotText at={[Y_PANEL_X0 + 0.2, 1.025]} style={{ fontWeight: 600, fontSize: 11 }}>{en ? "density of Y" : "densidad de Y"}</PlotText>

          {/* p_X */}
          <Polygon points={[[0, X_PANEL_Y0], ...xCurve, [1, X_PANEL_Y0]]} fill="var(--viz-1)" fillOpacity={0.18} stroke="var(--viz-1)" width={1.75} />
          {/* p_Y apilada por ramas */}
          {Array.from({ length: maxBranches }, (_, k) => {
            const top: Vec2[] = [];
            const bot: Vec2[] = [];
            stack.forEach((row, j) => {
              const y = def.yr[0] + ((def.yr[1] - def.yr[0]) * j) / NS;
              const hi = row[k] ?? row[row.length - 1] ?? 0;
              const lo = k > 0 ? row[k - 1] ?? hi : 0;
              top.push([Y_PANEL_X0 + Math.min(CAP * 1.02, hi) * Y_SCALE, fr.Y(y)]);
              bot.push([Y_PANEL_X0 + Math.min(CAP * 1.02, lo) * Y_SCALE, fr.Y(y)]);
            });
            return <Polygon key={k} points={[...top, ...bot.reverse()]} fill={BRANCH[k % 4]} fillOpacity={0.55} stroke={BRANCH[k % 4]} width={0.75} />;
          })}
          <Curve points={stack.map((row, j) => [Y_PANEL_X0 + Math.min(CAP * 1.02, row[row.length - 1] ?? 0) * Y_SCALE, fr.Y(def.yr[0] + ((def.yr[1] - def.yr[0]) * j) / NS)] as Vec2)} color="var(--ink)" width={1.75} />
          {sim && simPts.map((p, i) => <PointMark key={i} at={[Y_PANEL_X0 + Math.min(CAP * 1.02, p.d) * Y_SCALE, fr.Y(p.y)]} color="var(--ink)" r={2.8} hollow />)}

          {/* gráfica de g */}
          <Curve points={gCurve} color="var(--ink)" width={2.5} />

          {/* nivel y* y sus preimágenes */}
          <Segment from={[0, fr.Y(lv)]} to={[Y_PANEL_X0, fr.Y(lv)]} color="var(--viz-5)" width={1.5} dashed />
          {roots.map((q, k) => (
            <g key={k}>
              <Segment from={[fr.X(q.x), X_PANEL_Y0 - SX * pX(q.x)]} to={[fr.X(q.x), fr.Y(lv)]} color={BRANCH[k % 4]} width={1.5} dashed />
              <PointMark at={[fr.X(q.x), fr.Y(lv)]} color={BRANCH[k % 4]} r={5.5} />
              <PointMark at={[fr.X(q.x), X_PANEL_Y0 - SX * pX(q.x)]} color={BRANCH[k % 4]} r={4} />
            </g>
          ))}
          {roots.map((q, k) => {
            const x0 = Y_PANEL_X0 + Math.min(CAP * 1.02, roots.slice(0, k).reduce((s, r) => s + r.c, 0)) * Y_SCALE;
            const x1 = Y_PANEL_X0 + Math.min(CAP * 1.02, roots.slice(0, k + 1).reduce((s, r) => s + r.c, 0)) * Y_SCALE;
            return <Rect key={k} x0={x0} x1={Math.max(x1, x0 + 0.004)} y0={fr.Y(lv - dy)} y1={fr.Y(lv + dy)} fill={BRANCH[k % 4]} opacity={1} stroke="var(--ink)" strokeWidth={1} />;
          })}
          <Draggable value={[Y_PANEL_X0, fr.Y(lv)]} onChange={(p) => setLevel(def.yr[0] + p[1] * (def.yr[1] - def.yr[0]))} constrain={(p) => [Y_PANEL_X0, clamp(p[1], 0.01, 0.99)]} color="var(--viz-5)" r={7} name={en ? "level y*" : "nivel y*"} />
        </Plot>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: (en ? "preimage 1 (leftmost)" : 'preimagen 1 (la de más a la izquierda)'), color: BRANCH[0], kind: 'area' },
            { label: (en ? "preimage 2" : 'preimagen 2'), color: BRANCH[1], kind: 'area' },
            { label: (en ? "preimage 3" : 'preimagen 3'), color: BRANCH[2], kind: 'area' },
            ...(mapKey === 'sin' ? [{ label: (en ? "preimage 4" : 'preimagen 4'), color: BRANCH[3], kind: 'area' as const }] : []),
            { label: (en ? "sum = $p_Y$" : 'suma = $p_Y$'), color: 'var(--ink)', kind: 'line' },
            { label: (en ? "simulation" : 'simulación'), color: 'var(--ink)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
