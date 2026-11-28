import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Segment,
  FunctionGraph,
  Curve,
  PointMark,
  Select,
  Readout,
  Callout,
  RichText,
  Legend,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { sci, PlotText, ClientOnly } from './lib';

/*
  Interactivo 2 de m03-l05: telaraña de punto fijo.
  Pregunta: ¿cuándo converge x_{k+1} = g(x_k), a qué velocidad y qué pasa cuando no hay contracción?
  El lector elige g y arrastra x₀ por el eje horizontal; la telaraña anima las iteraciones (vertical hasta la gráfica,
  horizontal hasta la diagonal). Debajo, el error |x_k − x*| en escala logarítmica junto a la predicción
  |g'(x*)|^k: si |g'(x*)| < 1 la pendiente es log|g'(x*)| (convergencia lineal; en zigzag si g' < 0); en la logística
  con r = 3.5 aparece un ciclo de periodo 4 y con r = 3.9, caos; con g(x) = x/2 + 1/x (Newton para √2) g'(x*) = 0 y la
  convergencia es cuadrática: e_k / e_{k−1}² tiende a g''(x*)/2.
*/

type Key = 'cos' | 'log28' | 'log35' | 'log39' | 'newton';
interface Preset {
  label: string;
  tex: string;
  g: (x: number) => number;
  dg: (x: number) => number;
  dom: [number, number];
  xs: number;
  x0: number;
  /** límites de arrastre de x₀ */
  drag: [number, number];
}
const logi = (r: number) => (x: number) => r * x * (1 - x);
const PRESETS: Record<Key, Preset> = {
  cos: { label: 'cos x', tex: '\\cos x', g: Math.cos, dg: (x) => -Math.sin(x), dom: [0, 1.6], xs: 0.7390851332151607, x0: 0.15, drag: [0, 1.6] },
  log28: { label: 'Logística, r = 2.8', tex: '2.8\\,x(1 - x)', g: logi(2.8), dg: (x) => 2.8 * (1 - 2 * x), dom: [0, 1], xs: 1 - 1 / 2.8, x0: 0.08, drag: [0.01, 0.99] },
  log35: { label: 'Logística, r = 3.5', tex: '3.5\\,x(1 - x)', g: logi(3.5), dg: (x) => 3.5 * (1 - 2 * x), dom: [0, 1], xs: 1 - 1 / 3.5, x0: 0.68, drag: [0.01, 0.99] },
  log39: { label: 'Logística, r = 3.9 (caos)', tex: '3.9\\,x(1 - x)', g: logi(3.9), dg: (x) => 3.9 * (1 - 2 * x), dom: [0, 1], xs: 1 - 1 / 3.9, x0: 0.2, drag: [0.01, 0.99] },
  newton: { label: 'x/2 + 1/x (Newton para √2)', tex: '\\tfrac{x}{2} + \\tfrac{1}{x}', g: (x) => x / 2 + 1 / x, dg: (x) => 0.5 - 1 / (x * x), dom: [0.5, 3], xs: Math.SQRT2, x0: 2.9, drag: [0.55, 3] },
};

const K = 40;
const C_G = 'var(--viz-1)';
const C_W = 'var(--viz-5)';
const C_X = 'var(--viz-2)';

/** periodo mínimo p ≤ 8 con |x_k − x_{k−p}| pequeño al final de la órbita, o 0 si no lo hay */
function detectCycle(xs: number[]): number {
  const n = xs.length - 1;
  for (let p = 1; p <= 8; p++) {
    let ok = true;
    for (let j = 0; j < 6; j++) if (Math.abs(xs[n - j] - xs[n - j - p]) > 1e-6) ok = false;
    if (ok) return p;
  }
  return 0;
}

/** rota un ciclo para que empiece por su menor elemento, conservando el orden de la órbita */
function cycleFromMin(c: number[]): number[] {
  let m = 0;
  for (let i = 1; i < c.length; i++) if (c[i] < c[m]) m = i;
  return [...c.slice(m), ...c.slice(0, m)];
}

