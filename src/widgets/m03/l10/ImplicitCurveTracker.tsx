import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Draggable, InfiniteLine, PointMark, Readout, Select, Slider, Callout, Legend, RichText, LiveTex, useNarrow, num, ROLE, type Vec2 } from '@/widgets/kit';
import { CURVES, projectToCurve, localBranch, PlotText, type CurveKey } from './lib';

/*
  Interactivo 1 de m03-l10: dónde una curva es una función.
  Pregunta: ¿cerca de qué puntos de F(x, y) = 0 se puede despejar y = g(x), y con qué pendiente?
  El lector arrastra un punto sobre la curva (o usa el deslizador). Se resalta la rama local y = g(x) que garantiza
  el teorema de la función implícita cuando F_y ≠ 0, prolongada hasta donde sigue siendo gráfica, con su tangente de
  pendiente −F_x/F_y. Donde F_y = 0 (tangente vertical) el trozo pasa a ser x = h(y); en un punto singular
  (∇F = 0, el cruce de la lemniscata o del folium) no hay ninguno de los dos. La cúbica y³ = x enseña que la
  condición es suficiente pero no necesaria: y = ∛x existe, aunque no es derivable en 0.
*/

const KEYS: CurveKey[] = ['circle', 'lemniscate', 'folium', 'cubic'];
const EPS = 0.03; // |F_y| < EPS·|∇F| se trata como F_y = 0

