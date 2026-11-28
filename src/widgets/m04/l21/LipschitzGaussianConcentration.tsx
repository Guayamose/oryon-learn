import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Select, Button, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  pct,
  sig,
  intFmt,
  panelTitle,
  twoCols,
  scaleOf,
  linearTicks,
  logTicks,
  linePath,
  histogram,
  normPdf,
  simulateGauss,
  GFUNCS,
  DIMS,
  GREPS,
  p2,
  type GKey,
  type GSim,
} from './lib';

/*
  Interactivo 3 de m04-l21: concentración sin dimensión.
  Pregunta: ¿por qué una función 1-Lipschitz de un vector gaussiano de dimensión 10⁴ fluctúa tan poco como una de dimensión 1?
  Para d de 1 a 10⁴ se muestrean 400 vectores Z ~ N(0, I_d) y se evalúan seis funciones: cuatro 1-Lipschitz respecto de
  la norma euclídea (norma, coordenada máxima, distancia al ortante positivo, mediana), la norma ℓ₁ (√d-Lipschitz en ℓ₂)
  y la norma al cuadrado (no Lipschitz). Izquierda: desviación típica de cada una frente a d (log-log) con la cota de
  Poincaré, √Var ≤ L = 1. Derecha: histograma de f − media para la función y la d elegidas, en una ventana fija de ±5,
  con la banda del 95 % de la concentración gaussiana, ±L√(2 log 40), y la densidad N(0, L²) del peor caso.
*/

const START_D = DIMS.indexOf(1000);
const LOGD = DIMS.map((d) => Math.log10(d));
const HALF = 5;
const TIS95 = Math.sqrt(2 * Math.log(40));
const PLAIN: Record<GKey, string> = {
  norm: 'Norma ‖z‖₂',
  max: 'Coordenada máxima',
  orth: 'Distancia al ortante',
  med: 'Mediana',
  l1: 'Norma ‖z‖₁ (no 1-Lipschitz en ℓ₂)',
  sq: 'Norma al cuadrado ‖z‖₂²',
};

