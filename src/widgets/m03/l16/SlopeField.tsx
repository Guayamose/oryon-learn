import { useMemo, useState, type ReactElement } from 'react';
import {
  Widget,
  Plot,
  Curve,
  PointMark,
  Select,
  Toggle,
  Slider,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  LiveTex,
  ControlGroup,
  useNarrow,
  usePlot,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { compileExpr, solveBoth, num, tn, px, PlotText, type Fn2 } from './lib';

/*
  Interactivo 1 de m03-l16: campo de pendientes de x' = f(t, x).
  Pregunta: ¿qué dice el campo de pendientes sobre existencia, unicidad y duración de las soluciones?
  El lector elige una ecuación (o escribe la suya), hace clic en el plano para lanzar soluciones (RK4 hacia delante y
  hacia atrás) y lee lo que ocurre: con √|x| por el origen pasa una familia con dos parámetros de soluciones exactas
  (el integrador numérico solo ve una), con x² las soluciones explotan en t* = t₀ + 1/x₀, con la logística hay un
  equilibrio inestable y otro estable, y con cos t − x/2 todas las soluciones se juntan en una oscilación forzada.
*/

type Key = 'sqrt' | 'square' | 'logistic' | 'forced' | 'custom';

interface Preset {
  label: string;
  tex: string;
  f: Fn2;
  t: [number, number];
  x: [number, number];
  seeds: Vec2[];
  tone: 'info' | 'good' | 'warn';
  note: string;
}

const PRESETS: Record<Exclude<Key, 'custom'>, Preset> = {
  sqrt: {
    label: "x' = √|x|  (sin unicidad)",
    tex: "x' = \\sqrt{|x|}",
    f: (_t, x) => Math.sqrt(Math.abs(x)),
    t: [-3, 3],
    x: [-2.5, 3.5],
    seeds: [
      [-2, 1.2],
      [0, 0.6],
      [-2.5, -1],
    ],
    tone: 'warn',
    note: '$f(x) = \\sqrt{\\lvert x\\rvert}$ es continua pero no es Lipschitz en $0$: $f(x)/x = 1/\\sqrt{x}$ no está acotado. Por $(c, 0)$ pasa una familia de soluciones, y el integrador numérico solo ve una.',
  },
  square: {
    label: "x' = x²  (explosión)",
    tex: "x' = x^2",
    f: (_t, x) => x * x,
    t: [-2, 3],
    x: [-3, 3],
    seeds: [
      [0, 0.5],
      [0, 1],
      [0, 1.8],
      [0, -1],
    ],
    tone: 'info',
    note: '$f$ es Lipschitz en cada acotado, con constante $2R$ en $\\lvert x\\rvert \\le R$, pero no globalmente. Hay una sola solución por cada punto, $x(t) = x_0/(1 - x_0 t)$, y explota en $t^* = 1/x_0$.',
  },
  logistic: {
    label: "x' = x(1 − x)  (logística)",
    tex: "x' = x(1 - x)",
    f: (_t, x) => x * (1 - x),
    t: [-2, 8],
    x: [-1, 2],
    seeds: [
      [0, 0.1],
      [0, 0.5],
      [0, 1.6],
      [0, -0.15],
    ],
    tone: 'good',
    note: 'Dos equilibrios constantes: $x = 0$ inestable y $x = 1$ estable. Las rectas $x = 0$ y $x = 1$ no se pueden cruzar (unicidad), y las soluciones con $x_0 < 0$ explotan hacia $-\\infty$ en tiempo finito.',
  },
  forced: {
    label: "x' = cos t − x/2  (forzada)",
    tex: "x' = \\cos t - x/2",
    f: (t, x) => Math.cos(t) - x / 2,
    t: [0, 14],
    x: [-3.5, 3.5],
    seeds: [
      [0, -3],
      [0, 0],
      [0, 3],
    ],
    tone: 'good',
    note: '$f$ es globalmente Lipschitz en $x$ (constante $1/2$): todas las soluciones existen para todo $t$. Aquí además las diferencias entre soluciones decaen como $e^{-t/2}$ y todas se pegan a una misma oscilación.',
  },
};

const BOUND = 1e4;

/** Segmentos cortos con la pendiente de f en una rejilla, dibujados en píxeles para que la inclinación se vea bien. */
function SlopeSegments({ f, tDom, xDom, nx, ny }: { f: Fn2; tDom: [number, number]; xDom: [number, number]; nx: number; ny: number }) {
  const { sx, sy } = usePlot();
  const kappa = (sy(0) - sy(1)) / (sx(1) - sx(0)); // píxeles verticales por píxel horizontal para pendiente 1
  const segs: ReactElement[] = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const t = tDom[0] + ((i + 0.5) / nx) * (tDom[1] - tDom[0]);
      const x = xDom[0] + ((j + 0.5) / ny) * (xDom[1] - xDom[0]);
      const m = f(t, x);
      if (!Number.isFinite(m)) continue;
      const py = m * kappa;
      const norm = Math.hypot(1, py);
      const half = 7;
      const dx = (half * 1) / norm;
      const dy = (half * py) / norm;
      const cx = sx(t);
      const cy = sy(x);
      segs.push(<line key={`${i}-${j}`} x1={px(cx - dx)} y1={px(cy + dy)} x2={px(cx + dx)} y2={px(cy - dy)} stroke="var(--ink-3)" strokeWidth={1.2} strokeLinecap="round" opacity={0.75} />);
    }
  }
  return <g>{segs}</g>;
}

