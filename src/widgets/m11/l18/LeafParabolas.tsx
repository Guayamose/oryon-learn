import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Slider, Segmented, Select, Readout, Callout, RichText, Legend, Toggle } from '@/widgets/kit';
import { useNarrow, useWidth, num, clamp, Frame, SvgText, scaleOf, linearTicks, panelTitle, pathOf, logLoss, logit, svgPoint } from './lib';

/*
  Interactivo 1 de m11-l18: cada hoja es una parábola.
  Pregunta: ¿qué peso pone XGBoost en una hoja y por qué λ lo encoge más cuando la hessiana es pequeña?
  Para las muestras de una hoja se calcula G = Σ g_i, H = Σ h_i y se dibuja la cuadrática de la aproximación de
  segundo orden, Q(w) = G w + ½(H + λ) w², con su mínimo w* = −G/(H + λ). En modo logístico el lector arrastra la
  probabilidad actual p_i de cada muestra y cambia su etiqueta: g_i = p_i − y_i y h_i = p_i(1 − p_i), y además se
  dibuja el cambio exacto de la pérdida logística de la hoja, Σ ℓ(y_i, z_i + w) − ℓ(y_i, z_i) + ½λw², para comparar
  el paso de Newton con el óptimo exacto. En modo libre arrastra directamente g_i y h_i.
*/

type Mode = 'logit' | 'free';
interface S {
  p: number;
  y: number;
  g: number;
  h: number;
}
const MAXN = 8;

type PresetKey = 'unsure' | 'confident' | 'few' | 'reg';
const mk = (ps: number[], ys: number[]): S[] => ps.map((p, i) => ({ p, y: ys[i], g: p - ys[i], h: p * (1 - p) }));
const PRESETS: Record<PresetKey, { label: string; mode: Mode; n: number; lam: number; s: S[] }> = {
  unsure: {
    label: 'Hoja incierta',
    mode: 'logit',
    n: 6,
    lam: 1,
    s: mk([0.45, 0.55, 0.5, 0.4, 0.6, 0.5, 0.5, 0.5], [1, 1, 0, 1, 1, 0, 1, 0]),
  },
  confident: {
    label: 'Hoja segura que falla',
    mode: 'logit',
    n: 6,
    lam: 1,
    s: mk([0.97, 0.95, 0.98, 0.96, 0.97, 0.99, 0.97, 0.97], [0, 1, 1, 0, 1, 1, 1, 1]),
  },
  few: {
    label: 'Dos muestras',
    mode: 'logit',
    n: 2,
    lam: 1,
    s: mk([0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5], [1, 1, 1, 0, 1, 0, 1, 0]),
  },
  reg: {
    label: 'Regresión (h = 1)',
    mode: 'free',
    n: 6,
    lam: 1,
    s: [-1.2, -0.4, 0.3, -0.8, -0.5, -0.9, 0.2, -0.3].map((g) => ({ p: 0.5, y: 1, g, h: 1 })),
  },
};

/** Minimiza la pérdida exacta de la hoja en w (convexa) con Newton amortiguado; null si no está acotada. */
function exactOpt(s: S[], lam: number): number | null {
  const z = s.map((t) => logit(t.p));
  let w = 0;
  for (let it = 0; it < 200; it++) {
    let g = lam * w;
    let H = lam;
    for (let i = 0; i < s.length; i++) {
      const q = 1 / (1 + Math.exp(-(z[i] + w)));
      g += q - s[i].y;
      H += q * (1 - q);
    }
    const step = -g / Math.max(H, 1e-12);
    w += clamp(step, -2, 2);
    if (Math.abs(w) > 60) return null;
    if (Math.abs(step) < 1e-10) break;
  }
  return w;
}

