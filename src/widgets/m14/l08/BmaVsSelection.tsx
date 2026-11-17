import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Polygon, PointMark, Slider, Select, Toggle, Button, Readout, Callout, Legend, RichText, num, pct, r2, useNarrow, useWidth } from '@/widgets/kit';
import { TRUTHS, DEGREES, PRIOR_SD, makePolyData, analyzePoly, mixtureAt, type Truth, type BmaAnalysis } from './lib';
import { nodeFont } from './parts';

/*
  Interactivo 3 de m14-l08: promediar o elegir.
  Pregunta: ¿cuándo da el promedio bayesiano de modelos predicciones mejores que elegir el de mayor evidencia, y qué pasa cuando
  ningún modelo contiene la verdad?
  Modelo explícito: regresión polinómica de grado 1 a 6 en [−1, 1] con prior N(0, 3²) sobre cada peso y ruido σ conocido; la
  evidencia es cerrada (Bishop 3.86). Los datos los genera el lector (función verdadera, n, σ, semilla). Se comparan tres predictivas:
  el modelo de mayor evidencia, el BMA (pesos = evidencias normalizadas) y el stacking (pesos que maximizan la log-verosimilitud
  predictiva LOO). Las métricas son la log densidad predictiva media y la cobertura de ±1.96 desviaciones en 300 datos de prueba
  nuevos, generados con la misma función. "Repetir 100 veces" promedia lo mismo sobre 100 conjuntos de datos.
*/

const INIT = { truth: 'tanh' as Truth, n: 14, sigma: 0.2, seed: 3 };
const C_BEST = 'var(--viz-2)';
const C_BMA = 'var(--viz-5)';
const C_STK = 'var(--viz-3)';
const XR: [number, number] = [-1.1, 1.1];

interface RepResult {
  key: string;
  best: number;
  bma: number;
  stack: number;
  winBma: number;
  coverBest: number;
  coverBma: number;
  maxW: number;
}

