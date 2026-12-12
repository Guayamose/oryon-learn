import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Segment,
  Polygon,
  PointMark,
  Draggable,
  Slider,
  Select,
  Readout,
  Legend,
  RichText,
  Callout,
  ROLE,
  num,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, sci, texSci } from './lib';

/*
  Interactivo 1 de m09-l03: la lupa del condicionamiento.
  Pregunta: ¿cuánto amplifica un problema f una perturbación relativa de su dato?
  El lector elige f y arrastra el dato x. Un intervalo de perturbación relativa fija [x(1 − δ), x(1 + δ)] (azul) se
  proyecta por la gráfica sobre el eje vertical (magenta). La lectura «ampliación medida» es
  (max |f(x') − f(x)| / |f(x)|) / δ, y para δ pequeño coincide con κ(x) = |x f'(x) / f(x)|. Debajo, log₁₀ κ en
  todo el dominio: las zonas peligrosas se ven antes de calcular nada.
*/

type FnKey = 'log' | 'tan' | 'sqrt' | 'sub' | 'root';

interface FnSpec {
  label: string;
  tex: string;
  f: (x: number) => number;
  df: (x: number) => number;
  /** dominio en que se puede arrastrar x */
  dom: [number, number];
  /** ventana del gráfico */
  view: { x: [number, number]; y: [number, number] };
  x0: number;
  kappaTex: string;
  note: string;
}

const FNS: Record<FnKey, FnSpec> = {
  log: {
    label: 'log x',
    tex: String.raw`f(x) = \log x`,
    f: Math.log,
    df: (x) => 1 / x,
    dom: [0.15, 3.6],
    view: { x: [-0.45, 3.8], y: [-2, 1.6] },
    x0: 1.12,
    kappaTex: String.raw`\kappa(x) = \dfrac{1}{\abs{\log x}}`,
    note: 'Cerca de $x = 1$ el resultado es casi cero y cualquier error relativo del dato se multiplica.',
  },
  tan: {
    label: 'tan x',
    tex: String.raw`f(x) = \tan x`,
    f: Math.tan,
    df: (x) => 1 / Math.cos(x) ** 2,
    dom: [0.08, 3.06],
    view: { x: [-0.4, 3.2], y: [-6, 6] },
    x0: 1.35,
    kappaTex: String.raw`\kappa(x) = \dfrac{2\abs{x}}{\abs{\sin 2x}}`,
    note: 'Explota cerca de $\\pi/2$ (polo) y cerca de $\\pi$ (cero de $\\tan$ con $x \\neq 0$).',
  },
  sqrt: {
    label: '√x',
    tex: String.raw`f(x) = \sqrt{x}`,
    f: Math.sqrt,
    df: (x) => 0.5 / Math.sqrt(x),
    dom: [0.05, 3.6],
    view: { x: [-0.45, 3.8], y: [-0.4, 2.2] },
    x0: 1.6,
    kappaTex: String.raw`\kappa(x) = \tfrac{1}{2}`,
    note: 'Condición $1/2$ en todo el dominio: la raíz cuadrada reduce a la mitad los errores relativos.',
  },
  sub: {
    label: 'x − 1',
    tex: String.raw`f(x) = x - 1`,
    f: (x) => x - 1,
    df: () => 1,
    dom: [-0.9, 3.4],
    view: { x: [-1, 3.6], y: [-2, 2.6] },
    x0: 1.3,
    kappaTex: String.raw`\kappa(x) = \dfrac{\abs{x}}{\abs{x - 1}}`,
    note: 'Restar un número cercano: el resultado es pequeño y hereda el error absoluto del dato. Es la cancelación.',
  },
  root: {
    label: 'raíz de x² − 2x + c',
    tex: String.raw`r(c) = 1 + \sqrt{1 - c}`,
    f: (c) => 1 + Math.sqrt(1 - c),
    df: (c) => -0.5 / Math.sqrt(1 - c),
    dom: [-2.8, 0.995],
    view: { x: [-3, 1.4], y: [-0.4, 3.4] },
    x0: 0.6,
    kappaTex: String.raw`\kappa(c) = \dfrac{\abs{c}}{2\sqrt{1 - c}\,(1 + \sqrt{1 - c})}`,
    note: 'Al acercarse $c$ a 1 las dos raíces chocan (raíz doble) y $r\'(c) \\to \\infty$.',
  },
};
const EN_NOTE: Record<FnKey, string> = {
  log: 'Near $x = 1$ the result is nearly zero and any relative input error is amplified.',
  tan: 'It explodes near $\\pi/2$ (pole) and near $\\pi$ (a zero of $\\tan$ with $x \\neq 0$).',
  sqrt: 'Condition $1/2$ throughout the domain: square root halves relative errors.',
  sub: 'Subtracting a nearby number gives a small result that inherits the input absolute error. This is cancellation.',
  root: 'As $c$ approaches 1 the two roots collide (double root) and $r\\prime(c) \\to \\infty$.',
};