export default function LeafParabolas({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, wpx] = useWidth<HTMLDivElement>(640, 260);
  const [preset, setPreset] = useState<PresetKey>('confident');
  const [mode, setMode] = useState<Mode>(PRESETS.confident.mode);
  const [n, setN] = useState(PRESETS.confident.n);
  const [lam, setLam] = useState(PRESETS.confident.lam);
  const [samples, setSamples] = useState<S[]>(PRESETS.confident.s);
  const [showExact, setShowExact] = useState(true);
  const drag = useRef<{ i: number; row: 'p' | 'g' | 'h' } | null>(null);

  const load = (k: PresetKey) => {
    const P = PRESETS[k];
    setPreset(k);
    setMode(P.mode);
    setN(P.n);
    setLam(P.lam);
    setSamples(P.s.map((t) => ({ ...t })));
  };

  const act = samples.slice(0, n);
  const G = act.reduce((a, t) => a + t.g, 0);
  const H = act.reduce((a, t) => a + t.h, 0);
  const wStar = -G / Math.max(H + lam, 1e-12);
  const wNewton0 = H > 1e-12 ? -G / H : G === 0 ? 0 : -Math.sign(G) * Infinity;
  const value = -0.5 * (G * G) / Math.max(H + lam, 1e-12);
  const shrink = H / Math.max(H + lam, 1e-12);
  const firstOrder = -G / act.length;
  const wEx = useMemo(() => (mode === 'logit' ? exactOpt(act, lam) : null), [mode, lam, samples, n]); // eslint-disable-line react-hooks/exhaustive-deps

  // función exacta de la hoja (modo logístico), centrada en w = 0
  const exactF = (w: number) => act.reduce((a, t) => a + logLoss(t.y, logit(t.p) + w) - logLoss(t.y, logit(t.p)), 0) + 0.5 * lam * w * w;
  const Q = (w: number, l: number) => G * w + 0.5 * (H + l) * w * w;

  // ---------- geometría ----------
  const W = Math.max(260, wpx);
  const Hc = narrow ? 230 : 260;
  const mg = { l: 44, r: 12, t: 14, b: 34 };
  const WR = 6;
  const sx = scaleOf(-WR, WR, mg.l, W - mg.r);
  const yLo = Math.min(-0.2, value * 1.25, mode === 'logit' && showExact ? Math.min(...Array.from({ length: 121 }, (_, i) => exactF(-WR + (i * 2 * WR) / 120))) * 1.15 : 0);
  const yHi = Math.max(0.5, -yLo * 0.6);
  const sy = scaleOf(yLo, yHi, Hc - mg.b, mg.t);
  const curve = (f: (w: number) => number) =>
    pathOf(
      Array.from({ length: 241 }, (_, i) => {
        const w = -WR + (i * 2 * WR) / 240;
        return [sx(w), sy(clamp(f(w), yLo - 10 * (yHi - yLo), yHi + 10 * (yHi - yLo)))] as [number, number];
      }),
    );
  const inRange = (w: number) => Number.isFinite(w) && Math.abs(w) <= WR;

  // ---------- editor de barras ----------
  const Hb = narrow ? 150 : 160;
  const mb = { l: 44, r: 12, t: 16, b: 26 };
  const colW = (W - mb.l - mb.r) / MAXN;
  const cx = (i: number) => mb.l + colW * (i + 0.5);
  const free = mode === 'free';
  // modo logístico: una fila (p); modo libre: dos filas (g arriba, h abajo)
  const rowP = { top: mb.t, bot: Hb - mb.b };
  const rowG = { top: mb.t, bot: mb.t + (Hb - mb.t - mb.b) * 0.55 - 6 };
  const rowH = { top: rowG.bot + 14, bot: Hb - mb.b };
  const syP = scaleOf(0, 1, rowP.bot, rowP.top);
  const syG = scaleOf(-1, 1, rowG.bot, rowG.top);
  const syH = scaleOf(0, 1, rowH.bot, rowH.top);

  const setFromPointer = (px: number, py: number, row: 'p' | 'g' | 'h', i: number) => {
    setSamples((prev) => {
      const next = prev.map((t) => ({ ...t }));
      const t = next[i];
      if (row === 'p') {
        const p = clamp((rowP.bot - py) / (rowP.bot - rowP.top), 0.005, 0.995);
        t.p = Math.round(p * 1000) / 1000;
        t.g = t.p - t.y;
        t.h = t.p * (1 - t.p);
      } else if (row === 'g') {
        t.g = Math.round(clamp(-1 + (2 * (rowG.bot - py)) / (rowG.bot - rowG.top), -1, 1) * 100) / 100;
      } else {
        t.h = Math.round(clamp((rowH.bot - py) / (rowH.bot - rowH.top), 0, 1) * 100) / 100;
      }
      return next;
    });
  };

  const onDown = (e: RPointerEvent<SVGSVGElement>) => {
    const [px, py] = svgPoint(e, W, Hb);
    const i = Math.floor((px - mb.l) / colW);
    if (i < 0 || i >= n) return;
    const row: 'p' | 'g' | 'h' = !free ? 'p' : py < rowG.bot + 7 ? 'g' : 'h';
    drag.current = { i, row };
    (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
    setFromPointer(px, py, row, i);
  };
  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (!drag.current) return;
    const [px, py] = svgPoint(e, W, Hb);
    setFromPointer(px, py, drag.current.row, drag.current.i);
  };
  const onUp = () => {
    drag.current = null;
  };
  const toggleY = (i: number) =>
    setSamples((prev) => prev.map((t, j) => (j === i ? { ...t, y: 1 - t.y, g: t.p - (1 - t.y) } : t)));

  const yColor = (y: number) => (y === 1 ? 'var(--viz-1)' : 'var(--viz-2)');

  const msg = (() => {
    if (H < 0.05 && lam < 0.05) return (en ? 'Without $\\lambda$ and with a nearly zero Hessian, Newton’s $-G/H$ step explodes: the parabola is so flat that its minimum is very far away.' : 'Sin $\\lambda$ y con una hessiana casi nula, el paso de Newton $-G/H$ se dispara: la parábola es tan plana que su mínimo está lejísimos.');
    if (shrink < 0.5) return (en ? `$H/(H+\\lambda) = ${num(shrink, 2)}$: the leaf has little curvature and $\\lambda$ dominates the denominator. The weight is less than half the unregularized Newton step.` : `$H/(H+\\lambda) = ${num(shrink, 2)}$: la hoja tiene poca curvatura y $\\lambda$ domina el denominador. El peso se queda en menos de la mitad del paso de Newton sin regularizar.`);
    if (!free && wEx !== null && Math.abs(wStar - wEx) > 0.25 * Math.max(1, Math.abs(wEx))) return (en ? 'The parabola and exact-loss minima diverge: the second-order approximation is faithful only near $w = 0$.' : 'El mínimo de la parábola y el de la pérdida exacta se separan: la aproximación de segundo orden solo es fiel cerca de $w = 0$.');
    return (en ? `$H/(H+\\lambda) = ${num(shrink, 2)}$: with ample Hessian, $\\lambda$ barely shrinks the Newton step.` : `$H/(H+\\lambda) = ${num(shrink, 2)}$: con hessiana abundante, $\\lambda$ apenas encoge el paso de Newton.`);
  })();

  return (
    <Widget
      layout="bottom"
      onReset={() => load('confident')}
      hint={free ? (en ? 'Drag $g_i$ bars (top) and $h_i$ bars (bottom). Move $\\lambda$ and watch the minimum flatten.' : 'Arrastra las barras de $g_i$ (arriba) y $h_i$ (abajo). Mueve $\\lambda$ y mira cómo se achata el mínimo.') : (en ? 'Drag each sample’s current probability $p_i$ and click its label to change $y_i$. Move $\\lambda$.' : 'Arrastra la probabilidad actual $p_i$ de cada muestra y pulsa su etiqueta para cambiar $y_i$. Mueve $\\lambda$.')}
      controls={
        <>
          <Select label={en ? "Example" : "Ejemplo"} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? ({ unsure: 'Uncertain leaf', confident: 'Confident leaf that fails', few: 'Two samples', reg: 'Regression (h = 1)' } as Record<string, string>)[k] ?? PRESETS[k].label : PRESETS[k].label }))} onChange={load} />
          <Segmented
            label={en ? "What to edit" : "Qué editas"}
            value={mode}
            onChange={(m) => {
              setMode(m);
              if (m === 'logit') setSamples((prev) => prev.map((t) => ({ ...t, g: t.p - t.y, h: t.p * (1 - t.p) })));
            }}
            options={[
              { value: 'logit', label: en ? 'Logistic: $p_i$ and $y_i$' : 'Logística: $p_i$ e $y_i$' },
              { value: 'free', label: en ? 'Free: $g_i$ and $h_i$' : 'Libre: $g_i$ y $h_i$' },
            ]}
          />
          <Slider label="$\lambda$ (reg_lambda)" value={lam} min={0} max={10} step={0.1} onChange={setLam} format={(v) => num(v, 1)} color="var(--viz-5)" />
          <Slider label={en ? "Samples in the leaf" : "Muestras en la hoja"} value={n} min={1} max={MAXN} step={1} onChange={setN} format={(v) => String(v)} />
          {!free && <Toggle label={en ? "Exact logistic loss" : "Pérdida logística exacta"} checked={showExact} onChange={setShowExact} />}
        </>
      }
      readouts={
        <>
          <Readout label="$G = \sum g_i$" value={num(G, 3)} />
          <Readout label="$H = \sum h_i$" value={`${num(H, 3)}  (n = ${act.length})`} />
          <Readout label="$w^* = -G/(H+\lambda)$" value={num(wStar, 3)} color="var(--viz-5)" emphasis />
          <Readout label={en ? "Newton without $\\lambda$: $-G/H$" : "Newton sin $\\lambda$: $-G/H$"} value={Number.isFinite(wNewton0) ? num(wNewton0, 3) : wNewton0 > 0 ? '∞' : '−∞'} />
          <Readout label={en ? "Shrinkage $H/(H+\\lambda)$" : "Encogimiento $H/(H+\\lambda)$"} value={num(shrink, 3)} />
          <Readout label={en ? "Value $-\\tfrac12 G^2/(H+\\lambda)$" : "Valor $-\\tfrac12 G^2/(H+\\lambda)$"} value={num(value, 3)} />
          <Readout label={en ? "First order: mean of $-g_i$" : "Primer orden: media de $-g_i$"} value={num(firstOrder, 3)} color="var(--viz-3)" />
          {!free && <Readout label={en ? "Exact leaf optimum" : "Óptimo exacto de la hoja"} value={wEx === null ? (en ? 'unbounded' : 'no acotado') : num(wEx, 3)} color="var(--ink-2)" />}
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Leaf objective versus weight $w$" : "Objetivo de la hoja en función de su peso $w$"} />
        </div>
        <Frame width={W} height={Hc} m={mg} sx={sx} sy={sy} xTicks={linearTicks(-WR, WR, 6)} yTicks={linearTicks(yLo, yHi, 4)} xLabel={en ? "leaf weight w" : "peso de la hoja w"} ariaLabel={en ? "Leaf objective parabola and its minimum" : "Parábola del objetivo de la hoja y su mínimo"}>
          <line x1={sx(0)} x2={sx(0)} y1={sy(yLo)} y2={sy(yHi)} stroke="var(--viz-axis)" strokeWidth={1} />
          <line x1={sx(-WR)} x2={sx(WR)} y1={sy(0)} y2={sy(0)} stroke="var(--viz-axis)" strokeWidth={1} />
          {lam > 0 && <path d={curve((w) => Q(w, 0))} fill="none" stroke="var(--viz-5)" strokeWidth={1.4} strokeDasharray="5 4" opacity={0.55} />}
          {!free && showExact && <path d={curve(exactF)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />}
          <path d={curve((w) => Q(w, lam))} fill="none" stroke="var(--viz-5)" strokeWidth={2.6} />
          {inRange(firstOrder) && <line x1={sx(firstOrder)} x2={sx(firstOrder)} y1={sy(yLo)} y2={sy(0)} stroke="var(--viz-3)" strokeWidth={1.6} strokeDasharray="3 3" />}
          {inRange(wStar) && (
            <>
              <line x1={sx(wStar)} x2={sx(wStar)} y1={sy(0)} y2={sy(value)} stroke="var(--viz-5)" strokeWidth={1.2} />
              <circle cx={sx(wStar)} cy={sy(value)} r={6} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={2} />
              <SvgText x={sx(wStar) + (wStar > 3 ? -8 : 8)} y={sy(value) + 16} anchor={wStar > 3 ? 'end' : 'start'} color="var(--viz-5)">
                {`w* = ${num(wStar, 2)}`}
              </SvgText>
            </>
          )}
          {!inRange(wStar) && (
            <SvgText x={wStar > 0 ? sx(WR) - 4 : sx(-WR) + 4} y={sy(yLo) - 8} anchor={wStar > 0 ? 'end' : 'start'} color="var(--viz-5)">
              {`w* = ${num(wStar, 1)} (fuera)`}
            </SvgText>
          )}
          {!free && showExact && wEx !== null && inRange(wEx) && <circle cx={sx(wEx)} cy={sy(exactF(wEx))} r={5} fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth={2} />}
          {lam > 0 && inRange(wNewton0) && <circle cx={sx(wNewton0)} cy={sy(Q(wNewton0, 0))} r={4} fill="none" stroke="var(--viz-5)" strokeWidth={1.5} opacity={0.7} />}
        </Frame>
        <Legend
          items={[
            { label: en ? 'quadratic with $\\lambda$ and its minimum $w^*$' : 'cuadrática con $\\lambda$ y su mínimo $w^*$', color: 'var(--viz-5)', kind: 'line' },
            { label: en ? 'same with $\\lambda = 0$' : 'la misma con $\\lambda = 0$', color: 'var(--viz-5)', kind: 'dash' },
            ...(!free && showExact ? [{ label: en ? 'exact logistic loss (+ ½λw²)' : 'pérdida logística exacta (+ ½λw²)', color: 'var(--ink-2)', kind: 'line' as const }] : []),
            { label: en ? 'first-order step' : 'paso de primer orden', color: 'var(--viz-3)', kind: 'dash' },
          ]}
        />
        <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
          <RichText text={free ? (en ? "Per-sample statistics: $g_i$ (top) and $h_i$ (bottom)" : "Estadísticos por muestra: $g_i$ (arriba) y $h_i$ (abajo)") : (en ? "Current probability $p_i$ per sample (color: label $y_i$; click label to change it)" : "Probabilidad actual $p_i$ de cada muestra (color: etiqueta $y_i$; pulsa la etiqueta para cambiarla)")} />
        </div>
        <Frame
          width={W}
          height={Hb}
          m={mb}
          sx={(v) => v}
          sy={(v) => v}
          xTicks={[]}
          yTicks={[]}
          grid={false}
          clip={false}
          ariaLabel={en ? "Editable bars for leaf samples" : "Barras editables de las muestras de la hoja"}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
        >
          {!free && (
            <>
              {[0, 0.5, 1].map((v) => (
                <g key={v}>
                  <line x1={mb.l} x2={W - mb.r} y1={syP(v)} y2={syP(v)} stroke="var(--viz-grid)" />
                  <SvgText x={mb.l - 6} y={syP(v) + 4} anchor="end" weight={400} size={10.5}>
                    {String(v)}
                  </SvgText>
                </g>
              ))}
              {samples.map((t, i) => {
                const on = i < n;
                return (
                  <g key={i} opacity={on ? 1 : 0.18} style={{ cursor: on ? 'ns-resize' : 'default' }}>
                    <rect x={cx(i) - colW * 0.3} y={syP(t.p)} width={colW * 0.6} height={Math.max(0, syP(0) - syP(t.p))} fill={yColor(t.y)} opacity={0.75} rx={2} />
                    <line x1={cx(i) - colW * 0.36} x2={cx(i) + colW * 0.36} y1={syP(t.p)} y2={syP(t.p)} stroke={yColor(t.y)} strokeWidth={3} />
                    {on && !narrow && (
                      <SvgText x={cx(i)} y={syP(t.p) - 5} anchor="middle" size={10} weight={500}>
                        {`h=${num(t.h, 2)}`}
                      </SvgText>
                    )}
                  </g>
                );
              })}
            </>
          )}
          {free && (
            <>
              <line x1={mb.l} x2={W - mb.r} y1={syG(0)} y2={syG(0)} stroke="var(--viz-axis)" />
              <SvgText x={mb.l - 6} y={syG(0) + 4} anchor="end" weight={600} size={11}>
                g
              </SvgText>
              <line x1={mb.l} x2={W - mb.r} y1={syH(0)} y2={syH(0)} stroke="var(--viz-axis)" />
              <SvgText x={mb.l - 6} y={syH(0.5) + 4} anchor="end" weight={600} size={11}>
                h
              </SvgText>
              {samples.map((t, i) => {
                const on = i < n;
                const top = Math.min(syG(t.g), syG(0));
                return (
                  <g key={i} opacity={on ? 1 : 0.18} style={{ cursor: on ? 'ns-resize' : 'default' }}>
                    <rect x={cx(i) - colW * 0.3} y={top} width={colW * 0.6} height={Math.abs(syG(t.g) - syG(0))} fill={t.g < 0 ? 'var(--viz-1)' : 'var(--viz-2)'} opacity={0.75} rx={2} />
                    <rect x={cx(i) - colW * 0.3} y={syH(t.h)} width={colW * 0.6} height={Math.max(0, syH(0) - syH(t.h))} fill="var(--viz-7)" opacity={0.7} rx={2} />
                  </g>
                );
              })}
            </>
          )}
        </Frame>
        {!free && (
          <div style={{ display: 'grid', gridTemplateColumns: `${mb.l}px repeat(${MAXN}, minmax(0, 1fr)) ${mb.r}px`, marginTop: 2 }}>
            <span />
            {samples.map((t, i) => (
              <button
                key={i}
                type="button"
                disabled={i >= n}
                onClick={() => toggleY(i)}
                aria-label={en ? `Change label of sample ${i + 1}, currently y = ${t.y}` : `Cambiar la etiqueta de la muestra ${i + 1}, ahora y = ${t.y}`}
                style={{
                  minWidth: 0,
                  margin: '0 2px',
                  padding: '1px 0',
                  font: '600 0.72rem var(--font-sans)',
                  color: 'var(--viz-surface)',
                  background: yColor(t.y),
                  border: 'none',
                  borderRadius: 4,
                  opacity: i < n ? 1 : 0.2,
                  cursor: i < n ? 'pointer' : 'default',
                }}
              >
                {`y=${t.y}`}
              </button>
            ))}
            <span />
          </div>
        )}
      </div>
    </Widget>
  );
}
