import type { Locale } from '@/lib/i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Plot, FunctionGraph, HeatmapImage, LineChart, useNarrow, useThemeTokens, pct, r2, usePlot } from '@/widgets/kit';
import { MLP, makeData, corruptLabels, trueBoundary } from './lib';

/*
  Interactivo 1 de m13-l17: etiquetas reales frente a etiquetas aleatorias.
  Tres MLP 2-48-48-1 idénticas (ReLU, Adam con tasa 0.01, lote completo, pérdida logística, misma inicialización)
  se entrenan a la vez en el navegador sobre los mismos 100 puntos de [-1, 1]², cuya clase verdadera es
  x2 > 0.5 sen(pi x1). Cambia solo la fracción p de etiquetas sustituidas por una etiqueta uniforme (Zhang et al.):
  p = 0, la p que elige el lector y p = 1. El error de test se mide con 600 puntos de test con etiquetas limpias.
  Una red se detiene cuando lleva 300 pasos con error de entrenamiento cero o al llegar a 6000 pasos.
*/

const N_TRAIN = 100;
const N_TEST = 600;
const H = 48;
const MAX_STEPS = 6000;
const HOLD = 300;
const GRID = 56;

interface Run {
  p: number;
  net: MLP;
  y: Float64Array;
  replaced: Uint8Array;
  step: number;
  zeroRun: number;
  fitStep: number | null;
  done: boolean;
  train: [number, number][];
  test: [number, number][];
}

const COLORS = ['var(--viz-3)', 'var(--viz-2)', 'var(--viz-7)'];

function makeRun(p: number, X: Float64Array, y: Float64Array, seed: number, pIndex: number): Run {
  // la corrupción usa una semilla propia de cada p; la red, la misma inicialización en los tres casos
  const c = corruptLabels(y, p, 7919 * seed + 31 * pIndex + 1);
  return { p, net: new MLP(H, 1000 + seed, N_TRAIN), y: c.y, replaced: c.replaced, step: 0, zeroRun: 0, fitStep: null, done: false, train: [], test: [] };
}

function Points({ X, y, wrong, c0, c1 }: { X: Float64Array; y: Float64Array; wrong: boolean[]; c0: string; c1: string }) {
  const { sx, sy } = usePlot();
  const out = [];
  for (let i = 0; i < y.length; i++) {
    const cx = r2(sx(X[2 * i]));
    const cy = r2(sy(X[2 * i + 1]));
    out.push(
      <g key={i}>
        {wrong[i] && <circle cx={cx} cy={cy} r={7} fill="none" stroke="var(--ink)" strokeWidth={1.4} />}
        {y[i] > 0.5
          ? <rect x={cx - 4} y={cy - 4} width={8} height={8} fill={c1} stroke="var(--viz-surface)" strokeWidth={1} />
          : <circle cx={cx} cy={cy} r={4} fill={c0} stroke="var(--viz-surface)" strokeWidth={1} />}
      </g>,
    );
  }
  return <g>{out}</g>;
}

