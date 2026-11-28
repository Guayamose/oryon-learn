import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Segment,
  PointMark,
  Polygon,
  Select,
  Segmented,
  Slider,
  Readout,
  Callout,
  RichText,
  LiveTex,
  LineChart,
  Player,
  useStepper,
  usePlot,
  useNarrow,
  num,
  r2,
} from '@/widgets/kit';
import { RACE, bisection, newton, secant, brent, refRoot, digits, empiricalOrder, type RaceKey, type Trace } from './lib';

/*
  Interactivo 2 de m09-l08: carrera de buscadores de raíces.
  Pregunta: ¿qué velocidad tiene cada método y qué garantiza?
  Bisección, Newton, secante y Brent (la variante de scipy.optimize.brentq, en lib.ts) resuelven la misma ecuación.
  Arriba, f con la construcción geométrica del método elegido en el paso actual y los iterados de los cuatro.
  Abajo, las cifras correctas frente a las evaluaciones de f (o las iteraciones): la bisección es una recta de
  pendiente log₁₀2 ≈ 0.3, la secante y Newton se curvan hacia abajo (orden 1.618 y 2). Todos los datos se
  calculan en vivo con los algoritmos de lib.ts, que reproducen los de las celdas de la lección.
*/

type M = 'bis' | 'newton' | 'secant' | 'brent';
const METHODS: { key: M; label: string; color: string }[] = [
  { key: 'bis', label: 'Bisección', color: 'var(--viz-7)' },
  { key: 'newton', label: 'Newton', color: 'var(--viz-1)' },
  { key: 'secant', label: 'Secante', color: 'var(--viz-2)' },
  { key: 'brent', label: 'Brent', color: 'var(--viz-3)' },
];
const MAX_EVALS = 64;
const MAX_ITERS = 40;

/** índice de iteración de cada iterado: bisección y Brent empiezan en 1, Newton en 0 (x₀), la secante en −1 (x₀) y 0 (x₁) */
function iterIndex(m: M, i: number) {
  if (m === 'newton') return i;
  if (m === 'secant') return i - 1;
  return i + 1;
}

function Rug({ items, y0 }: { items: { x: number; color: string }[]; y0: number }) {
  const { sx, sy, xDomain } = usePlot();
  return (
    <g>
      {items.map((it, j) => {
        if (!(it.x >= xDomain[0] && it.x <= xDomain[1])) return null;
        const cx = r2(sx(it.x));
        const cy = r2(sy(y0) + 9 + 9 * j);
        return (
          <g key={j}>
            <line x1={cx} x2={cx} y1={r2(sy(y0))} y2={cy} stroke={it.color} strokeWidth={1} opacity={0.6} />
            <circle cx={cx} cy={cy} r={3.6} fill={it.color} stroke="var(--viz-surface)" strokeWidth={1.2} />
          </g>
        );
      })}
    </g>
  );
}

