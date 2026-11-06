import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, LineChart, Plot, Segment, usePlot, num, r2, useNarrow } from '@/widgets/kit';
import { getRF, evalRF, evalRFOptimal, predictSeed0, RF_PGRID, RF_N, RF_SEEDS, type FeatureKind, type RFEngine } from './lib';

/*
  Interactivo 1 de m13-l16: double descent en vivo.
  Pregunta: ¿qué le pasa al error de test de mínimos cuadrados con p características aleatorias cuando p cruza n?
  Modelo explícito (el mismo de la primera celda de la lección): n = 40 puntos x ~ N(0, I_8), objetivo
  f*(x) = z + 0.5 sen(2z) con z = βᵀx, ruido gaussiano σ; características de Fourier cos(wᵀx + b) o ReLU
  max(0, wᵀx) con w ~ N(0, I/8), anidadas (p primeras columnas). Para cada p y cada una de 16 semillas
  (datos, ruido y características nuevos) se ajusta ridge o mínima norma por SVD y se evalúa en 200 puntos de test.
  Se dibujan error de entrenamiento, error de test (respecto a f*), sesgo² (corregido por el número de semillas)
  y varianza. A la derecha, la predicción frente a f* de la semilla 0 en el p elegido.
*/

const C_TEST = 'var(--viz-1)';
const C_TRAIN = 'var(--viz-3)';
const C_BIAS = 'var(--viz-2)';
const C_VAR = 'var(--viz-7)';
const YMIN = 1e-3;
const YMAX = 3e3;
const clampY = (v: number) => Math.min(YMAX, Math.max(YMIN, v));
type Mode = 'mn' | 'ridge' | 'opt';

function Dots({ xs, ys, color }: { xs: Float64Array; ys: Float64Array; color: string }) {
  const { sx, sy } = usePlot();
  const lim = 3.2;
  return (
    <g>
      {Array.from(xs).map((x, i) => {
        const y = ys[i];
        const out = Math.abs(y) > lim;
        const yc = Math.max(-lim, Math.min(lim, y));
        return <circle key={i} cx={r2(sx(x))} cy={r2(sy(yc))} r={out ? 2.2 : 2.6} fill={out ? 'none' : color} stroke={color} strokeWidth={out ? 1.2 : 0} opacity={0.75} />;
      })}
    </g>
  );
}