export default function ContractionCobweb({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<Key>('cos');
  const P = PRESETS[key];
  const [x0, setX0] = useState(P.x0);
  const stepper = useStepper(K + 1, { interval: 380, startAtEnd: true });
  const narrow = useNarrow();
  const k = stepper.step;

  const orbit = useMemo(() => {
    const xs = [x0];
    for (let i = 0; i < 400; i++) xs.push(P.g(xs[xs.length - 1]));
    return xs;
  }, [x0, P]);

  // |g'(x*)|; en Newton vale 0 exactamente (el redondeo de √2 daría ~1e−16)
  const q = key === 'newton' ? 0 : Math.abs(P.dg(P.xs));
  const errs = orbit.map((x) => Math.abs(x - P.xs));
  const floor = 1e-16;
  // seis cifras significativas: cos y sin pueden diferir en un ulp entre Node y el navegador, y cerca de x* la
  // cancelación en |x_k − x*| amplifica esa diferencia lo bastante para romper la hidratación de la gráfica
  const sig = (v: number) => Number(v.toPrecision(6));
  const errPts: [number, number][] = [];
  for (let i = 0; i <= K; i++) {
    errPts.push([i, sig(Math.max(errs[i], floor))]);
    if (errs[i] < floor) break;
  }
  const pred: [number, number][] = [];
  if (q > 1e-9) {
    for (let i = 0; i <= K; i++) {
      const v = errs[0] * q ** i;
      if (v < floor || v > 1e3) break;
      pred.push([i, sig(v)]);
    }
  }

  const cycle = key === 'log35' || key === 'log39' ? detectCycle(orbit) : 0;
  // último índice ≤ k en el que el cociente aún no está dominado por el redondeo
  const lastValid = (minPrev: number) => {
    for (let i = k; i >= 1; i--) if (errs[i - 1] > minPrev && errs[i] > 1e-15) return i;
    return 0;
  };
  const k1 = lastValid(1e-14);
  const k2 = lastValid(1e-6);
  const ratio = k1 >= 1 ? errs[k1] / errs[k1 - 1] : NaN;
  const ratio2 = k2 >= 1 ? errs[k2] / errs[k2 - 1] ** 2 : NaN;
  const atK = (i: number) => (i !== k && i >= 1 ? ` (k = ${i})` : '');

  // telaraña hasta el paso k
  const web: Vec2[] = [[orbit[0], P.dom[0]]];
  for (let i = 0; i < k; i++) {
    web.push([orbit[i], orbit[i + 1]]);
    web.push([orbit[i + 1], orbit[i + 1]]);
  }
  if (k === 0) web.push([orbit[0], orbit[0]]);

  const status = (() => {
    switch (key) {
      case 'cos':
        return { tone: 'good' as const, text: en ? `$|g'(x^*)| = \\sin x^* = ${sci(q)}$: each step multiplies error by this factor, and the cobweb spirals because $g' < 0$.` : `$|g'(x^*)| = \\sin x^* = ${sci(q)}$: cada paso multiplica el error por ese factor y la telaraña gira en espiral porque $g' < 0$.` };
      case 'log28':
        return { tone: 'good' as const, text: en ? `$g'(x^*) = 2 - r = −0.8$: convergence is slow and zigzagging. The error ratio tends to $0.8$.` : `$g'(x^*) = 2 - r = −0.8$: converge, pero despacio y en zigzag. El cociente de errores tiende a $0.8$.` };
      case 'log35':
        return {
          tone: 'warn' as const,
          text:
            cycle > 1
              ? (en ? `$|g'(x^*)| = 1.5 > 1$: the fixed point repels. The orbit enters cycle $${cycleFromMin(orbit.slice(orbit.length - cycle)).map((x) => x.toFixed(3)).join(' \\to ')}$: $g$ is not contractive near $x^*$.` : `$|g'(x^*)| = 1.5 > 1$: el punto fijo repele. La órbita cae en el ciclo $${cycleFromMin(orbit.slice(orbit.length - cycle)).map((x) => x.toFixed(3)).join(' \\to ')}$: $g$ no es contractiva cerca de $x^*$.`)
              : (en ? `$|g'(x^*)| = 1.5 > 1$: the fixed point repels and the orbit moves away: $g$ is not contractive near $x^*$.` : `$|g'(x^*)| = 1.5 > 1$: el punto fijo repele y la órbita se aleja de él: $g$ no es contractiva cerca de $x^*$.`),
        };
      case 'log39':
        return { tone: 'warn' as const, text: en ? `$|g'(x^*)| = 1.9$ and the orbit does not settle even into a cycle: it is chaotic. Change the third digit of $x_0$ and compare.` : `$|g'(x^*)| = 1.9$ y la órbita no se estabiliza ni en un ciclo: es caótica. Cambia $x_0$ en la tercera cifra y compara.` };
      default:
        return { tone: 'good' as const, text: en ? `$g'(\\sqrt 2) = 0$: convergence is quadratic and correct digits double each step. $e_k/e_{k-1}^2 \\to g''(x^*)/2 = 1/(2\\sqrt 2) \\approx 0.354$.` : `$g'(\\sqrt 2) = 0$: la convergencia es cuadrática y las cifras correctas se duplican en cada paso. $e_k/e_{k-1}^2 \\to g''(x^*)/2 = 1/(2\\sqrt 2) \\approx 0.354$.` };
    }
  })();

  const [a, b] = P.dom;
  return (
    <Widget
      locale={locale}
      onReset={() => {
        setX0(P.x0);
        stepper.setPlaying(false);
        stepper.setStep(K);
      }}
      hint={en ? 'Choose $g$, drag $x_0$ along the axis and play the cobweb. Compare error slope with $\\log|g\'(x^*)|$.' : 'Elige $g$, arrastra $x_0$ por el eje y reproduce la telaraña. Compara la pendiente del error con $\\log|g\'(x^*)|$.'}
      controls={
        <>
          <Select
            label={en ? 'Function g' : 'Función g'}
            value={key}
            options={(Object.keys(PRESETS) as Key[]).map((kk) => ({ value: kk, label: en ? PRESETS[kk].label.replace('Logística', 'Logistic').replace('caos', 'chaos').replace('Newton para', 'Newton for') : PRESETS[kk].label }))}
            onChange={(kk) => {
              setKey(kk);
              setX0(PRESETS[kk].x0);
              stepper.setPlaying(false);
              stepper.setStep(K);
            }}
          />
          <Player locale={locale} stepper={stepper} label={(st) => `k = ${st}`} />
        </>
      }
      readouts={
        <>
          <Readout label="$x_k$" value={sci(orbit[k])} />
          <Readout label="$e_k = |x_k - x^*|$" value={sci(errs[k])} emphasis />
          <Readout label={`$e_k / e_{k-1}$${atK(k1)}`} value={Number.isFinite(ratio) ? sci(ratio) : '·'} />
          {key === 'newton' && <Readout label={`$e_k / e_{k-1}^2$${atK(k2)}`} value={Number.isFinite(ratio2) ? sci(ratio2) : '·'} />}
          <Readout label={en ? '$x^*$ and $|g\'(x^*)|$' : '$x^*$ y $|g\'(x^*)|$'} value={`${sci(P.xs)},  ${sci(q)}`} />
          {cycle > 1 && <Readout label={en ? 'Final cycle period' : 'Periodo del ciclo final'} value={String(cycle)} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[a, b]} y={[a, b]} height={narrow ? 320 : 360} grid="major" ticks margin={{ left: 30, bottom: 6 }} ariaLabel={en ? 'Cobweb diagram of fixed-point iteration' : 'Diagrama de telaraña de la iteración de punto fijo'}>
            <Segment from={[a, a]} to={[b, b]} color="var(--ink-3)" width={1.25} />
            <FunctionGraph f={P.g} domain={[a, b]} color={C_G} width={2.5} />
            <Curve points={web} color={C_W} width={1.6} opacity={0.9} />
            {k > 0 && <PointMark at={[orbit[k], orbit[k]]} color={C_W} r={4.5} />}
            <PointMark at={[P.xs, P.xs]} color="var(--ink)" r={5} hollow />
            <PlotText at={[P.xs, P.xs]} offset={[22, 14]}>
              x*
            </PlotText>
            <PlotText at={[a + (b - a) * 0.05, a + (b - a) * 0.93]} anchor="start" style={{ fill: C_G }}>
              {`y = g(x)`}
            </PlotText>
            <Draggable
              value={[x0, a]}
              onChange={(pt) => {
                setX0(Math.min(P.drag[1], Math.max(P.drag[0], pt[0])));
                stepper.setPlaying(false);
              }}
              constrain={(pt) => [Math.min(P.drag[1], Math.max(P.drag[0], pt[0])), a]}
              color={C_X}
              r={7}
              label="x_0"
              labelOffset={[8, -22]}
              name={en ? 'initial point x0' : 'punto inicial x0'}
            />
          </Plot>
          <div style={{ marginTop: '0.4rem' }}>
            <Legend
              items={[
                { label: `$y = ${P.tex}$`, color: C_G, kind: 'line' },
                { label: '$y = x$', color: 'var(--ink-3)', kind: 'line' },
                { label: en ? 'cobweb: $x_k \\to g(x_k)$' : 'telaraña: $x_k \\to g(x_k)$', color: C_W, kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          {/* solo en cliente: los puntos finales de LineChart no se redondean y log10 puede diferir en el último bit
              entre Node y el navegador, lo que rompe la hidratación */}
          <ClientOnly minHeight={(narrow ? 220 : 300) + 30}>
          <LineChart
            height={narrow ? 220 : 300}
            marker={k}
            series={[
              { name: 'error |xₖ − x*|', points: errPts, color: C_W },
              ...(pred.length > 1 ? [{ name: "e₀ |g'(x*)|ᵏ", points: pred, color: 'var(--ink-2)', dashed: true }] : []),
            ]}
            x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, K] }}
            y={{ label: 'error', log: true, domain: [floor, 10] }}
          />
          </ClientOnly>
        </div>
      </div>
    </Widget>
  );
}