export default function RootFinderRace({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const methodLabel = (label: string) => locale === 'en' ? label.replace('Bisección', 'Bisection').replace('Secante', 'Secant') : label;
  const failureText = (s: string) => locale === 'en' ? s.replace('el paso no está definido', 'step is undefined').replace('los iterados se escapan hacia el infinito', 'iterates escape to infinity').replace('la secante es horizontal', 'secant is horizontal') : s;
  const [key, setKey] = useState<RaceKey>('cubic');
  const [axis, setAxis] = useState<'evals' | 'iters'>('evals');
  const [show, setShow] = useState<M>('newton');
  const [x0, setX0] = useState(RACE.cubic.x0);
  const narrow = useNarrow();
  const p = RACE[key];
  const maxX = axis === 'evals' ? MAX_EVALS : MAX_ITERS;
  const stepper = useStepper(maxX + 1, { interval: 380 });
  // al abrir: una evaluación, para que se vean la tangente de Newton desde x₀ y el arranque de la secante antes de reproducir
  useEffect(() => stepper.setStep(1), []); // eslint-disable-line react-hooks/exhaustive-deps
  const s = stepper.step;

  const root = useMemo(() => refRoot(p.f, p.a, p.b), [p]);
  const traces = useMemo<Record<M, Trace>>(
    () => ({
      bis: bisection(p.f, p.a, p.b, 60),
      newton: newton(p.f, p.df, x0, 60),
      secant: secant(p.f, p.a, p.b, 80),
      brent: brent(p.f, p.a, p.b),
    }),
    [p, x0],
  );

  const xOf = (m: M, i: number) => (axis === 'evals' ? traces[m].evals[i] : iterIndex(m, i));
  /** último iterado disponible con el presupuesto actual (−1 si ninguno) */
  const current = (m: M) => {
    const t = traces[m];
    let idx = -1;
    for (let i = 0; i < t.xs.length; i++) if (xOf(m, i) <= s) idx = i;
    return idx;
  };

  const series = METHODS.map(({ key: m, label, color }) => {
    const t = traces[m];
    const pts: [number, number][] = [];
    for (let i = 0; i < t.xs.length; i++) {
      const xv = xOf(m, i);
      if (xv < 0 || xv > maxX) continue;
      pts.push([xv, Math.max(-2, digits(t.xs[i], root))]);
    }
    return { name: methodLabel(label), points: pts, color };
  });

  const stats = METHODS.map(({ key: m, label, color }) => {
    const t = traces[m];
    const i12 = t.xs.findIndex((x) => digits(x, root) >= 12);
    const order = m === 'bis' ? null : empiricalOrder(t.xs, root);
    const ci = current(m);
    return {
      m,
      label: methodLabel(label),
      color,
      now: ci >= 0 ? digits(t.xs[ci], root) : null,
      to12: i12 >= 0 ? (axis === 'evals' ? t.evals[i12] : iterIndex(m, i12)) : null,
      order,
      failure: t.failure,
    };
  });

  // dominio vertical de la gráfica de f
  const [ylo, yhi] = useMemo(() => {
    let lo = 0;
    let hi = 0;
    for (let i = 0; i <= 200; i++) {
      const x = p.view[0] + ((p.view[1] - p.view[0]) * i) / 200;
      const v = p.f(x);
      if (Number.isFinite(v)) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    }
    const pad = 0.12 * (hi - lo || 1);
    return [lo - pad * 2.2, hi + pad];
  }, [p]);

  // construcción geométrica del método elegido en el paso actual
  const geo = (() => {
    const t = traces[show];
    const i = current(show);
    const col = METHODS.find((q) => q.key === show)!.color;
    const out: ReactElement[] = [];
    if (show === 'bis' || show === 'brent') {
      const br = i >= 0 ? t.brackets?.[i] : ([p.a, p.b] as [number, number]);
      if (br) {
        const yb = ylo + 0.02 * (yhi - ylo);
        out.push(<Polygon key="br" points={[[br[0], yb], [br[1], yb], [br[1], yhi], [br[0], yhi]]} fill={col} fillOpacity={0.1} width={0} />);
        out.push(<Segment key="b0" from={[br[0], ylo]} to={[br[0], yhi]} color={col} width={1} dashed opacity={0.7} />);
        out.push(<Segment key="b1" from={[br[1], ylo]} to={[br[1], yhi]} color={col} width={1} dashed opacity={0.7} />);
      }
      if (i >= 0) out.push(<PointMark key="pt" at={[t.xs[i], p.f(t.xs[i])]} color={col} r={4.5} />);
    } else if (show === 'newton') {
      const xk = t.xs[Math.max(0, i)];
      const xn = t.xs[Math.max(0, i) + 1];
      if (xk !== undefined && Number.isFinite(xk)) {
        const fk = p.f(xk);
        out.push(<Segment key="v" from={[xk, 0]} to={[xk, fk]} color={col} width={1} dashed />);
        out.push(<PointMark key="pk" at={[xk, fk]} color={col} r={4.5} />);
        if (xn !== undefined) out.push(<Segment key="tg" from={[xk, fk]} to={[xn, 0]} color={col} width={1.75} />);
        else {
          const d = p.df(xk);
          if (d !== 0) out.push(<Segment key="tg" from={[xk, fk]} to={[xk - fk / d, 0]} color={col} width={1.75} />);
        }
      }
    } else {
      const k = Math.max(1, i);
      const xa = t.xs[k - 1];
      const xb = t.xs[k];
      const xn = t.xs[k + 1];
      if (xa !== undefined && xb !== undefined) {
        const fa = p.f(xa);
        const fb = p.f(xb);
        out.push(<PointMark key="pa" at={[xa, fa]} color={col} r={3.5} hollow />);
        out.push(<PointMark key="pb" at={[xb, fb]} color={col} r={4.5} />);
        const target = xn !== undefined ? xn : fb !== fa ? xb - (fb * (xb - xa)) / (fb - fa) : xb;
        const far = Math.abs(target - xa) > Math.abs(target - xb) ? xa : xb;
        out.push(<Segment key="sc" from={[far, p.f(far)]} to={[target, 0]} color={col} width={1.75} />);
      }
    }
    return out;
  })();

  const rugItems = METHODS.map(({ key: m, color }) => {
    const i = current(m);
    return { x: i >= 0 ? traces[m].xs[i] : NaN, color };
  });

  const choose = (k: RaceKey) => {
    setKey(k);
    setX0(RACE[k].x0);
    stepper.setPlaying(false);
    stepper.setStep(maxX);
  };

  const shownStat = stats.find((q) => q.m === show)!;
  const brentKind = show === 'brent' && current('brent') >= 0 ? traces.brent.kinds?.[current('brent')] : undefined;

  return (
    <Widget locale={locale}
      onReset={() => {
        setKey('cubic');
        setX0(RACE.cubic.x0);
        setAxis('evals');
        setShow('newton');
        stepper.setPlaying(false);
        stepper.setStep(1);
      }}
      hint={tr("Elige una función y reproduce la carrera. La pendiente de cada curva de abajo es su velocidad: la bisección gana 0.3 cifras por evaluación; Newton y la secante, cada vez más.", "Choose a function and play the race. Each curve’s slope below is its speed: bisection gains 0.3 digits per evaluation; Newton and secant gain increasingly more.")}
      controls={
        <>
          <Select label={tr("Función", "Function")} value={key} options={(Object.keys(RACE) as RaceKey[]).map((k) => ({ value: k, label: locale === 'en' ? ({ cubic: 'x³ − 2x − 5 (Newton’s example)', cos: 'cos x − x', kepler: 'Kepler: E − 0.9 sin E − 0.3', atan: 'arctan x', cycle: 'x³ − 2x + 2 (cycle)', triple: '(x − 1)³ (triple root)' })[k] : RACE[k].label }))} onChange={choose} />
          <LiveTex tex={p.tex} />
          <Readout label={tr("Intervalo $[a, b]$ de bisección, secante y Brent", "Bracket $[a, b]$ for bisection, secant and Brent")} value={`[${num(p.a, 2)}, ${num(p.b, 2)}]`} />
          <Slider label={tr("$x_0$ de Newton", "Newton $x_0$")} value={x0} min={p.view[0]} max={p.view[1]} step={0.01} onChange={setX0} format={(v) => num(v, 2)} color="var(--viz-1)" />
          <Segmented label={tr("Construcción", "Construction")} value={show} options={METHODS.map((q) => ({ value: q.key, label: methodLabel(q.label) }))} onChange={setShow} />
          <Segmented
            label={tr("Eje horizontal", "Horizontal axis")}
            value={axis}
            options={[
              { value: 'evals', label: tr("Evaluaciones", "Evaluations") },
              { value: 'iters', label: tr("Iteraciones", "Iterations") },
            ]}
            onChange={(v) => {
              setAxis(v);
              stepper.setPlaying(false);
              stepper.setStep(v === 'evals' ? MAX_EVALS : MAX_ITERS);
            }}
          />
          <Player stepper={stepper} label={(k) => (axis === 'evals' ? `${k} ${tr('evaluaciones', 'evaluations')}` : `${tr('iteración', 'iteration')} ${k}`)} />
        </>
      }
      readouts={
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'max-content repeat(3, minmax(0, 1fr))', gap: '0.15rem 0.5rem', font: '500 0.78rem var(--font-sans)', color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
            <span />
            <span title={tr("cifras correctas en el paso actual", "correct digits at current step")}>{tr("cifras", "digits")}</span>
            <span title={tr("hasta 12 cifras correctas", "until 12 correct digits")}>{axis === 'evals' ? 'eval. 12c' : 'iter. 12c'}</span>
            <span>{tr("orden", "order")}</span>
            {stats.map((q) => (
              <Row key={q.m} q={q} locale={locale} />
            ))}
          </div>
          {brentKind && <Readout label={tr("Último paso de Brent", "Last Brent step")} value={brentKind === 'i' ? tr("interpolación", "interpolation") : tr("bisección", "bisection")} />}
          {shownStat.failure && (
            <Callout tone="warn">
              <RichText text={`${shownStat.label}: ${failureText(shownStat.failure)}.`} />
            </Callout>
          )}
          <Callout tone="info">
            <RichText text={locale === 'en' ? ({ cubic: 'Simple root and smooth function: Newton doubles the digits each step, and secant multiplies them by 1.6.', cos: 'The easy case: all converge; the difference is their evaluation count.', kepler: "Newton from E₀ = M starts where f' ≈ 0.14: its first step overshoots and takes time to enter the quadratic regime.", atan: 'From |x₀| > 1.39 each tangent sends Newton farther to the other side: it diverges. Brent cannot leave the interval.', cycle: 'From x₀ = 0 Newton jumps to 1 and back to 0 forever: an attracting 2-cycle.', triple: 'Triple root: Newton and secant fall to order 1, while Brent’s short but slow interpolation steps use about three times more evaluations than bisection.' })[key] : p.note} />
          </Callout>
        </>
      }
    >
      <Plot x={p.view} y={[ylo, yhi]} equal={false} height={narrow ? 210 : 250} grid ticks={!narrow} margin={{ left: 26 }} ariaLabel={tr("Gráfica de f con la construcción del método elegido", "Plot of f with the chosen method’s construction")}>
        <Segment from={[p.view[0], 0]} to={[p.view[1], 0]} color="var(--viz-axis)" width={1.25} />
        <FunctionGraph f={p.f} color="var(--ink-2)" width={2} />
        {geo}
        <Rug items={rugItems} y0={0} />
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <LineChart
          height={narrow ? 220 : 250}
          marker={s}
          series={series}
          x={{ label: axis === 'evals' ? tr("evaluaciones de f (Newton: f y f′ cuentan dos)", "f evaluations (Newton: f and f′ count as two)") : tr("iteración k", "iteration k"), domain: [0, maxX] }}
          y={{ label: tr("cifras correctas", "correct digits"), domain: [-2, 16] }}
        />
      </div>
    </Widget>
  );
}

function Row({ q, locale }: { q: { label: string; color: string; now: number | null; to12: number | null; order: number | null; failure?: string; m: M }; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  return (
    <>
      <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0, color: 'var(--ink)' }}>
        <span style={{ width: 10, height: 10, borderRadius: 5, background: q.color, flex: '0 0 auto' }} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{q.label}</span>
      </span>
      <span>{q.now === null ? '·' : q.now >= 15.9 ? '16' : num(Math.max(q.now, -99), 1)}</span>
      <span>{q.to12 === null ? tr("no llega", "not reached") : String(q.to12)}</span>
      <span>{q.m === 'bis' ? '1' : q.m === 'brent' ? tr("mixto", "mixed") : q.order === null ? '·' : num(q.order, 2)}</span>
    </>
  );
}
