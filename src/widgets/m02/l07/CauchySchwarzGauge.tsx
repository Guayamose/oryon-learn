import { useState } from 'react';
import {
  Widget,
  Plot,
  DraggableVector,
  Draggable,
  Segment,
  InfiniteLine,
  Parametric,
  PointMark,
  Slider,
  Segmented,
  Button,
  Readout,
  LiveTex,
  Callout,
  ControlGroup,
  Legend,
  RichText,
  type Vec2,
} from '@/widgets/kit';
import { C, num, fixU, r9, r9v, RightAngleMark, panelTitle, useElementWidth } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Cauchy-Schwarz en vivo.
  Pregunta: ¿puede el producto interno |⟨x, y⟩| superar a ‖x‖‖y‖? ¿Cuándo se alcanza la igualdad?
  Dos vectores arrastrables y dos indicadores; debajo, la parábola q(t) = ‖x − t y‖², que nunca baja de cero:
  su mínimo, ‖x‖² − ⟨x, y⟩²/‖y‖², es exactamente la holgura de la desigualdad, y solo vale cero con vectores
  colineales. El modo ponderado cambia el producto interno por xᵀMy con M diagonal: el círculo unidad se vuelve
  una elipse y «perpendicular» deja de parecerlo.
*/

type Mode = 'std' | 'w';
const X0: Vec2 = [2.2, 0.6];
const Y0: Vec2 = [0.9, 1.6];
const VIOLET = 'var(--viz-7)';