export default function RandomLabelsRace({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const tk = useThemeTokens();
  const [pUser, setPUser] = useState(0.2);
  const [seed, setSeed] = useState(1);
  const [, setTick] = useState(0);
  const [gridVer, setGridVer] = useState(0);
  const data = useMemo(() => ({ train: makeData(N_TRAIN, 11 + 17 * seed), test: makeData(N_TEST, 9000 + seed) }), [seed]);
  const runs = useRef<Run[]>([]);
  const refs = useRef<{ seed: number; r0: Run; r1: Run } | null>(null);
  const grid = useRef(new Float64Array(GRID * GRID));
  const perFrame = useRef(4);

  // (re)crea las tres redes cuando cambian los datos o la p del lector
  useEffect(() => {
    const { X, y } = data.train;
    // las redes de referencia (p = 0 y p = 1) solo se rehacen si cambian los datos
    if (!refs.current || refs.current.seed !== seed) refs.current = { seed, r0: makeRun(0, X, y, seed, 0), r1: makeRun(1, X, y, seed, 2) };
    runs.current = [refs.current.r0, makeRun(pUser, X, y, seed, 1), refs.current.r1];
    grid.current.fill(0);
    setGridVer((v) => v + 1);
  }, [data, pUser, seed]);

  // bucle de entrenamiento: todas las redes activas avanzan el mismo número de pasos por fotograma
  useEffect(() => {
    let raf = 0;
    const { X } = data.train;
    const T = data.test;
    const b1 = new Float64Array(H);
    const b2 = new Float64Array(H);
    const loop = () => {
      const active = runs.current.filter((r) => !r.done);
      if (active.length) {
        const t0 = performance.now();
        for (let s = 0; s < perFrame.current; s++) {
          for (const r of active) {
            if (r.done) continue;
            const err = r.net.step(X, r.y, N_TRAIN, 0.01);
            r.step++;
            if (r.step % 10 === 0 || r.step === 1) r.train.push([r.step, err]);
            if (err === 0) {
              r.zeroRun++;
              if (r.fitStep === null) r.fitStep = r.step;
            } else r.zeroRun = 0;
            if (r.step % 50 === 0 || r.step === 1) r.test.push([r.step, r.net.error(T.X, T.y, N_TEST)]);
            if (r.zeroRun >= HOLD || r.step >= MAX_STEPS) {
              r.done = true;
              r.test.push([r.step, r.net.error(T.X, T.y, N_TEST)]);
              r.train.push([r.step, r.net.error(X, r.y, N_TRAIN)]);
            }
          }
        }
        const dt = performance.now() - t0;
        perFrame.current = Math.max(1, Math.min(40, Math.round((perFrame.current * 12) / Math.max(dt, 1))));
        const u = runs.current[1];
        if (u && (u.step % 200 < perFrame.current || u.done)) {
          for (let j = 0; j < GRID; j++)
            for (let i = 0; i < GRID; i++) grid.current[j * GRID + i] = u.net.logit(-1 + (2 * (i + 0.5)) / GRID, -1 + (2 * (j + 0.5)) / GRID, b1, b2);
          setGridVer((v) => v + 1);
        }
        setTick((t) => t + 1);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [data]);

  const heat = useCallback(
    (x: number, y: number) => {
      const i = Math.min(GRID - 1, Math.max(0, Math.floor(((x + 1) / 2) * GRID)));
      const j = Math.min(GRID - 1, Math.max(0, Math.floor(((y + 1) / 2) * GRID)));
      return grid.current[j * GRID + i];
    },
    [gridVer], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const heatColor = useCallback((v: number) => (v === 0 ? tk.surface : v > 0 ? tk.divPos : tk.divNeg), [tk]);

  const R = runs.current;
  const u = R[1];
  const { X, y: yClean } = data.train;
  const wrong = u ? Array.from(u.y, (v, i) => v !== yClean[i]) : [];
  const nWrong = wrong.filter(Boolean).length;
  const names = (r: Run) => (r.p === 0 ? 'p = 0' : r.p === 1 ? 'p = 1' : `p = ${r.p.toFixed(2)}`);
  const series = R.flatMap((r, i) => [
    { name: (en ? `${names(r)}: training` : `${names(r)}: entrenamiento`), points: r.train.length ? r.train : [[0, 0.5] as [number, number]], color: COLORS[i] },
    { name: `${names(r)}: test`, points: r.test.length ? r.test : [[0, 0.5] as [number, number]], color: COLORS[i], dashed: true },
  ]);
  const maxStep = Math.max(500, ...R.map((r) => r.step));
  const fitTxt = (r: Run | undefined) => (!r ? '' : r.fitStep !== null ? (en ? `step ${r.fitStep}` : `paso ${r.fitStep}`) : r.done ? (en ? "did not fit" : 'no ajusta') : (en ? `training (${r.step})` : `entrenando (${r.step})`));
  const testTxt = (r: Run | undefined) => (!r || !r.test.length ? '' : pct(r.test[r.test.length - 1][1]));

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setPUser(0.2);
        setSeed(1);
      }}
      hint={en ? "Change $p$ to compare the orange network’s time to fit and test error. Try new data to see how the result varies." : "Mueve $p$ y mira cuánto tarda en ajustar la red naranja y qué error de test le queda. Pide datos nuevos para comprobar que no es casualidad."}
      controls={
        <>
          <Slider label={en ? "Randomized-label fraction $p$ (orange network)" : "Fracción $p$ de etiquetas aleatorizadas (red naranja)"} value={pUser} min={0} max={1} step={0.05} onChange={(v) => setPUser(Math.round(v * 20) / 20)} format={(v) => `${Math.round(v * 100)} %`} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New data and initialization" : "Datos e inicialización nuevos"}</Button>
        </>
      }
      readouts={
        <>
          {R.map((r, i) => (
            <Readout key={i} label={(en ? `${names(r)}: exact fit · test error` : `${names(r)}: ajuste perfecto · error de test`)} value={`${fitTxt(r)} · ${testTxt(r)}`} color={COLORS[i]} emphasis={i === 1} />
          ))}
          <Callout tone="info">
            <RichText text={(en ? `The orange network sees ${nWrong} wrong labels among ${N_TRAIN} points (outlined). Only replacements that differ from the true label count, roughly $p/2$ of the total. Test error uses clean labels. Chance error is 50%.` : `La red naranja ve ${nWrong} etiquetas falsas de ${N_TRAIN} (marcadas con un anillo): las sustituidas que no coinciden con la verdadera, cerca de $p/2$ del total. El error de test se mide contra las etiquetas limpias; el azar da un 50 %.`)} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.8fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-1, 1]} y={[-1, 1]} height={narrow ? 300 : 330} ticks={false} grid={false} ariaLabel={en ? "Training data and decision regions of the orange network" : "Datos de entrenamiento y regiones de decisión de la red naranja"}>
            <HeatmapImage f={heat} color={heatColor} resolution={GRID} opacity={0.22} />
            <FunctionGraph f={trueBoundary} domain={[-1, 1]} color="var(--ink-2)" dashed width={1.6} />
            <Points X={X} y={u ? u.y : yClean} wrong={wrong} c0="var(--div-neg)" c1="var(--div-pos)" />
          </Plot>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginTop: 4 }}>
            {en ? "Selected network’s decision regions: red for class 1 and blue for class 0. Points use squares for class 1 and circles for class 0; rings mark incorrect labels. The dashed curve is the true boundary." : "Regiones de la red seleccionada (rojo: clase 1; azul: clase 0). Los puntos son cuadrados para la clase 1 y círculos para la 0; los anillos marcan etiquetas falsas. La curva discontinua es la frontera verdadera."}
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          {R.map((r, i) => (
            <div key={i} style={{ marginBottom: '0.8rem' }}>
              <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>
                {i === 1 ? (en ? `Selected network: ${names(r)}` : `Red seleccionada: ${names(r)}`) : (en ? `Reference ${i === 0 ? 1 : 2}: ${names(r)}` : `Referencia ${i === 0 ? 1 : 2}: ${names(r)}`)}
              </div>
              <LineChart height={narrow ? 180 : 190} series={series.slice(2 * i, 2 * i + 2)} x={{ label: (en ? "Adam step" : 'paso de Adam'), domain: [0, maxStep] }} y={{ label: 'error', domain: [0, 0.6], format: (v) => `${Math.round(100 * v)} %` }} endDots={false} />
            </div>
          ))}
        </div>
      </div>
    </Widget>
  );
}
