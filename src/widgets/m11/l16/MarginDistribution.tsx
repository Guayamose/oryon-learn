import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, RichText, Legend, Button } from '@/widgets/kit';
import { useWidth, useNarrow, pct, r2, sn, sampleSpheres, runAdaBoost, panelTitle, SvgText, Frame, scaleOf, logScaleOf, pathOf, linearTicks } from './lib';

/*
  Interactivo 2 de m11-l16: la distribución de márgenes.
  Pregunta: si el error de entrenamiento ya es 0, ¿qué sigue cambiando cuando AdaBoost añade rondas?
  Datos: modelo explícito de lib.ts, las esferas anidadas de la ecuación (10.2) de ESL: x ~ N(0, I₁₀), clase +1 si ‖x‖² > 9.34 (mediana de
  χ²₁₀). 500 ejemplos de entrenamiento y 3000 de test, AdaBoost discreto con árboles de profundidad 2 (Gini
  ponderado), 1000 rondas. Márgenes normalizados ρᵢ = yᵢ f(xᵢ)/Σα tras 5, 50, 500 y 1000 rondas.
  La cota de la lectura es la de Schapire, Freund, Bartlett y Lee (1998, teorema 5):
  P̂(ρ ≤ θ) ≤ ∏_t 2√(ε_t^{1−θ}(1 − ε_t)^{1+θ}), calculada con los ε_t de esta ejecución.
*/

const N = 500;
const M = 3000;
const T = 1000;
const SNAPS = [5, 50, 500, 1000] as const;
type Snap = (typeof SNAPS)[number];
const COLOR: Record<Snap, string> = { 5: 'var(--viz-4)', 50: 'var(--viz-3)', 500: 'var(--viz-1)', 1000: 'var(--viz-7)' };
const DASH: Record<Snap, string | undefined> = { 5: undefined, 50: '8 4', 500: '2 3', 1000: '8 3 2 3' };
type Zoom = 'full' | 'zoom';

