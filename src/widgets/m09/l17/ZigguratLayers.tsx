import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Polygon, Segment, PointMark, FunctionGraph, Curve, Slider, Button, Readout, Legend, RichText, Callout, useAnimationFrame, useNarrow, rng, num, pct } from '@/widgets/kit';
import { buildZiggurat, zigAttempt, zigF, type ZigOutcome } from './lib';
import { Dots } from './PlotText';

/*
  Interactivo 4 de m09-l17: las capas del Ziggurat.
  Pregunta: ¿por qué casi todas las normales salen con una consulta a una tabla y una comparación?
  La semidensidad f(x) = exp(−x²/2), x ≥ 0, cubierta por n capas de igual área v (Marsaglia y Tsang, 2000): la base
  es el rectángulo [0, v/f(r)] × [0, f(r)], que contiene la cola más allá de r. Cada intento elige una capa al azar
  y un x uniforme en su anchura x_i; si x < x_{i+1}, el punto está seguro bajo la curva (vía rápida). Si no, en la
  base se va a la cola (método de Marsaglia de 1964) y en las demás capas se compara con f(x) (cuña). La fracción
  teórica de la vía rápida es (1/n) Σ x_{i+1}/x_i; r, v y las x_i se calculan en lib.ts por bisección y coinciden
  con la celda de la lección (para n = 128, r = 3.4426 y v = 0.0099126, los valores del artículo).
  La altura de los puntos de la vía rápida es solo para dibujarlos: el algoritmo no la genera.
*/

const NS = [4, 8, 16, 32, 64, 128, 256];
const COLORS: Record<ZigOutcome, string> = { fast: 'var(--viz-1)', wedge: 'var(--viz-3)', tail: 'var(--viz-5)', reject: 'var(--viz-8)' };
const XMAX = 4.2;