export default function DoubleDescentLive() {
  const narrow = useNarrow();
  const [kind, setKind] = useState<FeatureKind>('fourier');
  const [engine, setEngine] = useState<RFEngine | null>(null);
  const [pi, setPi] = useState(RF_PGRID.indexOf(40));
  const [sigma, setSigma] = useState(0.2);
  const [mode, setMode] = useState<Mode>('mn');
  const [logLam, setLogLam] = useState(-2);

  useEffect(() => {
    let alive = true;
    setEngine(null);
    const t = setTimeout(() => {
      const E = getRF(kind);
      if (alive) setEngine(E);
    }, 20);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [kind]);

  const lam = mode === 'mn' ? 0 : 10 ** logLam;
  const pts = useMemo(() => {
    if (!engine) return null;
    return mode === 'opt' ? evalRFOptimal(engine, sigma) : evalRF(engine, sigma, lam);
  }, [engine, sigma, lam, mode]);

  const cur = pts?.[pi];
  const pred = useMemo(() => (engine && cur ? predictSeed0(engine, pi, sigma, cur.lambda) : null), [engine, pi, sigma, cur]);

  const series = pts
    ? [
        { name: 'error de test', points: pts.map((q) => [q.p, clampY(q.test)] as [number, number]), color: C_TEST },
        { name: 'error de entrenamiento', points: pts.map((q) => [q.p, clampY(q.train)] as [number, number]), color: C_TRAIN },
        { name: 'sesgo²', points: pts.map((q) => [q.p, clampY(q.bias2)] as [number, number]), color: C_BIAS, dashed: true },
        { name: 'varianza', points: pts.map((q) => [q.p, clampY(q.variance)] as [number, number]), color: C_VAR, dashed: true },
        { name: 'p = n', points: [[RF_N, YMIN], [RF_N, YMAX]] as [number, number][], color: 'var(--ink-3)', dashed: true },
      ]
    : [];

  const p = RF_PGRID[pi];
  let status: { tone: 'info' | 'warn' | 'good'; text: string } | null = null;
  if (cur) {
    const firstMin = pts!.filter((q) => q.p < RF_N).reduce((a, b) => (a.test < b.test ? a : b));
    if (mode === 'mn' && Math.abs(p - RF_N) <= 2)
      status = { tone: 'warn', text: `Umbral de interpolación: con $p \\approx n$ el menor valor singular de $\\Phi$ cae a ${num(cur.smin, 4)} y la varianza explota. La media está dominada por la semilla peor condicionada.` };
    else if (mode === 'mn' && p > RF_N && cur.test < firstMin.test)
      status = { tone: 'good', text: `Segundo descenso: con $p = ${p}$ el error de test (${num(cur.test, 3)}) ya está por debajo del mínimo clásico, ${num(firstMin.test, 3)} en $p = ${firstMin.p}$.` };
    else if (mode === 'opt') status = { tone: 'info', text: 'Con el $\\lambda$ óptimo para cada $p$ (elegido mirando el error de test, un oráculo) el pico desaparece.' };
  }

  const scatterX = engine ? engine.ftest : new Float64Array(0);
  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setKind('fourier');
        setPi(RF_PGRID.indexOf(40));
        setSigma(0.2);
        setMode('mn');
        setLogLam(-2);
      }}
      hint="Mueve $p$ a través de $n = 40$ y sube el ruido. Después cambia a ridge y busca el $\lambda$ que borra el pico."
      controls={
        <>
          <Slider label="Número de características $p$" value={pi} min={0} max={RF_PGRID.length - 1} step={1} onChange={(v) => setPi(Math.round(v))} format={(v) => `${RF_PGRID[Math.round(v)]}  (p/n = ${num(RF_PGRID[Math.round(v)] / RF_N, 2)})`} color={C_TEST} />
          <Slider label="Ruido $\sigma$ de las etiquetas" value={sigma} min={0} max={0.6} step={0.05} onChange={setSigma} format={(v) => num(v, 2)} />
          <Segmented<Mode>
            label="Ajuste"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'mn', label: 'mínima norma' },
              { value: 'ridge', label: 'ridge $\\lambda$' },
              { value: 'opt', label: '$\\lambda$ óptimo' },
            ]}
          />
          <Slider label="$\log_{10}\lambda$" value={logLam} min={-6} max={1} step={0.25} onChange={setLogLam} format={(v) => `λ = ${(10 ** v).toExponential(0).replace('-', '−')}`} disabled={mode !== 'ridge'} />
          <Segmented<FeatureKind>
            label="Características"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'fourier', label: 'Fourier' },
              { value: 'relu', label: 'ReLU' },
            ]}
          />
        </>
      }
      readouts={
        cur ? (
          <>
            <Readout label="Error de test" value={cur.test > 1e4 ? cur.test.toExponential(1).replace('+', '') : num(cur.test, 3)} color={C_TEST} emphasis />
            <Readout label="Error de entrenamiento" value={num(cur.train, 4)} color={C_TRAIN} />
            <Readout label="Sesgo²  /  varianza" value={`${num(cur.bias2, 3)}  /  ${cur.variance > 1e4 ? cur.variance.toExponential(1).replace('+', '') : num(cur.variance, 3)}`} />
            <Readout label="$\|\hat{\vb{w}}\|^2$ medio" value={cur.norm2 > 1e5 ? cur.norm2.toExponential(1).replace('+', '') : num(cur.norm2, 1)} />
            <Readout label="Menor valor singular de $\Phi$ (mediana)" value={num(cur.smin, 4)} />
            {mode !== 'mn' && <Readout label="$\lambda$ usado" value={cur.lambda.toExponential(1).replace('-', '−')} />}
            {status && (
              <Callout tone={status.tone}>
                <RichText text={status.text} />
              </Callout>
            )}
          </>
        ) : (
          <Readout label="Estado" value="calculando…" />
        )
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.55fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start', minHeight: 300 }}>
        <div style={{ minWidth: 0 }}>
          {pts ? (
            <LineChart
              height={narrow ? 260 : 320}
              marker={p}
              endDots={false}
              series={series}
              x={{ label: 'características p (escala log)', log: true, domain: [1, 160] }}
              y={{ label: `error medio en ${RF_SEEDS} semillas`, log: true, domain: [YMIN, YMAX] }}
            />
          ) : (
            <div style={{ height: narrow ? 300 : 360, display: 'grid', placeItems: 'center', color: 'var(--ink-3)' }}>Ajustando {RF_PGRID.length * RF_SEEDS} modelos…</div>
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)', marginBottom: 4 }}>
            <RichText text={`Semilla 0 con $p = ${p}$: predicción frente a $f^*$ en test (círculos huecos: fuera de escala)`} />
          </div>
          <Plot x={[-3.2, 3.2]} y={[-3.2, 3.2]} equal height={narrow ? 240 : 280} ticks xLabel="f*(x)" yLabel="f̂(x)" ariaLabel="Predicción frente a valor verdadero">
            <Segment from={[-3.2, -3.2]} to={[3.2, 3.2]} color="var(--ink-3)" width={1} dashed />
            {pred && <Dots xs={scatterX} ys={pred} color={C_TEST} />}
          </Plot>
        </div>
      </div>
    </Widget>
  );
}