export default function CauchySchwarzGauge({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [x, setX] = useState<Vec2>(X0);
  const [y, setY] = useState<Vec2>(Y0);
  const [mode, setMode] = useState<Mode>('std');
  const [w1, setW1] = useState(4);
  const [w2, setW2] = useState(1);
  const [t, setT] = useState(0.4);

  const W: Vec2 = mode === 'std' ? [1, 1] : [w1, w2];
  const ip = (a: Vec2, b: Vec2) => W[0] * a[0] * b[0] + W[1] * a[1] * b[1];
  const nx = Math.sqrt(ip(x, x));
  const ny = Math.sqrt(ip(y, y));
  const xy = ip(x, y);
  const prod = nx * ny;
  const cos = prod > 1e-12 ? xy / prod : 0;
  const theta = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
  const tStar = ny > 1e-9 ? xy / (ny * ny) : 0;
  const q = (s: number) => nx * nx - 2 * s * xy + s * s * ny * ny;
  const qMin = Math.max(0, q(tStar));
  const ty: Vec2 = r9v([t * y[0], t * y[1]]);
  const foot: Vec2 = r9v([tStar * y[0], tStar * y[1]]);
  const collinear = prod > 1e-9 && Math.abs(cos) > 0.9995;
  const orth = prod > 1e-9 && Math.abs(cos) < 0.005;
  const yy = y[0] * y[0] + y[1] * y[1];

  const reset = () => {
    setX(X0);
    setY(Y0);
    setMode('std');
    setW1(4);
    setW2(1);
    setT(0.4);
  };
  const align = () => {
    // y pasa a ser múltiplo de x, conservando su longitud euclídea y el lado hacia el que apuntaba
    const nX = Math.hypot(x[0], x[1]);
    if (nX < 1e-9) return;
    const s = (Math.sign(x[0] * y[0] + x[1] * y[1]) || 1) * (Math.hypot(y[0], y[1]) / nX);
    setY([Math.round(s * x[0] * 100) / 100, Math.round(s * x[1] * 100) / 100]);
  };

  const ell = (s: number): Vec2 => r9v([Math.cos(s) / Math.sqrt(W[0]), Math.sin(s) / Math.sqrt(W[1])]);
  const ipTex = mode === 'std' ? '\\vb{x}\\T\\vb{y}' : '\\vb{x}\\T\\mat{M}\\vb{y}';

  return (
    <Widget
      locale={locale}
      hint={english ? 'Drag $\\vb{x}$ and $\\vb{y}$ and try to make the magenta bar reach the gray one. Slide $t\\vb{y}$ along the line of $\\vb{y}$.' : 'Arrastra $\\vb{x}$ y $\\vb{y}$ e intenta que la barra magenta alcance a la gris. Desliza el punto $t\\vb{y}$ por la recta de $\\vb{y}$.'}
      onReset={reset}
      controls={
        <>
          <Segmented
            label={english ? 'Inner product' : 'Producto interno'}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'std', label: english ? 'Standard' : 'Estándar' },
              { value: 'w', label: english ? 'Weighted' : 'Ponderado' },
            ]}
          />
          {mode === 'w' && (
            <ControlGroup title={english ? 'Diagonal weights' : 'Pesos de la diagonal'}>
              <Slider label="$w_1$" value={w1} min={0.25} max={6} step={0.05} onChange={setW1} />
              <Slider label="$w_2$" value={w2} min={0.25} max={6} step={0.05} onChange={setW2} />
            </ControlGroup>
          )}
          <div>
            <Button onClick={align}>
              <RichText text={english ? 'Align $\\vb{y}$ with $\\vb{x}$' : 'Alinear $\\vb{y}$ con $\\vb{x}$'} />
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          {mode === 'w' && <LiveTex tex={`\\inner{\\vb{x}}{\\vb{y}}_{\\mat{M}} = ${num(w1, 2)}\\,x_1y_1 + ${num(w2, 2)}\\,x_2y_2`} />}
          <Readout label={`$\\abs{\\inner{\\vb{x}}{\\vb{y}}}$`} value={fixU(Math.abs(xy), 3)} color={C.result} emphasis />
          <Readout label="$\norm{\vb{x}}\,\norm{\vb{y}}$" value={fixU(prod, 3)} color="var(--ink-2)" emphasis />
          <Readout label="$\cos\theta$" value={fixU(cos, 4)} />
          <Readout label={english ? 'Angle $\\theta$' : 'Ángulo $\\theta$'} value={`${theta.toFixed(1)}°`} />
          <Readout label="$t^* = \inner{\vb{x}}{\vb{y}} / \norm{\vb{y}}^2$" value={fixU(tStar, 3)} />
          <Readout label={english ? 'Slack $\\min_t q(t)$' : 'Holgura $\\min_t q(t)$'} value={fixU(qMin, 3)} color={VIOLET} />
          {prod <= 1e-9 ? (
            <Callout tone="info">
              <RichText text={english ? 'With a zero vector both sides are 0: trivial equality, and $\\vb{0}$ is collinear with every vector.' : 'Con un vector nulo los dos lados valen 0: igualdad trivial, y $\\vb{0}$ es colineal con cualquier vector.'} />
            </Callout>
          ) : collinear ? (
            <Callout tone="good">
              <RichText text={english ? 'Collinear: the parabola touches zero and $\\abs{\\inner{\\vb{x}}{\\vb{y}}} = \\norm{\\vb{x}}\\norm{\\vb{y}}$.' : 'Colineales: la parábola toca el cero y $\\abs{\\inner{\\vb{x}}{\\vb{y}}} = \\norm{\\vb{x}}\\norm{\\vb{y}}$.'} />
            </Callout>
          ) : orth && mode === 'w' ? (
            <Callout tone="info">
              <RichText text={english ? 'Orthogonal under $\\inner{\\cdot}{\\cdot}_{\\mat{M}}$, even if they do not look perpendicular in the plot.' : 'Ortogonales para $\\inner{\\cdot}{\\cdot}_{\\mat{M}}$, aunque en el dibujo no formen un ángulo recto.'} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={english ? 'Strict inequality: slack is positive because $\\vb{x}$ is not a multiple of $\\vb{y}$.' : 'Desigualdad estricta: la holgura es positiva porque $\\vb{x}$ no es múltiplo de $\\vb{y}$.'} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: '0 2px 8px' }}>
        <Legend
          items={[
            { label: '$\\vb{x}$', color: C.x, kind: 'arrow' },
            { label: '$\\vb{y}$', color: C.y, kind: 'arrow' },
            { label: mode === 'std' ? (english ? 'unit circle' : 'círculo unidad') : (english ? 'unit circle of $\\inner{\\cdot}{\\cdot}_{\\mat{M}}$' : 'círculo unidad de $\\inner{\\cdot}{\\cdot}_{\\mat{M}}$'), color: 'var(--ink-3)', kind: 'dash' },
            { label: english ? '$\\vb{x} - t\\vb{y}$, length $\\sqrt{q(t)}$' : '$\\vb{x} - t\\vb{y}$, de longitud $\\sqrt{q(t)}$', color: VIOLET, kind: 'line' },
          ]}
        />
      </div>
      <Plot x={[-2.9, 3.5]} y={[-1.5, 2.5]} grid="major" xStep={1} yStep={1} ariaLabel={english ? 'Two vectors, the line of y, and vector x minus t times y' : 'Dos vectores, la recta de y y el vector x menos t por y'}>
        <Parametric f={ell} color="var(--ink-3)" width={1.25} dashed />
        {yy > 1e-9 && <InfiniteLine point={[0, 0]} direction={y} color="var(--ink-3)" width={1} opacity={0.8} />}
        {ny > 1e-9 && Math.abs(t - tStar) > 0.03 && <Segment from={foot} to={x} color="var(--ink-3)" width={1.25} dashed />}
        {mode === 'std' && ny > 1e-9 && qMin > 0.01 && Math.abs(tStar) * Math.sqrt(yy) > 0.12 && <RightAngleMark at={foot} u={[-foot[0], -foot[1]]} v={[x[0] - foot[0], x[1] - foot[1]]} />}
        {mode === 'std' && ny > 1e-9 && qMin > 0.01 && Math.abs(tStar) * Math.sqrt(yy) <= 0.12 && <RightAngleMark at={foot} u={y} v={[x[0] - foot[0], x[1] - foot[1]]} />}
        <Segment from={ty} to={x} color={VIOLET} width={2.25} />
        {ny > 1e-9 && <PointMark at={foot} r={3.5} color="var(--ink-3)" />}
        <DraggableVector value={y} onChange={(v) => setY(v)} color={C.y} label="\vb{y}" snap={0.1} name="vector y" />
        <DraggableVector value={x} onChange={(v) => setX(v)} color={C.x} label="\vb{x}" snap={0.1} name="vector x" />
        {yy > 1e-9 && (
          <Draggable
            value={ty}
            onChange={(p) => setT(r9((p[0] * y[0] + p[1] * y[1]) / yy))}
            constrain={(p) => {
              const s = (p[0] * y[0] + p[1] * y[1]) / yy;
              return [s * y[0], s * y[1]];
            }}
            color={VIOLET}
            r={5.5}
            label="t\vb{y}"
            labelOffset={[-30, 6]}
            name={english ? 'point t times y' : 'punto t por y'}
          />
        )}
      </Plot>
      <BottomPanels xy={xy} prod={prod} q={q} tStar={tStar} t={t} qMin={qMin} ipTex={ipTex} english={english} />
    </Widget>
  );
}