export default function ZigguratLayers({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [ni, setNi] = useState(1); // n = 8
  const [count, setCount] = useState(300);
  const [running, setRunning] = useState(false);
  const n = NS[ni];
  const Z = useMemo(() => buildZiggurat(n), [n]);
  const all = useMemo(() => NS.map((m) => ({ n: m, fast: buildZiggurat(m).fast })), []);

  const draws = useMemo(() => {
    const R = rng(3);
    return Array.from({ length: count }, () => zigAttempt(Z, R.uniform));
  }, [Z, count]);

  useAnimationFrame(() => {
    setCount((k) => {
      const next = k + Math.max(2, Math.round(k * 0.03));
      if (next >= 40000) {
        setRunning(false);
        return 40000;
      }
      return next;
    });
  }, running);

  const tally = useMemo(() => {
    const t: Record<ZigOutcome, number> = { fast: 0, wedge: 0, tail: 0, reject: 0 };
    for (const d of draws) t[d.outcome]++;
    return t;
  }, [draws]);
  const N = draws.length || 1;

  const fr = zigF(Z.r);
  const layers = useMemo(() => {
    const out: { outer: [number, number][]; inner: [number, number][] }[] = [];
    for (let i = 0; i < n; i++) {
      const y0 = i === 0 ? 0 : zigF(Z.x[i]);
      const y1 = i === 0 ? fr : zigF(Z.x[i + 1]);
      const xo = Math.min(Z.x[i], XMAX);
      const xi = Z.x[i + 1];
      out.push({
        outer: [[xi, y0], [xo, y0], [xo, y1], [xi, y1]],
        inner: [[0, y0], [xi, y0], [xi, y1], [0, y1]],
      });
    }
    return out;
  }, [Z, n, fr]);

  const show = draws.slice(-900);
  const borders = n <= 64;

  return (
    <Widget locale={locale}
      onReset={() => {
        setNi(1);
        setCount(300);
        setRunning(false);
      }}
      hint={tr("Cambia el número de capas y lanza muestras. Azul: resueltas con una sola comparación; aguamarina y rojo: cuñas que necesitan evaluar $e^{-x^2/2}$.", "Change the number of layers and draw samples. Blue: resolved with one comparison; aquamarine and red: wedges requiring evaluation of $e^{-x^2/2}$.")}
      controls={
        <>
          <Slider label={tr("Capas $n$", "Layers $n$")} value={ni} min={0} max={NS.length - 1} step={1} onChange={(v) => { setNi(Math.round(v)); setCount(300); }} format={(v) => String(NS[Math.round(v)])} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setRunning((r) => !r)}>{running ? tr("Parar", "Stop") : tr("Lanzar muestras", "Draw samples")}</Button>
            <Button onClick={() => setCount((k) => Math.min(40000, k + 5000))}>+5000</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Inicio de la cola, $r$", "Start of tail, $r$")} value={num(Z.r, 4)} />
          <Readout label={tr("Área de cada capa, $v$", "Area of each layer, $v$")} value={Z.v < 0.01 ? Z.v.toExponential(4).replace('-', '−') : num(Z.v, 4)} />
          <Readout label={tr("Vía rápida, teórica $\\frac1n\\sum_i x_{i+1}/x_i$", "Fast path, theoretical $\\frac1n\\sum_i x_{i+1}/x_i$")} value={pct(Z.fast, 2)} />
          <Readout label={`${tr('Vía rápida, observada', 'Fast path, observed')} (${draws.length} ${tr('intentos', 'attempts')})`} value={pct(tally.fast / N, 2)} emphasis />
          <Readout label={tr("Cuña aceptada", "Accepted wedge")} value={pct(tally.wedge / N, 1)} />
          <Readout label={tr("Cuña rechazada", "Rejected wedge")} value={pct(tally.reject / N, 1)} />
          <Readout label={tr("Cola", "Tail")} value={pct(tally.tail / N, 2)} />
          {n >= 128 && (
            <Callout tone="good">
              <RichText text={locale === 'en' ? `With ${n} layers, ${pct(Z.fast, 1)} of attempts are resolved with a random integer, a table lookup and a comparison: no $\\exp$, no $\\log$, no roots.` : `Con ${n} capas, ${pct(Z.fast, 1)} de los intentos se resuelven con un entero aleatorio, una consulta a la tabla y una comparación: sin $\\exp$, sin $\\log$, sin raíces.`} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-0.3, XMAX]} y={[0, 1.04]} equal={false} height={narrow ? 230 : 300} grid={false} ticks={!narrow} xStep={1} yStep={0.25} ariaLabel={tr("Capas del Ziggurat sobre la semidensidad normal", "Ziggurat layers over the normal half-density")}>
        {layers.map((L, i) => (
          <g key={i}>
            <Polygon points={L.inner} fill="var(--viz-1)" fillOpacity={0.1} stroke={borders ? 'var(--viz-grid)' : undefined} width={borders ? 1 : 0} />
            <Polygon points={L.outer} fill={i === 0 ? 'var(--viz-5)' : 'var(--viz-8)'} fillOpacity={0.12} stroke={borders ? 'var(--viz-grid)' : undefined} width={borders ? 1 : 0} />
          </g>
        ))}
        <Dots pts={show.map((d) => ({ x: Math.min(d.x, XMAX), y: d.y, color: COLORS[d.outcome] }))} r={narrow ? 1.6 : 2} />
        <FunctionGraph f={zigF} domain={[0, XMAX]} color="var(--ink-2)" width={2.25} />
        <Segment from={[Z.r, 0]} to={[Z.r, fr]} color="var(--viz-5)" width={1.5} dashed />
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: tr("vía rápida ($x < x_{i+1}$)", "fast path ($x < x_{i+1}$)"), color: COLORS.fast, kind: 'dot' },
            { label: tr("cuña aceptada", "accepted wedge"), color: COLORS.wedge, kind: 'dot' },
            { label: tr("cuña rechazada", "rejected wedge"), color: COLORS.reject, kind: 'dot' },
            { label: tr("cola ($x > r$)", "tail ($x > r$)"), color: COLORS.tail, kind: 'dot' },
            { label: '$e^{-x^2/2}$', color: 'var(--ink-2)', kind: 'line' },
          ]}
        />
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.15rem 0.25rem' }}>
        <RichText text={tr("Fracción teórica de la vía rápida según $\\log_2 n$", "Theoretical fast-path fraction versus $\\log_2 n$")} />
      </div>
      <Plot x={[-0.6, 8.4]} y={[0.5, 1.01]} equal={false} height={narrow ? 120 : 140} grid ticks xStep={1} yStep={0.1} ariaLabel={tr("Fracción de la vía rápida frente al número de capas", "Fast-path fraction versus number of layers")}>
        <Curve points={all.map((a) => [Math.log2(a.n), a.fast] as [number, number])} color="var(--ink-3)" width={1.25} />
        {all.map((a) => (
          <PointMark key={a.n} at={[Math.log2(a.n), a.fast]} r={a.n === n ? 6 : 3} color={a.n === n ? 'var(--viz-1)' : 'var(--ink-2)'} />
        ))}
      </Plot>
    </Widget>
  );
}