const kappaOf = (s: FnSpec, x: number) => {
  const fx = s.f(x);
  if (fx === 0) return Infinity;
  return Math.abs((x * s.df(x)) / fx);
};

export default function ConditioningLens({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [key, setKey] = useState<FnKey>('log');
  const spec = FNS[key];
  const [x, setX] = useState(spec.x0);
  const [logDelta, setLogDelta] = useState(-1.7); // δ = 10^{-1.7} ≈ 2 %

  const delta = 10 ** logDelta;
  const xa = x * (1 - delta);
  const xb = x * (1 + delta);
  const lo = Math.min(xa, xb);
  const hi = Math.max(xa, xb);
  const fx = spec.f(x);

  // rango de f sobre el intervalo (muestreado: f puede no ser monótona en el intervalo, p. ej. tan con un polo)
  const proj = useMemo(() => {
    let mn = Infinity;
    let mx = -Infinity;
    let pole = false;
    const N = 200;
    let prev = NaN;
    for (let i = 0; i <= N; i++) {
      const t = lo + ((hi - lo) * i) / N;
      const v = spec.f(t);
      if (!Number.isFinite(v)) {
        pole = true;
        continue;
      }
      if (Number.isFinite(prev) && key === 'tan' && Math.sign(v) !== Math.sign(prev) && Math.abs(v - prev) > 5) pole = true;
      prev = v;
      mn = Math.min(mn, v);
      mx = Math.max(mx, v);
    }
    // el intervalo de la raíz no puede pasar de c = 1
    return { mn, mx, pole };
  }, [lo, hi, spec, key]);

  const outOfDomain = key === 'root' ? hi > 1 : key === 'log' || key === 'sqrt' ? lo <= 0 : false;
  const measured = proj.pole || outOfDomain ? Infinity : Math.max(Math.abs(proj.mx - fx), Math.abs(proj.mn - fx)) / Math.abs(fx) / delta;
  const kappa = kappaOf(spec, x);

  const reset = (k: FnKey = key) => {
    setX(FNS[k].x0);
    setLogDelta(-1.7);
  };

  // tira inferior: log10 κ en el dominio
  const kMax = 4;
  const kMin = -1;
  const logK = (t: number) => {
    const k = kappaOf(spec, t);
    if (!Number.isFinite(k)) return kMax;
    return Math.max(kMin, Math.min(kMax, Math.log10(Math.max(k, 1e-12))));
  };

  const { x: vx, y: vy } = spec.view;
  const yClamp = (v: number) => Math.max(vy[0] - 1, Math.min(vy[1] + 1, v));
  const projLo = yClamp(proj.mn);
  const projHi = yClamp(proj.mx);
  const xAxisY = Math.max(vy[0], Math.min(vy[1], 0));
  const yAxisX = Math.max(vx[0], Math.min(vx[1], 0));

  const status = (() => {
    if (english) {
      if (!Number.isFinite(kappa)) return { tone: 'warn' as const, text: String.raw`Here $f(x) = 0$ and $\kappa = \infty$: no relative digit of the result is reliable.` };
      if (kappa > 1e3) return { tone: 'warn' as const, text: String.raw`$\kappa \approx ` + texSci(kappa, 2) + `$: about ${num(Math.log10(kappa), 1)} of float64's 16 digits are lost.` };
      if (kappa > 10) return { tone: 'warn' as const, text: `Danger zone: a relative input error is multiplied by about ${Math.round(kappa)}, losing about ${num(Math.log10(kappa), 1)} digits.` };
      if (kappa <= 1) return { tone: 'good' as const, text: 'Well conditioned: the output relative error does not exceed the input relative error.' };
      return null;
    }
    if (!Number.isFinite(kappa)) return { tone: 'warn' as const, text: String.raw`Aquí $f(x) = 0$ y $\kappa = \infty$: ninguna cifra relativa del resultado es fiable.` };
    if (kappa > 1e3) return { tone: 'warn' as const, text: String.raw`$\kappa \approx ` + texSci(kappa, 2) + `$: se pierden unas ${num(Math.log10(kappa), 1)} de las 16 cifras de float64.` };
    if (kappa > 10) return { tone: 'warn' as const, text: `Zona peligrosa: un error relativo del dato sale multiplicado por unos ${Math.round(kappa)} y se pierden unas ${num(Math.log10(kappa), 1)} cifras.` };
    if (kappa <= 1) return { tone: 'good' as const, text: 'Bien condicionado: el error relativo de la salida no supera al del dato.' };
    return null;
  })();

  return (
    <Widget
      locale={locale}
      onReset={() => reset()}
      hint={english ? 'Drag input $x$ along the horizontal axis. For small $\\delta$, measured amplification agrees with $\\kappa(x)$.' : 'Arrastra el dato $x$ por el eje horizontal. Con $\\delta$ pequeño, la ampliación medida coincide con $\\kappa(x)$.'}
      controls={
        <>
          <Select
            label={english ? 'Problem' : 'Problema'}
            value={key}
            options={(Object.keys(FNS) as FnKey[]).map((k) => ({ value: k, label: english && k === 'root' ? 'root of x² − 2x + c' : FNS[k].label }))}
            onChange={(k) => {
              setKey(k);
              reset(k);
            }}
          />
          <Slider
            label={key === 'root' ? (english ? 'Input $c$' : 'Dato $c$') : (english ? 'Input $x$' : 'Dato $x$')}
            value={x}
            min={spec.dom[0]}
            max={spec.dom[1]}
            step={0.0005}
            onChange={setX}
            format={(v) => num(v, 4)}
          />
          <Slider label={english ? 'Relative perturbation $\\delta$' : 'Perturbación relativa $\\delta$'} value={logDelta} min={-4} max={-0.7} step={0.05} onChange={setLogDelta} format={(v) => `${sci(10 ** v, 2)}`} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Problem' : 'Problema'} value={spec.tex} tex />
          <Readout label={english ? 'Formula' : 'Fórmula'} value={spec.kappaTex} tex />
          <Readout label={english ? '$\\kappa$ at input' : '$\\kappa$ en el dato'} value={sci(kappa, 3)} color={ROLE.w} emphasis />
          <Readout label={english ? 'Measured amplification with $\\delta$' : 'Ampliación medida con $\\delta$'} value={Number.isFinite(measured) ? sci(measured, 3) : (english ? 'leaves domain or crosses a pole' : 'sale del dominio o cruza un polo')} />
          <Readout label={english ? 'Digits lost $\\approx \\log_{10}\\kappa$' : 'Cifras perdidas $\\approx \\log_{10}\\kappa$'} value={Number.isFinite(kappa) ? num(Math.max(0, Math.log10(kappa)), 1) : '∞'} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-3)' }}>
            <RichText text={english ? EN_NOTE[key] : spec.note} />
          </div>
        </>
      }
    >
      <Plot x={vx} y={vy} equal={false} height={narrow ? 280 : 340} grid="major" ariaLabel={english ? 'Function graph with input perturbation interval and its image' : 'Gráfica de la función con el intervalo de perturbación del dato y su imagen'}>
        {/* banda del dato y banda de la imagen */}
        <Polygon
          points={[
            [lo, vy[0]],
            [hi, vy[0]],
            [hi, vy[1]],
            [lo, vy[1]],
          ]}
          fill={ROLE.u}
          fillOpacity={0.1}
        />
        {Number.isFinite(projLo) && Number.isFinite(projHi) && !proj.pole && (
          <Polygon
            points={[
              [vx[0], projLo],
              [vx[1], projLo],
              [vx[1], projHi],
              [vx[0], projHi],
            ]}
            fill={ROLE.w}
            fillOpacity={0.12}
          />
        )}
        <FunctionGraph f={(t) => (t < spec.dom[0] - 0.12 || t > (key === 'root' ? 1 : spec.dom[1] + 0.2) ? NaN : spec.f(t))} color="var(--ink-2)" width={2} samples={700} />
        {/* segmentos de proyección */}
        {!proj.pole && (
          <>
            <Segment from={[lo, xAxisY]} to={[lo, yClamp(spec.f(lo))]} color={ROLE.u} width={1.25} dashed />
            <Segment from={[hi, xAxisY]} to={[hi, yClamp(spec.f(hi))]} color={ROLE.u} width={1.25} dashed />
            <Segment from={[lo, yClamp(spec.f(lo))]} to={[yAxisX, yClamp(spec.f(lo))]} color={ROLE.w} width={1.25} dashed />
            <Segment from={[hi, yClamp(spec.f(hi))]} to={[yAxisX, yClamp(spec.f(hi))]} color={ROLE.w} width={1.25} dashed />
          </>
        )}
        {/* intervalos sobre los ejes */}
        <Segment from={[lo, xAxisY]} to={[hi, xAxisY]} color={ROLE.u} width={6} opacity={0.85} />
        {!proj.pole && <Segment from={[yAxisX, projLo]} to={[yAxisX, projHi]} color={ROLE.w} width={6} opacity={0.85} />}
        {Number.isFinite(fx) && Math.abs(fx) < vy[1] + 1 && <PointMark at={[x, fx]} color="var(--ink-1)" r={4.5} />}
        <Draggable
          value={[x, xAxisY]}
          onChange={(p) => setX(Math.max(spec.dom[0], Math.min(spec.dom[1], p[0])))}
          constrain={(p) => [Math.max(spec.dom[0], Math.min(spec.dom[1], p[0])), xAxisY] as Vec2}
          color={ROLE.u}
          r={7}
          label={key === 'root' ? 'c' : 'x'}
          labelOffset={[-4, 22]}
          name={english ? 'input x' : 'dato x'}
        />
        <PlotText at={[vx[1], vy[1]]} anchor="end" offset={[-6, 12]}>
          {`${english ? 'max. relative output displacement' : 'desviación relativa máxima de salida'} / δ = ${Number.isFinite(measured) ? sci(measured, 3) : '∞'}`}
        </PlotText>
      </Plot>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0 0.1rem 0.25rem' }}>
        <RichText text={english ? '$\\log_{10}\\kappa$ throughout the domain: digits lost at each point' : '$\\log_{10}\\kappa$ en todo el dominio: las cifras que se pierden en cada punto'} />
      </div>
      <Plot x={[vx[0] - (narrow ? 0.16 : 0.1) * (vx[1] - vx[0]), vx[1]]} y={[kMin - 0.3, kMax + 0.5]} equal={false} height={narrow ? 110 : 130} grid={false} axes={false} ticks={false} margin={{ left: 34, right: 8, top: 6, bottom: 4 }} ariaLabel={english ? 'Logarithm of condition number over the domain' : 'Logaritmo del número de condición en el dominio'}>
        {[0, 1, 2, 3, 4].map((e) => (
          <g key={e}>
            <Segment from={[vx[0], e]} to={[vx[1], e]} color="var(--viz-grid)" width={1} />
            <PlotText at={[vx[0], e]} anchor="end" offset={[-4, 0]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
              {e === 4 ? '≥ 10⁴' : `10${['⁰', '¹', '²', '³'][e]}`}
            </PlotText>
          </g>
        ))}
        <Polygon
          points={[
            [vx[0], 1],
            [vx[1], 1],
            [vx[1], kMax + 0.2],
            [vx[0], kMax + 0.2],
          ]}
          fill="var(--viz-8)"
          fillOpacity={0.07}
        />
        <FunctionGraph f={(t) => (t < spec.dom[0] - 0.12 || t > (key === 'root' ? 1 : spec.dom[1] + 0.2) ? NaN : logK(t))} color={ROLE.w} width={2} samples={700} />
        <Segment from={[x, kMin - 0.3]} to={[x, kMax + 0.2]} color={ROLE.u} width={1.25} dashed />
        <PointMark at={[x, logK(x)]} color={ROLE.u} r={4.5} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: english ? 'perturbed input $x(1 \\pm \\delta)$' : 'dato perturbado $x(1 \\pm \\delta)$', color: ROLE.u, kind: 'line' },
            { label: english ? 'image of interval' : 'imagen del intervalo', color: ROLE.w, kind: 'line' },
            { label: english ? 'region with $\\kappa > 10$' : 'zona con $\\kappa > 10$', color: 'var(--viz-8)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