/** Indicadores |⟨x, y⟩| frente a ‖x‖‖y‖ y la parábola q(t) = ‖x − t y‖². */
function BottomPanels({ xy, prod, q, tStar, t, qMin, ipTex, english }: { xy: number; prod: number; q: (s: number) => number; tStar: number; t: number; qMin: number; ipTex: string; english: boolean }) {
  const [ref, w] = useElementWidth<HTMLDivElement>(640);
  const wide = w >= 560;
  const colW = wide ? (w - 18) / 2 : w;
  return (
    <div ref={ref} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 271px), 1fr))', gap: 18, marginTop: 12 }}>
      <Gauges xy={xy} prod={prod} width={colW} ipTex={ipTex} english={english} />
      <Parabola q={q} tStar={tStar} t={t} qMin={qMin} width={colW} english={english} />
    </div>
  );
}

const tickText = { fill: 'var(--viz-text)', fontFamily: 'var(--font-sans)', fontSize: 11 } as const;

function Gauges({ xy, prod, ipTex, english }: { xy: number; prod: number; width: number; ipTex: string; english: boolean }) {
  // escala común: el máximo es algo más que ‖x‖‖y‖, que es el tope que |⟨x, y⟩| no puede rebasar
  const max = Math.max(1e-9, prod * 1.06);
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100)).toFixed(2)}%`;
  const ratio = prod > 1e-12 ? Math.abs(xy) / prod : 0;
  const bars = [
    { tex: `\\abs{\\inner{\\vb{x}}{\\vb{y}}}`, v: Math.abs(xy), color: C.result },
    { tex: '\\norm{\\vb{x}}\\,\\norm{\\vb{y}}', v: prod, color: 'var(--ink-2)' },
  ];
  return (
    <div>
      <div style={panelTitle}>
        <RichText text={`${english ? 'Both sides' : 'Los dos lados'}: $\\abs{${ipTex}} \\le \\norm{\\vb{x}}\\norm{\\vb{y}}$`} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 4 }}>
        {bars.map((b, i) => (
          <div key={i}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4, color: 'var(--ink-2)', fontSize: 13 }}>
              <RichText text={`$${b.tex}$`} />
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, fontWeight: 650, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{fixU(b.v, 3)}</span>
            </div>
            <div style={{ position: 'relative', height: 16, borderRadius: 4, background: 'var(--surface-3)' }}>
              <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: pct(b.v), borderRadius: 4, background: b.color, opacity: 0.9 }} />
              {/* tope: ‖x‖‖y‖ marcado también sobre la barra del producto interno */}
              {i === 0 && <div style={{ position: 'absolute', top: -4, bottom: -4, left: pct(prod), borderLeft: '2px dashed var(--ink-2)' }} />}
            </div>
          </div>
        ))}
        <div style={{ fontSize: 12.5, color: 'var(--ink-3)' }}>
          <RichText text={`${english ? 'Ratio' : 'Cociente'}: $\\abs{\\cos\\theta} = ${num(ratio, 4)}$`} />
        </div>
      </div>
    </div>
  );
}

function Parabola({ q, tStar, t, qMin, width, english }: { q: (s: number) => number; tStar: number; t: number; qMin: number; width: number; english: boolean }) {
  const H = 150;
  const m = { l: 40, r: 12, t: 14, b: 24 };
  const half = Math.max(1.2, Math.abs(t - tStar) * 1.2);
  const t0 = tStar - half;
  const t1 = tStar + half;
  const top = Math.max(q(t0), q(t1), 1e-6) * 1.05;
  const X = (s: number) => m.l + ((s - t0) / (t1 - t0)) * (width - m.l - m.r);
  const Y = (v: number) => m.t + (1 - v / top) * (H - m.t - m.b);
  let d = '';
  for (let i = 0; i <= 120; i++) {
    const s = t0 + ((t1 - t0) * i) / 120;
    d += `${i ? 'L' : 'M'}${X(s).toFixed(1)},${Y(q(s)).toFixed(1)}`;
  }
  const ticks = [0, top / 2, top];
  const tTicks = [t0, tStar, t1];
  return (
    <div>
      <div style={panelTitle}>
        <RichText text={english ? '$q(t) = \\norm{\\vb{x} - t\\vb{y}}^2 \\ge 0$ for every $t$' : '$q(t) = \\norm{\\vb{x} - t\\vb{y}}^2 \\ge 0$ para todo $t$'} />
      </div>
      <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={english ? 'Parabola q of t' : 'Parábola q de t'}>
        {ticks.map((v, i) => (
          <g key={i}>
            <line x1={m.l} x2={width - m.r} y1={Y(v)} y2={Y(v)} stroke={i === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={i === 0 ? 1.25 : 1} />
            <text x={m.l - 6} y={Y(v) + 4} textAnchor="end" style={tickText}>
              {fixU(v, 1)}
            </text>
          </g>
        ))}
        {tTicks.map((s, i) => (
          <text key={i} x={X(s)} y={H - 6} textAnchor="middle" style={tickText}>
            {i === 1 ? `t* = ${fixU(s, 2)}` : fixU(s, 1)}
          </text>
        ))}
        <line x1={X(tStar)} x2={X(tStar)} y1={Y(qMin)} y2={Y(0)} stroke={VIOLET} strokeWidth={2} />
        <path d={d} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
        <circle cx={X(tStar)} cy={Y(qMin)} r={4.5} fill="var(--viz-surface)" stroke={VIOLET} strokeWidth={2} />
        {t >= t0 && t <= t1 && <circle cx={X(t)} cy={Y(q(t))} r={5} fill={VIOLET} stroke="var(--viz-surface)" strokeWidth={2} />}
      </svg>
    </div>
  );
}