export default function LipschitzGaussianConcentration({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [fk, setFk] = useState<GKey>('norm');
  const [di, setDi] = useState(START_D);
  const [seed, setSeed] = useState(1);
  const [sim, setSim] = useState<GSim | null>(null);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(340, 220);

  useEffect(() => {
    if (sim?.seed === seed) return;
    const id = window.setTimeout(() => setSim(simulateGauss(seed)), 30);
    return () => window.clearTimeout(id);
  }, [seed, sim]);
  const data = sim?.seed === seed ? sim : null;

  const d = DIMS[di];
  const info = GFUNCS.find((f) => f.key === fk)!;
  const L = info.lip(d);
  const lipschitz1 = Number.isFinite(L) && L === 1;

  /* ---------- panel A: desviación típica frente a d ---------- */
  const hA = narrow ? 260 : 320;
  const mA = { l: 40, r: 12, t: 14, b: 36 };
  const yLo = -2;
  const yHi = 2.5;
  const sxA = scaleOf(0, 4, mA.l, wA - mA.r);
  const syA = scaleOf(yLo, yHi, hA - mA.b, mA.t);

  /* ---------- panel B: histograma centrado ---------- */
  const hB = narrow ? 230 : 320;
  const mB = { l: 14, r: 14, t: 22, b: 36 };
  const sxB = scaleOf(-HALF, HALF, mB.l, wB - mB.r);
  const cur = data ? data.vals[fk][di] : null;
  const mean = data ? data.mean[fk][di] : NaN;
  const sd = data ? data.sd[fk][di] : NaN;
  const hist = useMemo(() => {
    if (!cur) return null;
    const centered = Array.from(cur, (v) => v - mean);
    return histogram(centered, -HALF, HALF, narrow ? 40 : 50);
  }, [cur, mean, narrow]);
  const binW = (2 * HALF) / (narrow ? 40 : 50);
  const cMax = hist ? Math.max(8, ...hist.counts) : 10;
  const peakRef = Number.isFinite(L) ? (GREPS * binW * normPdf(0)) / Math.min(L, 1e9) : 0;
  const yTop = Math.max(cMax, lipschitz1 ? peakRef : 0) * 1.1;
  const syB = scaleOf(0, yTop, hB - mB.b, mB.t);
  const refCurve = useMemo(() => {
    if (!lipschitz1) return null;
    const xs = Array.from({ length: 121 }, (_, i) => -HALF + (2 * HALF * i) / 120);
    return { xs, ys: xs.map((x) => GREPS * binW * normPdf(x)) };
  }, [lipschitz1, binW]);
  const outside = hist ? hist.outside / GREPS : 0;

  const reset = () => {
    setFk('norm');
    setDi(START_D);
  };

  const tone = !data ? 'info' : lipschitz1 ? 'good' : 'warn';
  const msg = !data
    ? (en ? "Simulating…" : 'Simulando…')
    : lipschitz1
      ? `${fk === 'med' ? `La media es 0 por simetría (la simulada, ${sig(mean)})` : `La media vale ${sig(mean)} y crece con $d$`}, pero la desviación típica, ${sig(sd)}, no pasa de $L = 1$ en ninguna dimensión: la concentración gaussiana no ve $d$.`
      : fk === 'l1'
        ? `$\\norm{\\vb{z}}_1$ es 1-Lipschitz respecto de $\\norm{\\cdot}_1$, pero respecto de la euclídea su constante es $\\sqrt d = ${sig(Math.sqrt(d))}$. La desviación típica, ${sig(sd)}, crece como $0.6\\sqrt d$: el teorema exige la norma euclídea.`
        : `$\\norm{\\vb{z}}_2^2$ tiene gradiente $2\\vb{z}$, de norma cerca de $2\\sqrt d$: no es Lipschitz. Su desviación típica es $\\sqrt{2d} = ${sig(Math.sqrt(2 * d))}$ y el histograma no cabe en la ventana.`;

  const msgEn = !data
    ? 'Simulating…'
    : lipschitz1
      ? `${fk === 'med' ? `The mean is 0 by symmetry (simulated: ${sig(mean)})` : `The mean is ${sig(mean)} and grows with $d$`}, but the standard deviation, ${sig(sd)}, stays below $L = 1$ in every dimension: Gaussian concentration does not see $d$.`
      : fk === 'l1'
        ? `$\\norm{\\vb{z}}_1$ is 1-Lipschitz with respect to $\\norm{\\cdot}_1$, but its Euclidean constant is $\\sqrt d = ${sig(Math.sqrt(d))}$. Standard deviation ${sig(sd)} grows like $0.6\\sqrt d$: the theorem requires the Euclidean norm.`
        : `$\\norm{\\vb{z}}_2^2$ has gradient $2\\vb{z}$, with norm near $2\\sqrt d$: it is not Lipschitz. Its standard deviation is $\\sqrt{2d} = ${sig(Math.sqrt(2 * d))}$ and the histogram exceeds the window.`;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Move dimension from 1 to 10⁴: the norm's mean rises from 0.8 to 100 and the histogram barely changes. Then choose the squared norm or the ℓ₁ norm." : "Arrastra la dimensión de 1 a 10⁴: la media de la norma pasa de 0.8 a 100 y el histograma ni se inmuta. Después elige la norma al cuadrado o la norma ℓ₁."}
      controls={
        <>
          <Select label={en ? "Function f(Z)" : "Función f(Z)"} value={fk} options={GFUNCS.map((f) => ({ value: f.key, label: en ? ({ norm: "Norm ‖z‖₂", max: "Maximum coordinate", orth: "Distance to orthant", med: "Median", l1: "Norm ‖z‖₁ (not 1-Lipschitz in ℓ₂)", sq: "Squared norm ‖z‖₂²" } as Record<GKey, string>)[f.key] : PLAIN[f.key] }))} onChange={setFk} />
          <Slider label={en ? "Dimension $d$" : "Dimensión $d$"} value={di} min={0} max={DIMS.length - 1} step={1} onChange={setDi} format={() => intFmt(d)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New" : "Otras"} {GREPS} {en ? "samples" : "muestras"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Mean of f" : "Media de f"} value={data ? sig(mean) : '…'} />
          <Readout label={en ? "Standard deviation of f" : "Desviación típica de f"} value={data ? sig(sd) : '…'} color={info.color} emphasis />
          <Readout label={en ? "Lipschitz constant in $\\ell_2$" : "Constante de Lipschitz en $\\ell_2$"} value={Number.isFinite(L) ? sig(L) : (en ? "not Lipschitz" : 'no es Lipschitz')} />
          <Readout label={en ? "Guaranteed 95% half-width, $L\\sqrt{2\\log 40}$" : "Semianchura del 95 % garantizada, $L\\sqrt{2\\log 40}$"} value={Number.isFinite(L) ? sig(L * TIS95) : '∞'} />
          <Readout label={`${en ? "Samples outside window" : "Muestras fuera de la ventana"} ±${HALF}`} value={data ? pct(outside, 1) : '…'} />
          <Callout tone={tone}>
            <RichText text={en ? msgEn : msg} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.15)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Standard deviation of $f(\\vb{Z})$, $\\vb{Z} \\sim \\Normal(\\vb{0}, \\mat{I}_d)$, versus $d$" : "Desviación típica de $f(\\vb{Z})$, $\\vb{Z} \\sim \\Normal(\\vb{0}, \\mat{I}_d)$, frente a $d$"} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={logTicks(0, 4, false)} yTicks={logTicks(yLo, yHi, false)} xLabel={en ? "dimension d (log scale)" : "dimensión d (escala logarítmica)"} ariaLabel={en ? "Standard deviation of six Gaussian vector functions versus dimension" : "Desviación típica de seis funciones de un vector gaussiano frente a la dimensión"}>
              <rect x={mA.l} y={syA(0)} width={wA - mA.l - mA.r} height={Math.max(0, p2(syA(yLo) - syA(0)))} fill="var(--viz-3)" opacity={0.07} />
              <line x1={mA.l} x2={wA - mA.r} y1={syA(0)} y2={syA(0)} stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="6 4" />
              <SvgText x={wA - mA.r - 4} y={syA(0) - 7} anchor="end" color="var(--ink-2)">
                Poincaré: √Var ≤ L = 1
              </SvgText>
              {data &&
                GFUNCS.map((f) => (
                  <path key={f.key} d={linePath(LOGD, data.sd[f.key].map((v) => Math.log10(Math.max(1e-6, v))), sxA, syA)} fill="none" stroke={f.color} strokeWidth={f.key === fk ? 3 : 1.4} strokeOpacity={f.key === fk ? 1 : 0.55} />
                ))}
              <line x1={sxA(LOGD[di])} x2={sxA(LOGD[di])} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.2} strokeOpacity={0.55} />
              {data && <circle cx={sxA(LOGD[di])} cy={syA(Math.log10(Math.max(1e-6, sd)))} r={4.6} fill={info.color} stroke="var(--viz-surface)" strokeWidth={1.5} />}
              {!data && (
                <SvgText x={(mA.l + wA - mA.r) / 2} y={hA / 2} anchor="middle" color="var(--ink-3)">
                  simulando 8·10⁶ normales…
                </SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend items={GFUNCS.map((f) => ({ label: en ? ({ norm: "‖z‖₂", max: "max zᵢ", orth: "orthant distance", med: "median", l1: "‖z‖₁", sq: "‖z‖₂²" } as Record<GKey, string>)[f.key] : f.short, color: f.color, kind: 'line' as const }))} />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `$f - \\text{mean}$ with $d = ${intFmt(d).replace(/ /g, '\\,')}$ (${GREPS} samples, fixed window)` : `$f - \\text{media}$ con $d = ${intFmt(d).replace(/ /g, '\\,')}$ (${GREPS} muestras, ventana fija)`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(-HALF, HALF, narrow ? 5 : 10)} yTicks={[]} xLabel={en ? "f(Z) − mean" : "f(Z) − media"} ariaLabel={en ? "Histogram of the centered function with Gaussian concentration band" : "Histograma de la función centrada con la banda de la concentración gaussiana"}>
              {Number.isFinite(L) && <rect x={sxB(Math.max(-HALF, -L * TIS95))} y={mB.t} width={Math.max(0, p2(sxB(Math.min(HALF, L * TIS95)) - sxB(Math.max(-HALF, -L * TIS95))))} height={hB - mB.t - mB.b} fill="var(--viz-3)" opacity={0.1} />}
              {hist &&
                hist.counts.map((cnt, k) => {
                  if (!cnt) return null;
                  const a = sxB(hist.edges[k]);
                  const b = sxB(hist.edges[k + 1]);
                  return <rect key={k} x={p2(a + 0.4)} y={syB(cnt)} width={Math.max(1, p2(b - a - 0.8))} height={Math.max(0, p2(syB(0) - syB(cnt)))} fill={info.color} opacity={0.8} />;
                })}
              {refCurve && <path d={linePath(refCurve.xs, refCurve.ys, sxB, syB)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 3" />}
              {Number.isFinite(L) && L * TIS95 < HALF && (
                <>
                  <line x1={sxB(-L * TIS95)} x2={sxB(-L * TIS95)} y1={mB.t} y2={hB - mB.b} stroke="var(--viz-3)" strokeWidth={1.8} />
                  <line x1={sxB(L * TIS95)} x2={sxB(L * TIS95)} y1={mB.t} y2={hB - mB.b} stroke="var(--viz-3)" strokeWidth={1.8} />
                  <SvgText x={sxB(L * TIS95) + 4} y={mB.t + 12} color="var(--viz-3)">
                    95 %
                  </SvgText>
                </>
              )}
              {!lipschitz1 && data && (
                <SvgText x={(mB.l + wB - mB.r) / 2} y={mB.t + 12} anchor="middle" color="var(--viz-8)">
                  {Number.isFinite(L) && L * TIS95 >= HALF ? `${en ? "guaranteed band" : "banda garantizada"} ±${sig(L * TIS95)}: ${en ? "outside window" : "no cabe"}` : (en ? "no guarantee: not Lipschitz" : 'sin garantía: no es Lipschitz')}
                </SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "simulated histogram" : 'histograma simulado'), color: info.color, kind: 'area' },
                { label: (en ? "$\\Normal(0, 1)$ density, that of $f(\\vb{z}) = z_1$" : 'densidad $\\Normal(0, 1)$, la de $f(\\vb{z}) = z_1$'), color: 'var(--ink-2)', kind: 'dash' },
                { label: (en ? "guaranteed 95% band" : 'banda del 95 % garantizada'), color: 'var(--viz-3)', kind: 'area' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