export default function BmaVsSelection() {
  const [truth, setTruth] = useState<Truth>(INIT.truth);
  const [n, setN] = useState(INIT.n);
  const [sigma, setSigma] = useState(INIT.sigma);
  const [seed, setSeed] = useState(INIT.seed);
  const [showBest, setShowBest] = useState(true);
  const [showBma, setShowBma] = useState(true);
  const [showStk, setShowStk] = useState(false);
  const [rep, setRep] = useState<RepResult | null>(null);
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(560);

  const data = useMemo(() => makePolyData(truth, n, sigma, seed), [truth, n, sigma, seed]);
  const an: BmaAnalysis = useMemo(() => analyzePoly(data, sigma), [data, sigma]);
  const key = `${truth}|${n}|${sigma}`;

  const grid = useMemo(() => {
    const xs = Array.from({ length: 111 }, (_, i) => XR[0] + ((XR[1] - XR[0]) * i) / 110);
    const onehot = an.w.map((_, k) => (k === an.best ? 1 : 0));
    const sets = { best: onehot, bma: an.w, stack: an.ws };
    const out = {} as Record<'best' | 'bma' | 'stack', { mean: [number, number][]; poly: [number, number][] }>;
    (Object.keys(sets) as (keyof typeof sets)[]).forEach((k) => {
      const mix = xs.map((x) => mixtureAt(an.fits, sets[k], x, sigma));
      out[k] = {
        mean: xs.map((x, i) => [x, mix[i].mean] as [number, number]),
        poly: [...xs.map((x, i) => [x, mix[i].mean + 1.96 * mix[i].sd] as [number, number]), ...xs.map((x, i) => [x, mix[i].mean - 1.96 * mix[i].sd] as [number, number]).reverse()],
      };
    });
    return out;
  }, [an, sigma]);

  const truthPts = useMemo(() => Array.from({ length: 111 }, (_, i) => XR[0] + ((XR[1] - XR[0]) * i) / 110).map((x) => [x, TRUTHS[truth].f(x)] as [number, number]), [truth]);

  const runRep = () => {
    let sb = 0;
    let sm = 0;
    let ss = 0;
    let win = 0;
    let cb = 0;
    let cm = 0;
    let mw = 0;
    const R = 100;
    for (let r = 0; r < R; r++) {
      const d = makePolyData(truth, n, sigma, 1000 + 37 * r, 150);
      const a = analyzePoly(d, sigma);
      sb += a.lpd.best;
      sm += a.lpd.bma;
      ss += a.lpd.stack;
      win += a.lpd.bma > a.lpd.best ? 1 : 0;
      cb += a.cover.best;
      cm += a.cover.bma;
      mw += Math.max(...a.w);
    }
    setRep({ key, best: sb / R, bma: sm / R, stack: ss / R, winBma: win / R, coverBest: cb / R, coverBma: cm / R, maxW: mw / R });
  };

  const maxW = an.w[an.best];
  const outside = !TRUTHS[truth].inside;

  // barras de probabilidad de modelo
  const W = Math.max(width, 260);
  const H = 96;
  const left = 34;
  const bw = (W - left - 10) / DEGREES.length;

  return (
    <Widget
      onReset={() => {
        setTruth(INIT.truth);
        setN(INIT.n);
        setSigma(INIT.sigma);
        setSeed(INIT.seed);
        setShowBest(true);
        setShowBma(true);
        setShowStk(false);
        setRep(null);
      }}
      hint="Elige la función verdadera, el número de datos y el ruido. Con «Otro conjunto» generas datos nuevos. Las bandas son la media ± 1.96 desviaciones de cada predictiva; «Repetir 100 veces» promedia las métricas sobre 100 conjuntos."
      controls={
        <>
          <Select label="Función que genera los datos" value={truth} onChange={(v) => { setTruth(v as Truth); setRep(null); }} options={(Object.keys(TRUTHS) as Truth[]).map((k) => ({ value: k, label: TRUTHS[k].label }))} />
          <Slider label="Datos, $n$" value={n} min={6} max={200} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label="Ruido (conocido), $\sigma$" value={sigma} min={0.1} max={0.5} step={0.05} onChange={setSigma} />
          <Button onClick={() => setSeed(seed + 1)}>Otro conjunto de datos</Button>
          <Toggle label="Mejor modelo (máxima evidencia)" checked={showBest} onChange={setShowBest} color={C_BEST} />
          <Toggle label="Promedio bayesiano (BMA)" checked={showBma} onChange={setShowBma} color={C_BMA} />
          <Toggle label="Stacking (LOO)" checked={showStk} onChange={setShowStk} color={C_STK} />
        </>
      }
      readouts={
        <>
          <Readout label="Semilla del conjunto" value={String(seed)} />
          <Readout label="Modelo de mayor evidencia" value={`grado ${DEGREES[an.best]}: ${pct(maxW, 0)}`} color={C_BEST} emphasis />
          <Readout label="Log densidad predictiva (prueba): mejor" value={num(an.lpd.best, 3)} color={C_BEST} />
          <Readout label="Log densidad predictiva: BMA" value={num(an.lpd.bma, 3)} color={C_BMA} emphasis />
          <Readout label="Log densidad predictiva: stacking" value={num(an.lpd.stack, 3)} color={C_STK} />
          <Readout label="Cobertura de ±1.96 sd: mejor / BMA" value={`${pct(an.cover.best, 0)} / ${pct(an.cover.bma, 0)}`} />
          <Callout tone={outside && maxW > 0.9 ? 'warn' : 'info'}>
            <RichText
              text={
                outside && maxW > 0.9
                  ? `La función verdadera no está en ningún grado y el BMA ya asigna el ${pct(maxW, 0)} a uno solo. La cobertura medida para esta muestra es ${pct(an.cover.bma, 0)}; concentrarse en un modelo no demuestra que sea correcto.`
                  : maxW < 0.6
                    ? `La evidencia está repartida (el mejor tiene el ${pct(maxW, 0)}): elegir uno tira la incertidumbre entre modelos, el promedio la conserva.`
                    : 'La evidencia favorece a un modelo, pero los demás aún pueden afectar a la predictiva promediada.'
              }
            />
          </Callout>
          {rep && rep.key === key ? (
            <Callout tone="good">
              <RichText
                text={`Media de 100 conjuntos con estos ajustes y 150 observaciones de prueba por conjunto: log densidad predictiva mejor ${num(rep.best, 3)}, BMA ${num(rep.bma, 3)}, stacking ${num(rep.stack, 3)}. El BMA supera al mejor en el ${pct(rep.winBma, 0)} de los conjuntos; la cobertura media es ${pct(rep.coverBest, 0)} (mejor) y ${pct(rep.coverBma, 0)} (BMA); el modelo dominante pesa de media ${pct(rep.maxW, 0)}.`}
              />
            </Callout>
          ) : (
            <Button onClick={runRep}>Repetir 100 veces</Button>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <Plot x={XR} y={[-2.2, 2.2]} equal={false} height={narrow ? 260 : 340} grid="major" xStep={0.5} yStep={1} xLabel="x" yLabel="y" ariaLabel="Datos, función verdadera y predictivas del mejor modelo, del promedio bayesiano y del stacking">
          {showBest && <Polygon points={grid.best.poly} fill={C_BEST} fillOpacity={0.14} />}
          {showBma && <Polygon points={grid.bma.poly} fill={C_BMA} fillOpacity={0.16} />}
          {showStk && <Polygon points={grid.stack.poly} fill={C_STK} fillOpacity={0.14} />}
          <Curve points={truthPts} color="var(--ink-2)" width={1.5} dashed />
          {showBest && <Curve points={grid.best.mean} color={C_BEST} width={2.25} />}
          {showBma && <Curve points={grid.bma.mean} color={C_BMA} width={2.25} />}
          {showStk && <Curve points={grid.stack.mean} color={C_STK} width={2.25} />}
          {data.x.map((x, i) => (
            <PointMark key={i} at={[x, data.y[i]]} color="var(--viz-1)" r={3.5} />
          ))}
        </Plot>
        <Legend
          items={[
            { label: 'datos', color: 'var(--viz-1)', kind: 'dot' },
            { label: 'función verdadera', color: 'var(--ink-2)', kind: 'dash' },
            { label: 'mejor modelo ± 1.96 sd', color: C_BEST, kind: 'line' },
            { label: 'BMA ± 1.96 sd', color: C_BMA, kind: 'line' },
            { label: 'stacking ± 1.96 sd', color: C_STK, kind: 'line' },
          ]}
        />
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.1rem 0.25rem' }}>
          <RichText text={`Peso de cada grado: probabilidad posterior (prior uniforme, prior de pesos $N(0, ${PRIOR_SD}^2)$) y stacking`} />
        </div>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label="Probabilidades posteriores y pesos de stacking por grado">
          <line x1={left} y1={72} x2={W - 6} y2={72} stroke="var(--line-strong)" />
          {[0, 0.5, 1].map((v) => (
            <text key={v} x={left - 6} y={r2(72 - v * 60 + 3.5)} textAnchor="end" fontSize={10} style={{ ...nodeFont, fill: 'var(--ink-3)', fontWeight: 500 }}>
              {v}
            </text>
          ))}
          {DEGREES.map((d, k) => {
            const x0 = left + k * bw;
            const h1 = an.w[k] * 60;
            const h2 = an.ws[k] * 60;
            return (
              <g key={d}>
                <rect x={r2(x0 + bw * 0.14)} y={r2(72 - h1)} width={r2(bw * 0.34)} height={r2(Math.max(h1, 0.5))} fill={C_BMA} opacity={0.9} />
                <rect x={r2(x0 + bw * 0.5)} y={r2(72 - h2)} width={r2(bw * 0.34)} height={r2(Math.max(h2, 0.5))} fill={C_STK} opacity={0.9} />
                <text x={r2(x0 + bw / 2)} y={86} textAnchor="middle" fontSize={11} style={{ ...nodeFont, fill: k === an.best ? 'var(--ink)' : 'var(--ink-2)' }}>
                  {`grado ${d}`}
                </text>
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: 'probabilidad posterior (BMA)', color: C_BMA, kind: 'area' },
            { label: 'peso de stacking', color: C_STK, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