const sqrtBranch = (t: number, c1: number, c2: number) => (t < c1 ? -((c1 - t) ** 2) / 4 : t <= c2 ? 0 : (t - c2) ** 2 / 4);

function curveOf(fn: (t: number) => number, a: number, b: number, n = 160): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = a + ((b - a) * i) / n;
    pts.push([t, fn(t)]);
  }
  return pts;
}

export default function SlopeField({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('sqrt');
  const [expr, setExpr] = useState('x - t');
  const [seeds, setSeeds] = useState<Vec2[]>(PRESETS.sqrt.seeds);
  const [showField, setShowField] = useState(true);
  const [showFamily, setShowFamily] = useState(true);
  const [c1, setC1] = useState(-1);
  const [len, setLen] = useState(1.2);

  const compiled = useMemo(() => (key === 'custom' ? compileExpr(expr) : null), [key, expr]);
  const customOk = compiled && 'f' in compiled ? compiled.f : null;
  const preset = key === 'custom' ? null : PRESETS[key];
  const f: Fn2 = preset ? preset.f : customOk ?? (() => 0);
  const tDom: [number, number] = preset ? preset.t : [-3, 5];
  const xDom: [number, number] = preset ? preset.x : [-3, 3];

  const sols = useMemo(() => seeds.map(([t0, x0]) => ({ t0, x0, ...solveBoth(f, t0, x0, tDom[0], tDom[1], BOUND) })), [seeds, f, tDom[0], tDom[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const last = sols[sols.length - 1];

  const choose = (k: Key) => {
    setKey(k);
    setSeeds(k === 'custom' ? [[0, 1]] : PRESETS[k].seeds);
  };
  const reset = () => {
    setKey('sqrt');
    setSeeds(PRESETS.sqrt.seeds);
    setShowField(true);
    setShowFamily(true);
    setC1(-1);
    setLen(1.2);
    setExpr('x - t');
  };
  const c2 = c1 + len;


  let blowText = en ? 'no data' : 'sin datos';
  let blowDetail = '';
  if (last) {
    const parts: string[] = [];
    if (last.fwd.escaped) parts.push(`${en ? 'blows up forward at' : 'explota hacia delante en'} $t \\approx ${tn(last.fwd.tStop, 3)}$`);
    if (last.bwd.escaped) parts.push(`${en ? 'blows up backward at' : 'explota hacia atrás en'} $t \\approx ${tn(last.bwd.tStop, 3)}$`);
    blowText = parts.length ? parts.join(en ? ' and ' : ' y ') : (en ? 'exists throughout the window' : 'existe en toda la ventana');
    if (key === 'square' && last.x0 > 0.02) blowDetail = `${en ? 'Theory' : 'Teoría'}: $t^* = t_0 + 1/x_0 = ${tn(last.t0 + 1 / last.x0, 3)}$`;
    if (key === 'square' && last.x0 < -0.02) blowDetail = `${en ? 'Theory: blows up backward at' : 'Teoría: hacia atrás explota en'} $t = t_0 + 1/x_0 = ${tn(last.t0 + 1 / last.x0, 3)}$`;
  }

  const familyC = [-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4];

  return (
    <Widget
      locale={locale}
      layout="side"
      onReset={reset}
      hint={en ? "Click the plane to launch a solution from that point. With $\\sqrt{|x|}$, move $c_1$ and the duration of the zero segment." : "Haz clic en el plano para lanzar una solución desde ese punto. Con $\\sqrt{|x|}$, mueve $c_1$ y la duración del tramo en cero."}
      controls={
        <>
          <Select
            label={en ? "Equation" : "Ecuación"}
            value={key}
            options={[
              ...(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((k) => ({ value: k as Key, label: en ? ({ sqrt: "x' = √|x| (nonunique)", square: "x' = x² (blow-up)", logistic: "x' = x(1 − x) (logistic)", forced: "x' = cos t − x/2 (forced)" } as const)[k] : PRESETS[k].label })),
              { value: 'custom' as Key, label: en ? 'Write your own…' : 'Escribe la tuya…' },
            ]}
            onChange={choose}
          />
          {key === 'custom' && (
            <label style={{ display: 'grid', gap: 4, fontFamily: 'var(--font-sans)', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
              <span>
                <RichText text="$f(t, x)$ =" />
              </span>
              <input
                type="text"
                value={expr}
                onChange={(e) => setExpr(e.target.value)}
                spellCheck={false}
                aria-label={en ? "Expression for f in t and x" : "Expresión de f en t y x"}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '0.35rem 0.5rem',
                  borderRadius: 'var(--r-sm)',
                  borderWidth: 1,
                  borderStyle: 'solid',
                  borderColor: compiled && 'error' in compiled ? 'var(--viz-8)' : 'var(--line-strong)',
                  background: 'var(--viz-surface)',
                  color: 'var(--ink)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 'var(--text-sm)',
                }}
              />
              <span style={{ color: compiled && 'error' in compiled ? 'var(--ink)' : 'var(--ink-3)' }}>
                {compiled && 'error' in compiled ? compiled.error : 'Usa t, x, + − * / ^, sin, cos, exp, abs, sqrt…'}
              </span>
            </label>
          )}
          <Toggle label={en ? "Slope field" : "Campo de pendientes"} checked={showField} onChange={setShowField} />
          {key === 'sqrt' && (
            <ControlGroup title={en ? "Solutions waiting at equilibrium" : "Soluciones que esperan en el equilibrio"}>
              <Toggle label={en ? "Family $\\operatorname{sgn}(t - c)(t - c)^2/4$" : "Familia $\\operatorname{sgn}(t - c)(t - c)^2/4$"} checked={showFamily} onChange={setShowFamily} />
              <Slider label={en ? "$c_1$: reaches $0$" : "$c_1$: llega a $0$"} value={c1} min={-2.5} max={2} step={0.05} onChange={setC1} format={(v) => num(v, 2)} color={ROLE.w} />
              <Slider label={en ? "$c_2 - c_1$: waits at $0$" : "$c_2 - c_1$: espera en $0$"} value={len} min={0} max={3} step={0.05} onChange={setLen} format={(v) => num(v, 2)} color={ROLE.w} />
            </ControlGroup>
          )}
          <Button onClick={() => setSeeds([])}>{en ? 'Clear solutions' : 'Borrar soluciones'}</Button>
        </>
      }
      readouts={
        <>
          {preset ? <LiveTex tex={preset.tex} /> : <Readout label="$x'$ =" value={expr} />}
          <Readout label={en ? "Solutions launched" : "Soluciones lanzadas"} value={String(sols.length)} />
          {last && <Readout label={en ? "Last point $(t_0, x_0)$" : "Último punto $(t_0, x_0)$"} value={`(${num(last.t0, 2)}, ${num(last.x0, 2)})`} tex={false} />}
          {last && (
            <Callout tone={last.fwd.escaped || last.bwd.escaped ? 'warn' : 'info'}>
              <RichText text={`${en ? 'Last solution' : 'Última solución'}: ${blowText}.${blowDetail ? ' ' + blowDetail + '.' : ''}`} />
            </Callout>
          )}
          {key === 'sqrt' && (
            <>
              <Readout label={en ? "Magenta solution" : "Solución magenta"} value={String.raw`c_1 = ${tn(c1)},\ c_2 = ${tn(c2)}`} tex />
              <Readout label={en ? "Passes through the origin?" : "¿Pasa por el origen?"} value={c1 <= 1e-9 && c2 >= -1e-9 ? (en ? 'yes (c₁ ≤ 0 ≤ c₂)' : 'sí (c₁ ≤ 0 ≤ c₂)') : 'no'} tex={false} />
            </>
          )}
          {preset && (
            <Callout tone={preset.tone}>
              <RichText text={en ? ({ sqrt: '$f(x) = \\sqrt{\\lvert x\\rvert}$ is continuous but not Lipschitz at $0$: $f(x)/x = 1/\\sqrt{x}$ is unbounded. A family of solutions passes through $(c,0)$; the numerical integrator sees only one.', square: '$f$ is Lipschitz on every bounded set, with constant $2R$ on $\\lvert x\\rvert \\le R$, but not globally. One solution passes through each point, $x(t) = x_0/(1 - x_0 t)$, and blows up at $t^* = 1/x_0$.', logistic: 'Two constant equilibria: $x = 0$ unstable and $x = 1$ stable. The lines $x = 0$ and $x = 1$ cannot be crossed (uniqueness), and solutions with $x_0 < 0$ blow up toward $-\\infty$ in finite time.', forced: '$f$ is globally Lipschitz in $x$ (constant $1/2$): every solution exists for all $t$. Here differences between solutions also decay as $e^{-t/2}$ and all approach the same oscillation.' } as const)[key as keyof typeof PRESETS] : preset.note} />
            </Callout>
          )}
          {key === 'custom' && customOk && (
            <Callout tone="info">
              <RichText text={en ? "If $f$ is continuous but not Lipschitz in $x$ (roots, absolute values with exponent less than 1), look for points where two solutions touch." : "Si $f$ es continua pero no Lipschitz en $x$ (raíces, valores absolutos con exponente menor que 1), busca puntos donde dos soluciones se toquen."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot
          x={tDom}
          y={xDom}
          equal={false}
          aspect={narrow ? 0.9 : 0.68}
          grid={false}
          xLabel="t"
          yLabel="x"
          margin={{ left: 30, bottom: 26, top: 10, right: 12 }}
          ariaLabel={en ? "Slope field and solutions" : "Campo de pendientes y soluciones"}
          onClick={(p) => {
            if (!customOk && key === 'custom') return;
            setSeeds((s) => [...s.slice(-11), [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]]);
          }}
        >
          {showField && <SlopeSegments f={f} tDom={tDom} xDom={xDom} nx={narrow ? 14 : 22} ny={narrow ? 14 : 15} />}
          {key === 'sqrt' && showFamily && familyC.map((c) => <Curve key={c} points={curveOf((t) => sqrtBranch(t, c, c), tDom[0], tDom[1])} color={ROLE.truth} width={1.2} dashed opacity={0.55} />)}
          {key === 'sqrt' && <Curve points={curveOf((t) => sqrtBranch(t, c1, c2), tDom[0], tDom[1])} color={ROLE.w} width={3.2} />}
          {sols.map((s, i) => (
            <g key={i}>
              <Curve points={s.pts} color={i === sols.length - 1 ? ROLE.e1 : ROLE.u} width={i === sols.length - 1 ? 2.8 : 2.2} opacity={i === sols.length - 1 ? 1 : 0.85} />
              <PointMark at={[s.t0, s.x0]} color={i === sols.length - 1 ? ROLE.e1 : ROLE.u} r={4.5} />
            </g>
          ))}
          {key === 'logistic' && (
            <>
              <PlotText at={[7.9, 1.08]} anchor="end">
                {en ? 'stable equilibrium x = 1' : 'equilibrio estable x = 1'}
              </PlotText>
              <PlotText at={[7.9, 0.08]} anchor="end">
                {en ? 'unstable equilibrium x = 0' : 'equilibrio inestable x = 0'}
              </PlotText>
            </>
          )}
          {key === 'square' && (
            <PlotText at={[2.9, 0.35]} anchor="end">
              {en ? 'blow up at t* = t₀ + 1/x₀' : 'explotan en t* = t₀ + 1/x₀'}
            </PlotText>
          )}
        </Plot>
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              ...(showField ? [{ label: en ? 'slope $f(t, x)$' : 'pendiente $f(t, x)$', color: 'var(--ink-3)', kind: 'line' as const }] : []),
              { label: en ? 'launched solutions (RK4)' : 'soluciones lanzadas (RK4)', color: ROLE.u, kind: 'line' as const },
              { label: en ? 'the latest' : 'la última', color: ROLE.e1, kind: 'line' as const },
              ...(key === 'sqrt' ? [{ label: en ? 'exact solutions without waiting' : 'soluciones exactas sin espera', color: ROLE.truth, kind: 'dash' as const }, { label: en ? 'the one waiting at 0 from c₁ to c₂' : 'la que espera en 0 de c₁ a c₂', color: ROLE.w, kind: 'line' as const }] : []),
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