export default function MarginDistribution({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(660, 260);
  const [seed, setSeed] = useState(1);
  const [sel, setSel] = useState<Snap>(500);
  const [theta, setTheta] = useState(0.05);
  const [zoom, setZoom] = useState<Zoom>('zoom');

  const run = useMemo(() => {
    const tr = sampleSpheres(N, seed);
    const te = sampleSpheres(M, 1000 + seed);
    return runAdaBoost(tr, T, 'tree2', { X: te.X, y: te.y, m: M }, { snapshots: [...SNAPS] });
  }, [seed]);
  const sorted = useMemo(() => {
    const out = new Map<Snap, Float64Array>();
    for (const k of SNAPS) out.set(k, Float64Array.from(run.margins!.get(k)!).sort());
    return out;
  }, [run]);
  const T0 = run.rounds.findIndex((r) => r.trainErr === 0) + 1;

  const W = Math.max(260, w);
  const H1 = narrow ? 240 : 270;
  const mg = { l: 44, r: 14, t: 10, b: 36 };
  const [x0, x1] = zoom === 'full' ? [-1, 1] : [-0.4, 0.6];
  const sx = scaleOf(x0, x1, mg.l, W - mg.r);
  const sy = scaleOf(0, 1, H1 - mg.b, mg.t);
  const xTicks = linearTicks(x0, x1, narrow ? 4 : 6);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: String(v) }));

  const cdfPath = (a: Float64Array) => {
    const pts: [number, number][] = [[sx(x0), sy(0)]];
    for (let i = 0; i < a.length; i++) {
      const x = Math.min(x1, Math.max(x0, a[i]));
      pts.push([sx(x), sy(i / a.length)]);
      pts.push([sx(x), sy((i + 1) / a.length)]);
    }
    pts.push([sx(x1), sy(1)]);
    return pathOf(pts);
  };
  const frac = (a: Float64Array, th: number) => {
    let c = 0;
    for (const v of a) if (v <= th) c++;
    return c / a.length;
  };
  const schapire = (k: number, th: number) => {
    let lg = 0;
    for (let t = 0; t < k; t++) {
      const e = run.rounds[t].eps;
      lg += Math.log(2) + 0.5 * ((1 - th) * Math.log(e) + (1 + th) * Math.log(1 - e));
    }
    return Math.exp(lg);
  };

  const a = sorted.get(sel)!;
  const r = run.rounds[sel - 1];
  const pTheta = frac(a, theta);
  const bnd = schapire(sel, theta);

  // panel inferior: errores frente a las rondas
  const H2 = narrow ? 190 : 200;
  const mg2 = { l: 44, r: 14, t: 10, b: 34 };
  const sx2 = logScaleOf(1, T, mg2.l, W - mg2.r);
  const sy2 = scaleOf(0, 0.5, H2 - mg2.b, mg2.t);
  const xT2 = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].filter((v) => !narrow || [1, 10, 100, 1000].includes(v)).map((v) => ({ v, label: String(v) }));
  const yT2 = [0, 0.1, 0.2, 0.3, 0.4, 0.5].map((v) => ({ v, label: `${Math.round(v * 100)} %` }));
  const errPath = (f: (k: number) => number) => pathOf(run.rounds.map((_, k) => [sx2(k + 1), sy2(Math.min(0.5, f(k)))]));

  const reset = () => {
    setSeed(1);
    setSel(500);
    setTheta(0.05);
    setZoom('zoom');
  };

  const after = T0 > 0 && sel >= T0;
  const msg = after
    ? (en ? `After ${sel} rounds training error has been zero since round ${T0}, but the vote keeps changing: minimum margin is ${sn(a[0], 3)} and only ${pct(pTheta, 1)} of examples have $\\rho \\le ${theta.toFixed(3)}$. Test error is ${pct(r.testErr, 1)} (at round ${T0} it was ${pct(run.rounds[T0 - 1].testErr, 1)}).` : `Tras ${sel} rondas el error de entrenamiento lleva en 0 desde la ronda ${T0}, pero el voto sigue cambiando: el margen mínimo es ${sn(a[0], 3)} y solo ${pct(pTheta, 1)} de los ejemplos tiene $\\rho \\le ${theta.toFixed(3)}$. El error de test es ${pct(r.testErr, 1)} (en la ronda ${T0} era ${pct(run.rounds[T0 - 1].testErr, 1)}).`)
    : (en ? `After ${sel} rounds some examples remain misclassified (negative margin): training error ${pct(r.trainErr, 1)}. Compare with 500 and 1000 rounds: the distribution’s left tail moves right.` : `Tras ${sel} rondas aún hay ejemplos mal clasificados (margen negativo): error de entrenamiento ${pct(r.trainErr, 1)}. Compara con 500 y 1000 rondas: la cola izquierda de la distribución se desplaza a la derecha.`);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Choose the highlighted round count and move θ: the readout compares the fraction of margins ≤ θ with the theorem’s bound." : "Elige el número de rondas que se resalta y mueve θ: la lectura compara la fracción de márgenes ≤ θ con la cota del teorema."}
      controls={
        <>
          <Segmented label={en ? "Highlight" : "Resaltar"} value={String(sel)} onChange={(v) => setSel(Number(v) as Snap)} options={SNAPS.map((k) => ({ value: String(k), label: `${k} ${en ? 'rounds' : 'rondas'}` }))} />
          <Slider label={en ? "Threshold $\\theta$" : "Umbral $\\theta$"} value={theta} min={0} max={0.3} step={0.005} onChange={setTheta} format={(v) => v.toFixed(3)} color="var(--accent)" />
          <Segmented label={en ? "Margin axis" : "Eje de márgenes"} value={zoom} onChange={setZoom} options={[{ value: 'full', label: '[−1, 1]' }, { value: 'zoom', label: '[−0.4, 0.6]' }]} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Other data' : 'Otros datos'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Training error" : "Error de entrenamiento"} value={pct(r.trainErr, 1)} color="var(--ink-2)" />
          <Readout label={en ? "Test error" : "Error de test"} value={pct(r.testErr, 2)} color="var(--viz-8)" emphasis />
          <Readout label={en ? "Minimum margin" : "Margen mínimo"} value={sn(a[0], 3)} color={COLOR[sel]} />
          <Readout label="$\hat P(\rho \le \theta)$" value={pct(pTheta, 1)} color={COLOR[sel]} />
          <Readout label={en ? "Bound $\\prod_t 2\\sqrt{\\varepsilon_t^{1-\\theta}(1-\\varepsilon_t)^{1+\\theta}}$" : "Cota $\\prod_t 2\\sqrt{\\varepsilon_t^{1-\\theta}(1-\\varepsilon_t)^{1+\\theta}}$"} value={bnd >= 1 ? `${bnd < 1e4 ? bnd.toFixed(2) : bnd.toExponential(1)} (${en ? 'vacuous' : 'vacía'})` : pct(bnd, 2)} />
          <Readout label={en ? "First round with zero training error" : "Primera ronda con error de entrenamiento 0"} value={T0 > 0 ? String(T0) : (en ? 'not reached' : 'no llega')} />
          <Callout tone={after ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Cumulative distribution of normalized margins $\\rho_i = y_i f(\\mathbf{x}_i)/\\sum_t\\alpha_t$ for 500 training examples" : "Distribución acumulada de los márgenes normalizados $\\rho_i = y_i f(\\mathbf{x}_i)/\\sum_t\\alpha_t$ de los 500 ejemplos de entrenamiento"} />
        </div>
        <Frame width={W} height={H1} m={mg} sx={sx} sy={sy} xTicks={xTicks} yTicks={yTicks} xLabel={en ? "normalized margin ρ" : "margen normalizado ρ"} ariaLabel={en ? "Cumulative margin distributions after 5, 50, 500 and 1000 rounds" : "Funciones de distribución acumulada de los márgenes tras 5, 50, 500 y 1000 rondas"}>
          <line x1={sx(0)} x2={sx(0)} y1={sy(0)} y2={sy(1)} stroke="var(--ink-3)" strokeWidth={1} />
          {SNAPS.filter((k) => k !== sel).map((k) => (
            <path key={k} d={cdfPath(sorted.get(k)!)} fill="none" stroke={COLOR[k]} strokeDasharray={DASH[k]} strokeWidth={1.5} opacity={0.55} />
          ))}
          <path d={cdfPath(a)} fill="none" stroke={COLOR[sel]} strokeDasharray={DASH[sel]} strokeWidth={2.8} />
          <line x1={sx(theta)} x2={sx(theta)} y1={sy(0)} y2={sy(1)} stroke="var(--accent)" strokeWidth={1.6} strokeDasharray="5 3" />
          <circle cx={sx(theta)} cy={sy(pTheta)} r={4.5} fill="var(--viz-surface)" stroke={COLOR[sel]} strokeWidth={2.2} />
          <SvgText x={sx(theta) + 6} y={sy(pTheta) - 6} size={10.5}>
            {`${pct(pTheta, 1)}`}
          </SvgText>
          <SvgText x={sx(0) - 4} y={sy(1) + 12} anchor="end" size={10} color="var(--ink-3)">
            mal clasificados
          </SvgText>
        </Frame>
        <Legend items={SNAPS.map((k) => ({ label: `${k} ${en ? 'rounds' : 'rondas'} (${k === 5 ? (en ? 'solid' : 'continua') : k === 50 ? (en ? 'long dashes' : 'guiones largos') : k === 500 ? (en ? 'dots' : 'puntos') : (en ? 'dash-dot' : 'trazo-punto')})`, color: COLOR[k], kind: k === 5 ? 'line' as const : 'dash' as const }))} />
        <div style={{ ...panelTitle, marginTop: '0.6rem' }}>{en ? "Training and test error versus number of rounds (log axis)" : "Error de entrenamiento y de test frente al número de rondas (eje logarítmico)"}</div>
        <Frame width={W} height={H2} m={mg2} sx={sx2} sy={sy2} xTicks={xT2} yTicks={yT2} xLabel={en ? "rounds" : "rondas"} ariaLabel={en ? "Training and test error versus rounds" : "Error de entrenamiento y de test frente a las rondas"}>
          {T0 > 0 && (
            <>
              <line x1={sx2(T0)} x2={sx2(T0)} y1={sy2(0)} y2={sy2(0.5)} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="4 3" />
              <SvgText x={sx2(T0) - 4} y={sy2(0.5) + 12} anchor="end" size={10} color="var(--ink-3)">
                {`entrenamiento = 0 (t = ${T0})`}
              </SvgText>
            </>
          )}
          <path d={errPath((k) => run.rounds[k].trainErr)} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} />
          <path d={errPath((k) => run.rounds[k].testErr)} fill="none" stroke="var(--viz-8)" strokeWidth={2.2} strokeDasharray="8 4" />
          {SNAPS.map((k) => (
            <circle key={k} cx={sx2(k)} cy={sy2(run.rounds[k - 1].testErr)} r={k === sel ? 5 : 3.5} fill={COLOR[k]} stroke="var(--viz-surface)" strokeWidth={1.4} />
          ))}
          <SvgText x={W - mg2.r - 4} y={r2(sy2(run.rounds[T - 1].testErr) - 8)} anchor="end" size={10} color="var(--viz-8)">
            {`test ${pct(run.rounds[T - 1].testErr, 1)}`}
          </SvgText>
        </Frame>
        <Legend
          items={[
            { label: en ? "training error" : "error de entrenamiento", color: 'var(--ink-2)', kind: 'line' },
            { label: en ? "test error (dashed)" : "error de test (discontinuo)", color: 'var(--viz-8)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
