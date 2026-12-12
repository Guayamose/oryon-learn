import { useDeferredValue, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Segment,
  PointMark,
  Draggable,
  Slider,
  Select,
  Toggle,
  Readout,
  Callout,
  RichText,
  Legend,
  LineChart,
  usePlot,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { binomWeights, bernsteinEval, chebInterpEval, grid, loglogSlope, num, sig, sup, px } from './lib';

/*
  Interactivo 2 de m03-l14: polinomios de Bernstein.
  Pregunta: ¿cómo aproxima B_n f a una función continua cualquiera, y a qué velocidad?
  El lector elige una función o la dibuja con el puntero, sube el grado n (escala logarítmica) y arrastra x₀.
  Bajo la gráfica, los pesos binomiales b_{n,k}(x₀): B_n f(x₀) es la media de las muestras f(k/n) con esos pesos,
  es decir, E[f(S/n)] con S ~ Bin(n, x₀). Abajo, el error uniforme frente a n en log-log, con las pendientes de
  referencia 1/n y 1/√n, y el interpolante de Chebyshev del mismo grado como contraste.
*/

type Key = 'smooth' | 'kink' | 'cusp' | 'steep' | 'free';
const M = 200; // rejilla del dibujo libre: x = j/M
const PRESETS: Record<Exclude<Key, 'free'>, { label: string; f: (x: number) => number; note: string }> = {
  smooth: {
    label: 'Suave: 0.5 + 0.35 sin(2πx)',
    f: (x) => 0.5 + 0.35 * Math.sin(2 * Math.PI * x),
    note: 'Función analítica, y aun así Bernstein solo gana un factor 2 al doblar $n$: error $\\sim c/n$. Chebyshev, con el mismo grado, llega al redondeo de la máquina hacia $n = 20$.',
  },
  kink: {
    label: 'Pico: 0.85 − 1.2·|x − 1/2|',
    f: (x) => 0.85 - 1.2 * Math.abs(x - 0.5),
    note: 'En el pico el error es $1.2\\,\\E\\abs{S/n - 1/2} \\approx 1.2/\\sqrt{2\\pi n}$: pendiente $-1/2$. Lejos del pico, la función es lineal y el error es mucho menor.',
  },
  cusp: {
    label: 'Cúspide: 0.9 − 0.8·√|x − 1/2|',
    f: (x) => 0.9 - 0.8 * Math.sqrt(Math.abs(x - 0.5)),
    note: 'Hölder de exponente $1/2$ pero no Lipschitz: el error baja como $n^{-1/4}$. Para dividirlo por 10 hace falta multiplicar $n$ por $10^4$.',
  },
  steep: {
    label: 'Rampa: 0.5 + 0.4 tanh(20(x − 1/2))',
    f: (x) => 0.5 + 0.4 * Math.tanh(20 * (x - 0.5)),
    note: 'Suave pero con mucha curvatura: con $n = 512$, Bernstein aún se equivoca en $0.025$. Chebyshev converge geométricamente, aunque aquí necesita grado 83 para bajar de $10^{-6}$.',
  },
};

const initialFree = () => {
  const v = new Float64Array(M + 1);
  for (let j = 0; j <= M; j++) {
    const x = j / M;
    v[j] = 0.35 + 0.25 * x + 0.35 * Math.max(0, 1 - Math.abs(x - 0.3) / 0.08) - 0.25 * Math.max(0, 1 - Math.abs(x - 0.72) / 0.12);
  }
  return v;
};

const fromGrid = (v: Float64Array) => (x: number) => {
  const t = Math.min(M, Math.max(0, x * M));
  const j = Math.min(M - 1, Math.floor(t));
  const u = t - j;
  return v[j] * (1 - u) + v[j + 1] * u;
};

const NS_CHART = [1, 2, 3, 4, 6, 8, 11, 16, 23, 32, 45, 64, 91, 128, 181, 256, 362, 512];
const XS_ERR = grid(0, 1, 1200);
const XS_PLOT = grid(0, 1, 400);

/** Capa transparente que captura el dibujo con el puntero, en coordenadas matemáticas. */
function DrawLayer({ onStroke, onEnd }: { onStroke: (a: Vec2, b: Vec2) => void; onEnd: () => void }) {
  const { invert, svg, width, height, sx, sy, xDomain, yDomain } = usePlot();
  const last = useRef<Vec2 | null>(null);
  const toMath = (e: RPointerEvent): Vec2 => {
    const r = svg!.getBoundingClientRect();
    return invert(((e.clientX - r.left) * width) / r.width, ((e.clientY - r.top) * height) / r.height);
  };
  return (
    <rect
      x={sx(xDomain[0])}
      y={sy(yDomain[1])}
      width={px(sx(xDomain[1]) - sx(xDomain[0]))}
      height={px(sy(yDomain[0]) - sy(yDomain[1]))}
      fill="transparent"
      style={{ cursor: 'crosshair', touchAction: 'none' }}
      onPointerDown={(e) => {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        const p = toMath(e);
        last.current = p;
        onStroke(p, p);
      }}
      onPointerMove={(e) => {
        if (!last.current) return;
        const p = toMath(e);
        onStroke(last.current, p);
        last.current = p;
      }}
      onPointerUp={() => {
        if (last.current) onEnd();
        last.current = null;
      }}
      onPointerCancel={() => {
        last.current = null;
        onEnd();
      }}
    />
  );
}

export default function BernsteinApproximation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('kink');
  const [free, setFree] = useState<Float64Array>(initialFree);
  const [t, setT] = useState(4); // n = 2^t
  const [x0, setX0] = useState(0.5);
  const [cheb, setCheb] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const n = Math.max(1, Math.round(2 ** t));

  const f = useMemo(() => (key === 'free' ? fromGrid(free) : PRESETS[key].f), [key, free]);

  const samples = useMemo(() => {
    const s = new Float64Array(n + 1);
    for (let k = 0; k <= n; k++) s[k] = f(k / n);
    return s;
  }, [f, n]);
  const bPlot = useMemo(() => bernsteinEval(samples, XS_PLOT), [samples]);
  const cPlot = useMemo(() => (cheb ? chebInterpEval(f, n, XS_PLOT) : null), [cheb, f, n]);

  // errores en una rejilla fina (Bernstein y Chebyshev con el grado actual)
  const errNow = useMemo(() => {
    const b = bernsteinEval(samples, XS_ERR);
    const c = chebInterpEval(f, n, XS_ERR);
    let eb = 0;
    let at = 0;
    let ec = 0;
    for (let i = 0; i < XS_ERR.length; i++) {
      const fx = f(XS_ERR[i]);
      const d = Math.abs(b[i] - fx);
      if (d > eb) {
        eb = d;
        at = XS_ERR[i];
      }
      ec = Math.max(ec, Math.abs(c[i] - fx));
    }
    return { eb, at, ec };
  }, [samples, f, n]);

  // curva de error completa: se recalcula con el valor diferido de f, y no mientras se dibuja
  const fDeferred = useDeferredValue(drawing ? null : f);
  const [chartF, setChartF] = useState<((x: number) => number) | null>(() => PRESETS.kink.f);
  if (fDeferred && fDeferred !== chartF) setChartF(() => fDeferred);
  const chart = useMemo(() => {
    const g = chartF ?? f;
    const fx = Array.from(XS_ERR, g);
    const eB: [number, number][] = [];
    const eC: [number, number][] = [];
    for (const m of NS_CHART) {
      const s = new Float64Array(m + 1);
      for (let k = 0; k <= m; k++) s[k] = g(k / m);
      const b = bernsteinEval(s, XS_ERR);
      const c = chebInterpEval(g, m, XS_ERR);
      let mb = 0;
      let mc = 0;
      for (let i = 0; i < fx.length; i++) {
        mb = Math.max(mb, Math.abs(b[i] - fx[i]));
        mc = Math.max(mc, Math.abs(c[i] - fx[i]));
      }
      eB.push([m, Math.max(mb, 1e-16)]);
      eC.push([m, Math.max(mc, 1e-16)]);
    }
    return { eB, eC };
  }, [chartF]); // eslint-disable-line react-hooks/exhaustive-deps

  const slope = loglogSlope(chart.eB.filter(([m]) => m >= 32));
  // rectas de referencia en abanico: salen de un punto 2.5 veces por encima del último error de Bernstein
  // (así no tapan la curva y se compara la pendiente a simple vista), recortadas a error <= 1
  const anchor = chart.eB[chart.eB.length - 1][1] * 2.5;
  const ref1 = anchor * 512;
  const refH = anchor * Math.sqrt(512);
  // eje vertical ajustado a los datos, por décadas enteras
  const allErr = [...chart.eB, ...chart.eC].map((p) => p[1]);
  const yLo = 10 ** Math.max(-16, Math.floor(Math.log10(Math.min(...allErr))));
  const yHi = 10 ** Math.min(1, Math.ceil(Math.log10(Math.max(...allErr, anchor))));
  const n1 = Math.min(512, Math.max(1, ref1));
  const nH = Math.min(512, Math.max(1, refH * refH));

  // pesos binomiales en x0
  const w = useMemo(() => binomWeights(n, x0), [n, x0]);
  const wMax = useMemo(() => w.reduce((m, v) => Math.max(m, v), 0), [w]);
  let bx0 = 0;
  for (let k = 0; k <= n; k++) bx0 += w[k] * samples[k];

  const onStroke = (a: Vec2, b: Vec2) => {
    setDrawing(true);
    setFree((prev) => {
      const base = key === 'free' ? prev : (() => {
        const v = new Float64Array(M + 1);
        for (let j = 0; j <= M; j++) v[j] = f(j / M);
        return v;
      })();
      const v = new Float64Array(base);
      const [xa, ya] = a;
      const [xb, yb] = b;
      const ja = Math.round(Math.min(1, Math.max(0, Math.min(xa, xb))) * M);
      const jb = Math.round(Math.min(1, Math.max(0, Math.max(xa, xb))) * M);
      for (let j = ja; j <= jb; j++) {
        const x = j / M;
        const u = xb === xa ? 0 : (x - xa) / (xb - xa);
        v[j] = Math.min(1.05, Math.max(-0.05, ya + (yb - ya) * Math.min(1, Math.max(0, u))));
      }
      return v;
    });
    if (key !== 'free') setKey('free');
  };

  const reset = () => {
    setKey('kink');
    setFree(initialFree());
    setT(4);
    setX0(0.5);
    setCheb(false);
  };

  const showNodes = n <= 64;
  const plotH = narrow ? 240 : 290;
  const fPts = useMemo(() => Array.from(XS_PLOT, (x) => [x, f(x)] as Vec2), [f]);
  const bPts = Array.from(XS_PLOT, (x, i) => [x, bPlot[i]] as Vec2);
  const cPts = cPlot ? Array.from(XS_PLOT, (x, i) => [x, Math.max(-0.6, Math.min(1.6, cPlot[i]))] as Vec2) : null;
  const note = key === 'free' ? 'Tu dibujo es lineal a trozos: en cada esquina el error se comporta como en el pico ($\\sim 1/\\sqrt{n}$) y en los tramos rectos es mucho menor.' : PRESETS[key].note;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Draw on the graph to change $f$. Increase $n$ and drag $x_0$: $B_n f(x_0)$ is the average of $f(k/n)$ points with the weights below." : "Dibuja sobre la gráfica para cambiar $f$. Sube $n$ y arrastra $x_0$: $B_n f(x_0)$ es la media de los puntos $f(k/n)$ con los pesos de abajo."}
      controls={
        <>
          <Select
            label={en ? "Function" : "Función"}
            value={key}
            options={[
              ...(Object.keys(PRESETS) as Exclude<Key, 'free'>[]).map((k) => ({ value: k as Key, label: en ? PRESETS[k].label.replace('Suave:', 'Smooth:').replace('Pico:', 'Peak:').replace('Cúspide:', 'Cusp:').replace('Rampa:', 'Ramp:') : PRESETS[k].label })),
              { value: 'free', label: en ? 'Free drawing' : 'Dibujo libre' },
            ]}
            onChange={(k) => setKey(k)}
          />
          <Slider label={en ? "Degree $n$" : "Grado $n$"} value={t} min={0} max={9} step={0.05} onChange={setT} format={() => String(n)} color={ROLE.u} />
          <Toggle label={en ? "Chebyshev of the same degree" : "Chebyshev del mismo grado"} checked={cheb} onChange={setCheb} color={ROLE.e1} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Bernstein: maximum on grid" : "Bernstein: máximo en la rejilla"} value={sig(errNow.eb)} emphasis />
          <Readout label={en ? "grid maximum at $x \\approx$" : "máximo en rejilla en $x \\approx$"} value={num(errNow.at, 3)} />
          <Readout label={en ? "Chebyshev: maximum on grid" : "Chebyshev: máximo en la rejilla"} value={sig(errNow.ec)} />
          <Readout label={en ? "Log-log slope ($n \\ge 32$)" : "Pendiente log-log ($n \\ge 32$)"} value={num(slope, 2)} />
          <Readout label="$B_n f(x_0)$" value={num(bx0, 4)} />
          <Readout label="$f(x_0)$" value={num(f(x0), 4)} />
          <Callout tone="info">
            <RichText text={en ? ({ smooth: 'An analytic function, yet Bernstein gains only a factor of 2 when $n$ doubles: error $\\sim c/n$. Chebyshev at the same degree reaches machine rounding near $n = 20$.', kink: 'At the peak the error is $1.2\\,\\E\\abs{S/n - 1/2} \\approx 1.2/\\sqrt{2\\pi n}$: slope $-1/2$. Away from the peak the function is linear and the error is much smaller.', cusp: 'Hölder with exponent $1/2$ but not Lipschitz: error decreases as $n^{-1/4}$. To divide it by 10, multiply $n$ by $10^4$.', steep: 'Smooth but highly curved: at $n = 512$, Bernstein still errs by $0.025$. Chebyshev converges geometrically, although here it needs degree 83 to fall below $10^{-6}$.', free: 'Your drawing is piecewise linear: at each corner error behaves as at the peak ($\\sim 1/\\sqrt{n}$), and on straight segments it is much smaller.' } as const)[key] : note} />
          </Callout>
        </>
      }
    >
      <Plot x={[-0.03, 1.03]} y={[-0.08, 1.08]} equal={false} height={plotH} grid="major" ticks ariaLabel={en ? "Function f, its degree-n Bernstein polynomial and optional Chebyshev interpolant" : "Función f, su polinomio de Bernstein de grado n y, opcionalmente, su interpolante de Chebyshev"}>
        <Curve points={fPts} color="var(--ink-2)" width={2} />
        {cPts && <Curve points={cPts} color={ROLE.e1} width={1.75} opacity={0.9} dashed />}
        <Curve points={bPts} color={ROLE.u} width={2.75} />
        {fPts.filter((_, i) => i % 40 === 0).map((point, i) => <PointMark key={`f-${i}`} at={point} color="var(--ink-2)" r={2.5} hollow />)}
        {showNodes &&
          Array.from(samples, (v, k) => (
            <PointMark key={k} at={[k / n, v]} color={ROLE.w} r={wMax > 0 && w[k] / wMax > 0.02 ? 3.6 : 2.2} hollow={!(wMax > 0 && w[k] / wMax > 0.02)} />
          ))}
        <Segment from={[errNow.at, f(errNow.at)]} to={[errNow.at, bernsteinEval(samples, [errNow.at])[0]]} color={ROLE.v} width={2.5} />
        <Segment from={[x0, -0.08]} to={[x0, 1.08]} color="var(--ink-3)" width={1} dashed />
        <DrawLayer onStroke={onStroke} onEnd={() => setDrawing(false)} />
        <Draggable
          value={[x0, bx0]}
          onChange={(p) => setX0(Math.min(1, Math.max(0, p[0])))}
          constrain={(p) => [Math.min(1, Math.max(0, p[0])), p[1]]}
          color={ROLE.u}
          r={6}
          label="x_0"
          labelOffset={x0 > 0.85 ? [-30, 16] : [10, 16]}
          name={en ? "point x0" : "punto x0"}
        />
      </Plot>
      {/* pesos binomiales en x0 */}
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0 0 0.25rem' }}>
        <RichText text={en ? `Weights $b_{n,k}(x_0)$ at $k/n$: the distribution of $S/n$ with $S \\sim \\operatorname{Bin}(n, x_0)$, standard deviation ${num(Math.sqrt((x0 * (1 - x0)) / n), 3)}` : `Pesos $b_{n,k}(x_0)$ en $k/n$: la distribución de $S/n$ con $S \\sim \\operatorname{Bin}(n, x_0)$, desviación típica ${num(Math.sqrt((x0 * (1 - x0)) / n), 3)}`} />
      </div>
      <Plot x={[-0.03, 1.03]} y={[0, 1.12]} equal={false} height={narrow ? 70 : 80} grid={false} axes={false} ticks={false} margin={{ top: 4, bottom: 4, left: 8, right: 8 }} ariaLabel={en ? "Binomial weights at x0" : "Pesos binomiales en x0"}>
        <Segment from={[0, 0]} to={[1, 0]} color="var(--viz-axis)" width={1} />
        {Array.from(w, (v, k) =>
          wMax > 0 && v / wMax > 0.003 ? (
            <Segment key={k} from={[k / n, 0]} to={[k / n, v / wMax]} color={ROLE.w} width={n <= 64 ? 3 : n <= 200 ? 1.5 : 1} />
          ) : null,
        )}
        <Segment from={[x0, 0]} to={[x0, 1.1]} color="var(--ink-3)" width={1} dashed />
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? '$f$ (circle marks)' : '$f$ (marcas circulares)', color: 'var(--ink-2)', kind: 'dot' },
            { label: '$B_n f$', color: ROLE.u },
            ...(cheb ? [{ label: en ? 'degree-$n$ Chebyshev' : 'Chebyshev de grado $n$', color: ROLE.e1, kind: 'dash' as const }] : []),
            ...(showNodes ? [{ label: en ? 'samples $f(k/n)$' : 'muestras $f(k/n)$', color: ROLE.w, kind: 'dot' as const }] : []),
            { label: en ? 'maximum error on grid' : 'error máximo en rejilla', color: ROLE.v },
          ]}
        />
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0 0.25rem' }}>
        <RichText text={en ? "Maximum error on a 1200-point grid versus degree $n$, on log-log axes. This estimates but does not certify the uniform error." : "Máximo del error en una rejilla de 1200 puntos frente al grado $n$, en log-log. Estima el error uniforme, pero no certifica el supremo."} />
      </div>
      <div style={{ marginTop: '0.2rem' }}>
        <LineChart
          height={narrow ? 200 : 220}
          series={[
            { name: 'Bernstein', points: chart.eB, color: ROLE.u },
            { name: 'Chebyshev', points: chart.eC, color: ROLE.e1, dashed: true },
          ]}
          x={{ label: en ? 'degree n' : 'grado n', log: true, domain: [1, 512] }}
          y={{ log: true, domain: [yLo, yHi], format: (v) => `10${sup(Math.round(Math.log10(v)))}` }}
          marker={n}
          endDots={false}
        />
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0 0.25rem' }}>
        {en ? 'Bernstein error compared with each reference slope' : 'Error de Bernstein comparado con cada pendiente de referencia'}
      </div>
      {[{ name: '$\\propto 1/n$', points: [[n1, ref1 / n1], [512, ref1 / 512]] as [number, number][] }, { name: '$\\propto 1/\\sqrt{n}$', points: [[nH, refH / Math.sqrt(nH)], [512, refH / Math.sqrt(512)]] as [number, number][] }].map(reference => (
        <LineChart key={reference.name} height={narrow ? 160 : 180}
          series={[{ name: 'Bernstein', points: chart.eB, color: ROLE.u }, { ...reference, color: 'var(--ink-3)', dashed: true }]}
          x={{ label: en ? 'degree n' : 'grado n', log: true, domain: [1, 512] }}
          y={{ log: true, domain: [yLo, yHi], format: (v) => `10${sup(Math.round(Math.log10(v)))}` }} marker={n} endDots={false} />
      ))}
    </Widget>
  );
}
