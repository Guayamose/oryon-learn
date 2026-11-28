import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { Widget, Segmented, Select, Toggle, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { Frame, makeScale, makeRng, pathD, r2, num, compact, useElementWidth, type ScaleKind } from './lib';

/*
  Interactivo de m00-l11: lo que la escala lineal esconde.
  Pregunta: ¿qué estructura de una curva de pérdida solo aparece al cambiar de escala?
  Cinco curvas simuladas de 10⁴ pasos: una ley de potencia pura, otra con suelo irreducible, una convergencia
  geométrica (descenso por gradiente en un problema fuertemente convexo), un pico en los primeros pasos y una
  inestabilidad tardía. El lector alterna entre ejes lineales, semilogarítmico en y, logarítmico en x y log-log, y
  descubre qué forma se vuelve recta en cada uno. Las lecturas dan, en el punto del cursor, la pendiente local en
  log-log (el exponente) y en semilog (la tasa geométrica).
*/

type Key = 'pow' | 'floor' | 'geo' | 'spike' | 'late';
type Scales = 'linlin' | 'linlog' | 'loglin' | 'loglog';

const FLOOR = 0.4;
const RHO = 0.9992;
const T_LATE = 3000;
const GROW = 2.3 / 7000;

const DEF: Record<Key, { label: string; color: string; f: (t: number) => number; noise: number }> = {
  pow: { label: 'ley de potencia', color: 'var(--viz-1)', f: (t) => 3 * t ** -0.5, noise: 0.05 },
  floor: { label: 'potencia con suelo', color: 'var(--viz-3)', f: (t) => FLOOR + 3 * t ** -0.5, noise: 0.02 },
  geo: { label: 'convergencia geométrica', color: 'var(--viz-2)', f: (t) => 3 * RHO ** (t - 1), noise: 0 },
  spike: { label: 'pico temprano', color: 'var(--viz-7)', f: (t) => 2.4 * t ** -0.4 * (1 + 30 * Math.exp(-(((Math.log10(t) - Math.log10(12)) / 0.22) ** 2))), noise: 0.05 },
  late: { label: 'inestabilidad tardía', color: 'var(--viz-8)', f: (t) => 3.5 * t ** -0.75 * (t > T_LATE ? Math.exp((t - T_LATE) * GROW) : 1), noise: 0.05 },
};
const KEYS: Key[] = ['pow', 'floor', 'geo', 'spike', 'late'];

const NPTS = 420;
const TS = Array.from({ length: NPTS }, (_, i) => 10 ** ((4 * i) / (NPTS - 1)));

/** Curvas con ruido multiplicativo autocorrelado (como una pérdida registrada con media móvil), deterministas. */
function simulate() {
  const out = {} as Record<Key, number[]>;
  KEYS.forEach((k, j) => {
    const rng = makeRng(101 + 17 * j);
    let e = 0;
    out[k] = TS.map((t) => {
      e = 0.8 * e + 0.6 * rng.normal();
      return DEF[k].f(t) * Math.exp(DEF[k].noise * e);
    });
  });
  return out;
}

const LIN_Y: [number, number] = [0, 3.5];
const LOG_Y: [number, number] = [3e-4, 60];
const LIN_X: [number, number] = [0, 10000];
const LOG_X: [number, number] = [1, 10000];

const MSG: Partial<Record<Key, Partial<Record<Scales, string>>>> = {
  pow: {
    linlin: 'Desde $t \\approx 2000$ parece estancada. No lo está: cada vez que $t$ se multiplica por 10, la pérdida se divide por $\\sqrt{10} \\approx 3.2$.',
    loglog: 'Una recta en log-log es una ley de potencia: $\\log L = \\log a - \\alpha \\log t$. La pendiente es el exponente, $-\\alpha = -0.5$.',
    linlog: 'En semilog se curva: decrece, pero más despacio que cualquier exponencial.',
  },
  floor: {
    loglog: 'Se dobla hacia una asíntota horizontal: hay un suelo $L_\\infty$ que ninguna cantidad de pasos rebaja. Activa «Restar el suelo»: $L - L_\\infty$ vuelve a ser una recta.',
    linlin: 'En lineal no se distingue de la ley de potencia pura salvo por la altura final.',
  },
  geo: {
    linlog: 'Una recta en semilog es una convergencia geométrica: $L_t = L_0\\,\\rho^{t}$ y la pendiente es $\\log_{10}\\rho$ por paso. Es la convergencia «lineal» del descenso por gradiente en un problema fuertemente convexo.',
    loglog: 'En log-log se desploma: decae más rápido que cualquier potencia de $t$.',
    linlin: 'En lineal se confunde con la ley de potencia: ambas «bajan y se aplanan».',
  },
  spike: {
    linlin: 'El pico está ahí, en los pasos 5 a 30, pero ocupa el primer 0.3 % del eje y además se sale del límite fijado en $y$.',
    loglin: 'El eje $x$ logarítmico da el mismo espacio a los pasos 1 a 10 que a 1000 a 10 000: aparece un pico de pérdida temprano, típico de una tasa de aprendizaje sin calentamiento.',
    loglog: 'El pico multiplica la pérdida por 30 durante unos pocos pasos y luego la curva se recupera: invisible en lineal, evidente aquí.',
  },
  late: {
    linlin: 'Parece la mejor curva: pegada a cero al final. Pero en $y$ lineal los valores entre 0.01 y 0.1 ocupan unos pocos píxeles.',
    linlog: 'Desde $t = 3000$ la pérdida crece de forma exponencial: un entrenamiento que empieza a divergir. En lineal era una línea plana sobre el cero.',
    loglog: 'La recta de pendiente $-0.75$ se rompe en $t = 3000$ y la curva sube: el entrenamiento se está desestabilizando.',
  },
};

const LABEL_EN: Record<Key, string> = { pow: 'power law', floor: 'power law with floor', geo: 'geometric convergence', spike: 'early spike', late: 'late instability' };
const MSG_EN: Partial<Record<Key, Partial<Record<Scales, string>>>> = {
  pow: {
    linlin: String.raw`From $t \approx 2000$ it looks stalled. It is not: every tenfold increase in $t$ divides loss by $\sqrt{10} \approx 3.2$.`,
    loglog: String.raw`A straight line on log-log axes is a power law: $\log L = \log a - \alpha \log t$. Its slope is the exponent, $-\alpha = -0.5$.`,
    linlog: 'It curves on semilog axes: decreasing, but more slowly than any exponential.',
  },
  floor: {
    loglog: String.raw`It bends toward a horizontal asymptote: floor $L_\infty$ cannot be reduced by more steps. Enable “Subtract floor”: $L - L_\infty$ becomes straight again.`,
    linlin: 'On linear axes it differs from the pure power law mainly in final height.',
  },
  geo: {
    linlog: String.raw`A straight semilog line is geometric convergence: $L_t = L_0\,\rho^{t}$ with slope $\log_{10}\rho$ per step. This is gradient descent's “linear” convergence on a strongly convex problem.`,
    loglog: String.raw`It plunges on log-log axes: it decays faster than any power of $t$.`,
    linlin: 'On linear axes it resembles the power law: both decrease and flatten.',
  },
  spike: {
    linlin: String.raw`The spike occurs at steps 5–30, but occupies the first 0.3% of the axis and exceeds the fixed $y$ limit.`,
    loglin: String.raw`A logarithmic $x$ axis gives steps 1–10 the same space as 1000–10,000: an early loss spike appears, typical of a learning rate without warmup.`,
    loglog: 'The spike multiplies loss by 30 for a few steps, then the curve recovers: invisible on linear axes, obvious here.',
  },
  late: {
    linlin: String.raw`It seems best, near zero at the end. But on linear $y$ values from 0.01 to 0.1 occupy only a few pixels.`,
    linlog: String.raw`From $t = 3000$ loss grows exponentially: training begins to diverge. On linear axes it looked flat at zero.`,
    loglog: String.raw`The line of slope $-0.75$ breaks at $t = 3000$ and rises: training is becoming unstable.`,
  },
};

export default function LogScaleReveal({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [scales, setScales] = useState<Scales>('linlin');
  const [focus, setFocus] = useState<Key>('late');
  const [sub, setSub] = useState(false);
  const [cursor, setCursor] = useState(6000);
  const [ref, w] = useElementWidth<HTMLDivElement>(600);
  const svgRef = useRef<SVGSVGElement>(null);
  const data = useMemo(simulate, []);

  const W = Math.max(300, w);
  const narrow = W < 480;
  const H = narrow ? 300 : 340;
  const m = { l: narrow ? 42 : 50, r: 12, t: 26, b: 44 };
  const xKind: ScaleKind = scales === 'loglin' || scales === 'loglog' ? 'log' : 'lin';
  const yKind: ScaleKind = scales === 'linlog' || scales === 'loglog' ? 'log' : 'lin';
  const X = makeScale(xKind, xKind === 'log' ? LOG_X : LIN_X, [m.l, W - m.r]);
  const Y = makeScale(yKind, yKind === 'log' ? LOG_Y : LIN_Y, [H - m.b, m.t]);
  const clipY = (v: number) => Math.min(H - m.b + 2, Math.max(m.t - 2, v));

  const val = (k: Key, v: number) => (k === 'floor' && sub ? v - FLOOR : v);
  const fClean = (k: Key, t: number) => val(k, DEF[k].f(t));

  const paths = useMemo(() => {
    const out = {} as Record<Key, string>;
    for (const k of KEYS)
      out[k] = pathD(
        TS.map((t, i) => {
          const v = val(k, data[k][i]);
          if (yKind === 'log' && v <= 0) return [NaN, NaN];
          return [X(t), clipY(Y(v))];
        }),
      );
    return out;
  }, [data, scales, sub, W]); // eslint-disable-line react-hooks/exhaustive-deps

  // pendientes locales en el cursor, con la curva sin ruido
  const t = cursor;
  const h = 1e-3;
  const L = fClean(focus, t);
  const slopeLogLog = (Math.log(fClean(focus, t * (1 + h))) - Math.log(fClean(focus, t * (1 - h)))) / (Math.log(1 + h) - Math.log(1 - h));
  const slopeSemi = ((Math.log10(fClean(focus, t + 1)) - Math.log10(fClean(focus, t - 1))) / 2) * 1000;

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const tt = X.inv(Math.min(W - m.r, Math.max(m.l, px)));
    setCursor(Math.round(Math.min(9990, Math.max(1.5, tt)) * 10) / 10);
  };

  const messages = en ? MSG_EN : MSG;
  const msg = messages[focus]?.[scales] ?? (scales === 'linlin' ? (en ? 'Try the other scales: which makes this curve straight?' : 'Prueba las otras escalas: ¿cuál convierte esta curva en una recta?') : (en ? 'These scales do not straighten the highlighted curve. Try another.' : 'Esta combinación de escalas no endereza la curva destacada. Prueba otra.'));
  const pt = [X(t), Y(Math.max(val(focus, DEF[focus].f(t)), 1e-12))];

  const txt = { fill: 'var(--ink-2)', fontSize: 12, fontWeight: 600, fontFamily: 'var(--font-sans)' } as const;

  return (
    <Widget
      onReset={() => {
        setScales('linlin');
        setFocus('late');
        setSub(false);
        setCursor(6000);
      }}
      hint={en ? 'Change scales and select a highlighted curve. Move the pointer over the chart to read local slopes.' : 'Cambia las escalas y elige la curva destacada. Mueve el puntero sobre el gráfico para leer las pendientes locales.'}
      controls={
        <>
          <Segmented
            label={en ? 'Scales ($x$, $y$)' : 'Escalas ($x$, $y$)'}
            value={scales}
            onChange={setScales}
            options={[
              { value: 'linlin', label: en ? 'linear' : 'lineal' },
              { value: 'linlog', label: 'log $y$' },
              { value: 'loglin', label: 'log $x$' },
              { value: 'loglog', label: 'log-log' },
            ]}
          />
          <Select label={en ? 'Highlighted curve' : 'Curva destacada'} value={focus} onChange={setFocus} options={KEYS.map((k) => ({ value: k, label: en ? LABEL_EN[k] : DEF[k].label }))} />
          <Toggle label={en ? `Subtract floor L∞ = ${FLOOR}` : `Restar el suelo L∞ = ${FLOOR}`} checked={sub} onChange={setSub} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Step $t$' : 'Paso $t$'} value={compact(t)} />
          <Readout label={en ? 'Loss at $t$' : 'Pérdida en $t$'} value={compact(L, 3)} color={DEF[focus].color} />
          <Readout label={en ? String.raw`Log-log slope $\frac{d \log L}{d \log t}$` : String.raw`Pendiente log-log $\frac{d \log L}{d \log t}$`} value={num(slopeLogLog, 2)} emphasis={scales === 'loglog'} />
          <Readout label={en ? String.raw`Semilog slope ($\log_{10} L$ per 1000 steps)` : String.raw`Pendiente semilog ($\log_{10} L$ por 1000 pasos)`} value={num(slopeSemi, 3)} emphasis={scales === 'linlog'} />
          <Callout tone={messages[focus]?.[scales] ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg
          ref={svgRef}
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          style={{ display: 'block', maxWidth: '100%', touchAction: 'pan-y' }}
          role="img"
          aria-label={en ? 'Five loss curves on the selected scale' : 'Cinco curvas de pérdida en la escala elegida'}
          onPointerMove={onMove}
          onPointerDown={onMove}
        >
          <defs>
            <clipPath id="lsr-clip">
              <rect x={m.l} y={m.t - 2} width={W - m.l - m.r} height={H - m.t - m.b + 4} />
            </clipPath>
          </defs>
          <Frame x={X} y={Y} xCount={narrow ? 4 : 6} xLabel={en ? 'step t' : 'paso t'} yLabel={en ? (sub ? 'loss (floor curve: L − L∞)' : 'loss') : (sub ? 'pérdida (curva con suelo: L − L∞)' : 'pérdida')} />
          <g clipPath="url(#lsr-clip)">
            {KEYS.filter((k) => k !== focus).map((k) => (
              <path key={k} d={paths[k]} fill="none" stroke={DEF[k].color} strokeWidth={1.5} opacity={0.45} strokeLinejoin="round" />
            ))}
            <path d={paths[focus]} fill="none" stroke={DEF[focus].color} strokeWidth={2.75} strokeLinejoin="round" />
          </g>
          {yKind === 'lin' && (
            <text x={W - m.r} y={m.t - 8} textAnchor="end" style={{ ...txt, fontWeight: 400, fontSize: 11, fill: 'var(--ink-3)' }}>
              ylim = (0, 3.5)
            </text>
          )}
          <line x1={r2(X(t))} x2={r2(X(t))} y1={m.t} y2={H - m.b} stroke="var(--ink-3)" strokeDasharray="4 3" />
          {pt[1] >= m.t && pt[1] <= H - m.b && <circle cx={r2(pt[0])} cy={r2(pt[1])} r={5} fill={DEF[focus].color} stroke="var(--viz-surface)" strokeWidth={1.5} />}
        </svg>
        <div style={{ marginTop: 4 }}>
          <Legend items={KEYS.map((k) => ({ label: `${en ? LABEL_EN[k] : DEF[k].label}${k === 'floor' && sub ? (en ? ' (minus floor)' : ' (menos el suelo)') : ''}`, color: DEF[k].color, kind: 'line' as const }))} />
        </div>
      </div>
    </Widget>
  );
}