/** Posición del deslizador que corresponde al punto inicial de la curva (muestra más cercana). */
function sliderOf(k: CurveKey): number {
  const flat = CURVES[k].samples().flat();
  const [a, b] = CURVES[k].start;
  let best = 0;
  let bd = Infinity;
  flat.forEach((q, i) => {
    const d = (q[0] - a) ** 2 + (q[1] - b) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return Math.round((best / (flat.length - 1)) * 1000) / 1000;
}

export default function ImplicitCurveTracker({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<CurveKey>('lemniscate');
  const curve = CURVES[key];
  const samples = useMemo(() => curve.samples(), [curve]);
  const flat = useMemo(() => samples.flat(), [samples]);
  const [p, setP] = useState<Vec2>(CURVES.lemniscate.start);
  const [s, setS] = useState(() => sliderOf('lemniscate'));
  const narrow = useNarrow();
  const view = curve.view;
  const span = view.x[1] - view.x[0];

  const special = useMemo(() => [...curve.singular, ...curve.vertical], [curve]);
  const snap = (q: Vec2): Vec2 => {
    for (const sp of special) if (Math.hypot(q[0] - sp[0], q[1] - sp[1]) < 0.035 * span) return [sp[0], sp[1]];
    return q;
  };

  const g = curve.grad(p[0], p[1]);
  const gn = Math.hypot(g[0], g[1]);
  const singular = gn < 1e-6;
  const solveY = !singular && Math.abs(g[1]) > EPS * gn;
  const solveX = !singular && Math.abs(g[0]) > EPS * gn;
  const mode: 'y' | 'x' | 'none' = singular ? 'none' : solveY ? 'y' : 'x';

  const branch = useMemo(() => (mode === 'none' ? [] : localBranch(curve, p, mode, span, view)), [curve, p, mode, span, view]);
  const lo = branch.length ? Math.min(...branch.map((q) => q[mode === 'y' ? 0 : 1])) : 0;
  const hi = branch.length ? Math.max(...branch.map((q) => q[mode === 'y' ? 0 : 1])) : 0;

  const slope = solveY ? -g[0] / g[1] : Infinity;
  const tangentDir: Vec2 = singular ? [1, 0] : [-g[1], g[0]];
  const branchColor = mode === 'y' ? ROLE.e1 : ROLE.e2;

  const choose = (k: CurveKey) => {
    setKey(k);
    setP(CURVES[k].start);
    setS(sliderOf(k));
  };

  const fromSlider = (v: number) => {
    setS(v);
    const i = Math.min(flat.length - 1, Math.max(0, Math.round(v * (flat.length - 1))));
    setP(snap(projectToCurve(curve, samples, flat[i])));
  };

  const status = (() => {
    if (mode === 'none')
      return {
        tone: 'warn' as const,
        text:
          key === 'lemniscate'
            ? (en ? 'Singular point: $\\nabla F = \\vb{0}$. Two branches pass through the origin with tangents $y = \\pm x$: no neighborhood contains a single graph, either $y = g(x)$ or $x = h(y)$.' : 'Punto singular: $\\nabla F = \\vb{0}$. Por el origen pasan dos ramas con tangentes $y = \\pm x$: ningún entorno contiene una sola gráfica, ni $y = g(x)$ ni $x = h(y)$.')
            : (en ? 'Singular point: $\\nabla F = \\vb{0}$. The folium crosses itself with horizontal and vertical tangents: neither $y = g(x)$ nor $x = h(y)$ describes the curve near the origin.' : 'Punto singular: $\\nabla F = \\vb{0}$. El folium se corta a sí mismo con tangentes horizontal y vertical: ni $y = g(x)$ ni $x = h(y)$ describen la curva cerca del origen.'),
      };
    if (mode === 'x')
      return {
        tone: 'info' as const,
        text:
          key === 'cubic'
            ? (en ? '$F_y = 0$: the theorem does not provide differentiable $y = g(x)$, and indeed $g(x) = \\sqrt[3]{x}$ has infinite slope at 0. But $F_x \\neq 0$, so it does provide $x = h(y) = y^3$.' : '$F_y = 0$: el teorema no da $y = g(x)$ derivable, y de hecho $g(x) = \\sqrt[3]{x}$ tiene pendiente infinita en 0. Pero $F_x \\neq 0$, así que sí da $x = h(y) = y^3$.')
            : (en ? 'Vertical tangent: $F_y = 0$ and no $y = g(x)$ exists nearby (the curve has two heights on one side and none on the other). Since $F_x \\neq 0$, $x = h(y)$ exists.' : 'Tangente vertical: $F_y = 0$ y no existe $y = g(x)$ cerca (la curva tiene dos alturas a un lado y ninguna al otro). Como $F_x \\neq 0$, sí existe $x = h(y)$.'),
      };
    return null;
  })();

  const H = narrow ? 300 : 400;
  return (
    <Widget
      locale={locale}
      onReset={() => choose(key)}
      hint={en ? "Drag the point along the curve or use the slider. Find where the highlighted branch changes color or disappears." : "Arrastra el punto por la curva o usa el deslizador. Busca los puntos donde la rama resaltada cambia de color o desaparece."}
      controls={
        <>
          <Select label={en ? "Curve" : "Curva"} value={key} options={KEYS.map((k) => ({ value: k, label: en ? ({ circle: 'Circle', lemniscate: 'Bernoulli lemniscate', folium: 'Descartes folium', cubic: 'Cubic y³ = x' } as const)[k] : CURVES[k].label }))} onChange={choose} />
          <LiveTex tex={curve.tex} />
          <Slider label={en ? "Traverse the curve" : "Recorrer la curva"} value={s} min={0} max={1} step={0.001} onChange={fromSlider} format={(v) => `${Math.round(v * 100)} %`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Point $(x, y)$" : "Punto $(x, y)$"} value={`(${num(p[0], 3)}, ${num(p[1], 3)})`} />
          <Readout label="$\nabla F = (F_x, F_y)$" value={`(${num(g[0], 3)}, ${num(g[1], 3)})`} />
          <Readout label={en ? "Slope $-F_x/F_y$" : "Pendiente $-F_x/F_y$"} value={mode === 'none' ? (en ? 'undefined' : 'no definida') : solveY ? num(slope, 3) : '∞ (vertical)'} emphasis={mode !== 'none'} />
          <Readout label="Local $y = g(x)$" value={solveY ? (en ? 'yes' : 'sí') : 'no'} />
          <Readout label="Local $x = h(y)$" value={solveX ? (en ? 'yes' : 'sí') : 'no'} />
          {mode !== 'none' && <Readout label={mode === 'y' ? (en ? 'Branch over $x \\in$' : 'Rama sobre $x \\in$') : (en ? 'Branch over $y \\in$' : 'Rama sobre $y \\in$')} value={`[${num(lo, 2)}, ${num(hi, 2)}]`} />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={view.x} y={view.y} height={H} grid="major" ticks={!narrow} ariaLabel={en ? `Curve with local branch highlighted` : `Curva ${curve.label} con la rama local resaltada`}>
        {samples.map((seg, i) => (
          <Curve key={`c${key}${i}`} points={seg} color="var(--ink-3)" width={2} />
        ))}
        {branch.length > 1 && <Curve points={branch} color={branchColor} width={5} opacity={0.85} />}
        {!singular && <InfiniteLine point={p} direction={tangentDir} color="var(--ink-2)" width={1.25} dashed opacity={0.8} />}
        {curve.vertical.map((q, i) => (
          <PointMark key={`v${i}`} at={q} color={ROLE.e2} r={4.5} hollow />
        ))}
        {curve.singular.map((q, i) => (
          <PointMark key={`s${i}`} at={q} color={ROLE.v} r={5} hollow />
        ))}
        {curve.singular.map((q, i) => (
          <PlotText key={`st${i}`} at={q} offset={[0, 16]} style={{ fill: ROLE.v, fontSize: 11 }}>
            ∇F = 0
          </PlotText>
        ))}
        <Draggable value={p} onChange={(q) => setP(snap(projectToCurve(curve, samples, q)))} color={ROLE.u} r={7} name={en ? "point on the curve" : "punto sobre la curva"} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'branch $y = g(x)$ from the theorem' : 'rama $y = g(x)$ que da el teorema', color: ROLE.e1, kind: 'line' },
            { label: en ? 'branch $x = h(y)$' : 'rama $x = h(y)$', color: ROLE.e2, kind: 'line' },
            { label: en ? 'tangent' : 'tangente', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'vertical tangent ($F_y = 0$)' : 'tangente vertical ($F_y = 0$)', color: ROLE.e2, kind: 'dot' },
            { label: en ? 'singular point' : 'punto singular', color: ROLE.v, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
