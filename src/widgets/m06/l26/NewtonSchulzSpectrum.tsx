import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Segment,
  Polygon,
  PointMark,
  Slider,
  Select,
  Segmented,
  Readout,
  LiveTex,
  Callout,
  RichText,
  ControlGroup,
  Player,
  useStepper,
  usePlot,
  rng,
  num,
  useNarrow,
} from '@/widgets/kit';
import { nsIter, nsPoly, px, PlotText, useMounted } from './lib';

/*
  Interactivo 2 de m06-l26: Newton-Schulz en acción.
  Pregunta: ¿cómo puede un polinomio en la matriz, sin SVD, dejar todos los valores singulares en 1?
  Un polinomio impar p(X) = aX + b(XXᵀ)X + c(XXᵀ)²X actúa sobre cada valor singular por separado: σ ↦ p(σ).
  Se sigue el espectro de una matriz gradiente de 128 × 512 (ley de potencias más un suelo de ruido), normalizado
  por Frobenius. Arriba, cada valor singular es un punto (log σ₀, σ tras k pasos) sobre la curva p∘…∘p; abajo, el
  histograma de los σ actuales y el polinomio de un paso. El lector cambia los coeficientes (cúbica clásica, la
  quíntica de Muon o los suyos), la normalización y el número de pasos.
*/

type Coef = [number, number, number];
type PresetKey = 'cubic' | 'muon' | 'custom';
const PRESETS: Record<Exclude<PresetKey, 'custom'>, { label: string; coef: Coef }> = {
  cubic: { label: 'Cúbica clásica', coef: [1.5, -0.5, 0] },
  muon: { label: 'Quíntica de Muon', coef: [3.4445, -4.775, 2.0315] },
};
type NormKey = 'frob' | 'spec' | 'none';
const N = 128;
const KMAX = 14;
const BAND = 0.35;
const K0 = 5;

/** espectro de un gradiente realista: unos pocos valores grandes que decaen como i^(−α) y un suelo de ruido */
function spectrum(alpha: number): number[] {
  const R = rng(11);
  const s: number[] = [];
  for (let i = 1; i <= N; i++) s.push(Number((i ** -alpha * Math.exp(0.15 * R.normal()) + 0.0004 * (1 + 0.3 * R.uniform())).toPrecision(6)));
  return s.sort((a, b) => b - a);
}

const LOGMIN = -4;
const LOGMAX = 0.6;

function Rug({ xs, color }: { xs: number[]; color: string }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {xs.map((x, i) => (
        <line key={i} x1={px(sx(x))} x2={px(sx(x))} y1={px(sy(0) - 1)} y2={px(sy(0) - 9)} stroke={color} strokeWidth={1} opacity={0.5} />
      ))}
    </g>
  );
}

function Bars({ counts, x0, w, color }: { counts: number[]; x0: number; w: number; color: string }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {counts.map((c, i) =>
        c > 0 ? (
          <rect key={i} x={px(sx(x0 + i * w) + 0.5)} y={px(sy(c))} width={px(Math.max(1, sx(x0 + (i + 1) * w) - sx(x0 + i * w) - 1))} height={px(sy(0) - sy(c))} fill={color} opacity={0.85} rx={1} />
        ) : null,
      )}
    </g>
  );
}

export default function NewtonSchulzSpectrum({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('muon');
  const [coef, setCoef] = useState<Coef>(PRESETS.muon.coef);
  const [norm, setNorm] = useState<NormKey>('frob');
  const [alpha, setAlpha] = useState(1.3);
  const stepper = useStepper(KMAX + 1, { interval: 650 });
  const k = stepper.step;
  // estado inicial: los cinco pasos de Muon ya aplicados
  useEffect(() => stepper.setStep(K0), []); // eslint-disable-line react-hooks/exhaustive-deps
  const narrow = useNarrow();
  const mounted = useMounted();

  const raw = useMemo(() => spectrum(alpha), [alpha]);
  const s0 = useMemo(() => {
    const fro = Math.sqrt(raw.reduce((t, x) => t + x * x, 0));
    const scale = norm === 'frob' ? 1 / fro : norm === 'spec' ? 1 / raw[0] : 2 / raw[0]; // sin normalizar: σ_max = 2, fuera de la cuenca (0, √3) de la cúbica
    return raw.map((x) => x * scale);
  }, [raw, norm]);
  const sk = useMemo(() => s0.map((x) => nsIter(x, coef, k)), [s0, coef, k]);

  const inBand = sk.filter((x) => Math.abs(x - 1) < BAND).length / N;
  const diverged = sk.some((x) => !Number.isFinite(x) || Math.abs(x) > 50);
  const negative = sk.some((x) => x < -1e-9);
  const sMin = Math.min(...sk);
  const sMax = Math.max(...sk);
  // pasos necesarios para que todos queden en la banda
  const needed = useMemo(() => {
    for (let j = 0; j <= 40; j++) if (s0.every((x) => Math.abs(nsIter(x, coef, j) - 1) < BAND)) return j;
    return null;
  }, [s0, coef]);

  // histograma de los σ actuales en [0, 1.6]
  const BINS = 32;
  const W = 1.6 / BINS;
  const counts = new Array(BINS).fill(0);
  for (const x of sk) if (x >= 0 && x < 1.6) counts[Math.min(BINS - 1, Math.floor(x / W))]++;
  const cmax = Math.max(8, ...counts);

  const pointColor = 'var(--viz-1)';
  const curveColor = 'var(--viz-5)';
  const bandColor = 'var(--viz-6)';
  const coefTex = `p(\\sigma) = ${num(coef[0], 4).replace('−', '-')}\\,\\sigma ${coef[1] < 0 ? '-' : '+'} ${num(Math.abs(coef[1]), 4)}\\,\\sigma^3 ${coef[2] < 0 ? '-' : '+'} ${num(Math.abs(coef[2]), 4)}\\,\\sigma^5`;

  const status = diverged
    ? { tone: 'warn' as const, text: (en ? "Some singular values escape: the polynomial takes them to 1 only if they start inside its basin. Normalize the matrix before iterating." : 'Algunos valores singulares se escapan: el polinomio solo los lleva a 1 si empiezan dentro de su cuenca. Normaliza la matriz antes de iterar.') }
    : negative
      ? { tone: 'warn' as const, text: (en ? "Some values cross into negative territory: the resulting factor is no longer $\\mat{U}\\mat{V}\\T$ in those directions." : 'Hay valores que cruzan a negativo: el factor resultante deja de ser $\\mat{U}\\mat{V}\\T$ en esas direcciones.') }
      : k > 0 && inBand === 1
        ? { tone: 'good' as const, text: `${en ? "All singular values are in" : "Todos los valores singulares están en"} $[${1 - BAND}, ${1 + BAND}]$ ${en ? "after" : "tras"} ${k} ${en ? "steps" : "pasos"} (${3 * k} ${en ? "matrix products" : "productos de matrices"}).` }
        : null;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setPreset('muon');
        setCoef(PRESETS.muon.coef);
        setNorm('frob');
        setAlpha(1.3);
        stepper.setPlaying(false);
        stepper.setStep(K0);
      }}
      hint={en ? "Press play and watch the points rise toward the green band. Switch to the classical cubic: how many steps do the smallest values need?" : "Pulsa reproducir y mira subir los puntos hacia la banda verde. Cambia a la cúbica clásica: ¿cuántos pasos necesita para los valores más pequeños?"}
      controls={
        <>
              <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
                <Player locale={locale} stepper={stepper} label={(s) => `k = ${s}`} />
              </div>
              <Select
                label={en ? "Polynomial" : "Polinomio"}
                value={preset}
                options={[
                  { value: 'muon', label: en ? "Muon quintic" : PRESETS.muon.label },
                  { value: 'cubic', label: en ? "Classical cubic" : PRESETS.cubic.label },
                  { value: 'custom', label: (en ? "Custom coefficients" : 'Coeficientes propios') },
                ]}
                onChange={(v) => {
                  setPreset(v);
                  if (v !== 'custom') setCoef(PRESETS[v].coef);
                }}
              />
              <Segmented
                label={en ? "Prior normalization" : "Normalización previa"}
                value={norm}
                options={[
                  { value: 'frob', label: 'Frobenius' },
                  { value: 'spec', label: (en ? "Spectral" : 'Espectral') },
                  { value: 'none', label: (en ? "None" : 'Ninguna') },
                ]}
                onChange={setNorm}
              />
              <Slider label={en ? "Spectrum decay $\\alpha$" : String.raw`Decaimiento del espectro $\alpha$`} value={alpha} min={0.3} max={2} step={0.05} onChange={setAlpha} format={(v) => num(v, 2)} />
              {preset === 'custom' && (
                <ControlGroup title={en ? "Coefficients" : "Coeficientes"}>
                  <Slider label="$a$" value={coef[0]} min={0} max={4} step={0.05} onChange={(v) => setCoef([v, coef[1], coef[2]])} format={(v) => num(v, 2)} />
                  <Slider label="$b$" value={coef[1]} min={-6} max={1} step={0.05} onChange={(v) => setCoef([coef[0], v, coef[2]])} format={(v) => num(v, 2)} />
                  <Slider label="$c$" value={coef[2]} min={-1} max={4} step={0.05} onChange={(v) => setCoef([coef[0], coef[1], v])} format={(v) => num(v, 2)} />
                </ControlGroup>
              )}
              <div style={{ gridColumn: '1 / -1', minWidth: 0, overflowX: 'auto' }}>
                <LiveTex tex={coefTex} />
              </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Steps $k$ (matrix products)" : "Pasos $k$ (productos de matrices)"} value={`${k} (${3 * k})`} />
          <Readout label={en ? "Current $\\sigma_{\\min}$" : String.raw`$\sigma_{\min}$ actual`} value={num(sMin, 4)} />
          <Readout label={en ? "Current $\\sigma_{\\max}$" : String.raw`$\sigma_{\max}$ actual`} value={Math.abs(sMax) >= 1e5 ? '∞' : num(sMax, 3)} />
          <Readout label={`${en ? "Fraction with" : "Fracción con"} $\\abs{\\sigma - 1} < ${BAND}$`} value={`${num(100 * inBand, 0)} %`} emphasis />
          <Readout label={en ? "Steps to bring all values into the band" : "Pasos para meterlos todos"} value={needed === null ? (en ? "more than 40" : 'más de 40') : String(needed)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={`${en ? "Each singular value after" : "Cada valor singular tras"} $k = ${k}$ ${en ? "steps versus its initial value (log scale)" : "pasos, frente a su valor inicial (escala logarítmica)"}`} />
          </div>
          <Plot x={[LOGMIN, LOGMAX]} y={[-0.15, 1.65]} equal={false} height={narrow ? 250 : 300} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 6, right: 8 }} ariaLabel={en ? "Singular values after k Newton-Schulz steps versus their initial values" : "Valores singulares tras k pasos de Newton-Schulz frente a su valor inicial"}>
            <Polygon points={[[LOGMIN, 1 - BAND], [LOGMAX, 1 - BAND], [LOGMAX, 1 + BAND], [LOGMIN, 1 + BAND]]} fill={bandColor} fillOpacity={0.12} />
            {[0, 0.5, 1, 1.5].map((y) => (
              <g key={y}>
                <Segment from={[LOGMIN, y]} to={[LOGMAX, y]} color="var(--viz-grid)" width={1} />
                {y > 0 && (
                  <PlotText at={[LOGMIN, y]} anchor="start" offset={[3, -7]}>
                    {num(y, 1)}
                  </PlotText>
                )}
              </g>
            ))}
            {[-4, -3, -2, -1, 0].map((e) => (
              <g key={e}>
                <Segment from={[e, -0.15]} to={[e, 1.65]} color="var(--viz-grid)" width={1} />
                <PlotText at={[e, -0.15]} offset={[e === LOGMIN ? 14 : 0, -8]}>
                  {e === 0 ? 'σ₀ = 1' : `10${['⁻⁴', '⁻³', '⁻²', '⁻¹'][e + 4]}`}
                </PlotText>
              </g>
            ))}
            <Segment from={[LOGMIN, 0]} to={[LOGMAX, 0]} color="var(--viz-axis)" width={1.25} />
            {mounted && (<>
            {k === 0 ? (
              <FunctionGraph f={(e) => 10 ** e} color={curveColor} width={2} />
            ) : (
              <FunctionGraph f={(e) => Math.max(-0.3, Math.min(2, nsIter(10 ** e, coef, k)))} color={curveColor} width={2} samples={500} />
            )}
            {s0.map((x, i) => {
              const e = Math.log10(Math.max(x, 1e-6));
              if (e < LOGMIN || e > LOGMAX) return null;
              const y = Math.max(-0.12, Math.min(1.62, sk[i]));
              return <PointMark key={i} at={[e, y]} color={pointColor} r={3} />;
            })}
            <Rug xs={s0.map((x) => Math.log10(Math.max(x, 1e-6))).filter((e) => e >= LOGMIN && e <= LOGMAX)} color={pointColor} />
            </>)}
          </Plot>
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: '0.5rem' }}>
          <div>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
              <RichText text={`${en ? "Histogram of" : "Histograma de los"} $\\sigma$ ${en ? "after" : "tras"} $k = ${k}$ ${en ? "steps" : "pasos"}`} />
            </div>
            <Plot x={[0, 1.6]} y={[-cmax * 0.22, cmax * 1.08]} equal={false} height={narrow ? 130 : 140} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 4, top: 4, right: 8 }} ariaLabel={en ? "Histogram of singular values" : "Histograma de valores singulares"}>
              <Polygon points={[[1 - BAND, 0], [1 + BAND, 0], [1 + BAND, cmax * 1.08], [1 - BAND, cmax * 1.08]]} fill={bandColor} fillOpacity={0.12} />
              <Bars counts={counts} x0={0} w={W} color={pointColor} />
              <Segment from={[0, 0]} to={[1.6, 0]} color="var(--viz-axis)" width={1.25} />
              {[0, 0.5, 1, 1.5].map((x) => (
                <PlotText key={x} at={[x, -cmax * 0.11]} offset={[x === 0 ? 2 : 0, 0]} anchor={x === 0 ? 'start' : 'middle'}>
                  {x === 0 ? 'σ = 0' : num(x, 1)}
                </PlotText>
              ))}
            </Plot>
          </div>
          <div>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
              <RichText text={en ? "One step: $\\sigma \\mapsto p(\\sigma)$ alongside the diagonal" : String.raw`Un paso: $\sigma \mapsto p(\sigma)$ junto a la diagonal`} />
            </div>
            <Plot x={[0, 2]} y={[-0.6, 1.8]} equal={false} height={narrow ? 150 : 160} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 4, top: 4, right: 8 }} ariaLabel={en ? "One-step Newton-Schulz polynomial" : "Polinomio de un paso de Newton-Schulz"}>
              <Polygon points={[[0, 1 - BAND], [2, 1 - BAND], [2, 1 + BAND], [0, 1 + BAND]]} fill={bandColor} fillOpacity={0.12} />
              <Segment from={[0, 0]} to={[2, 0]} color="var(--viz-axis)" width={1.25} />
              <Segment from={[0, 0]} to={[1.8, 1.8]} color="var(--ink-3)" width={1} dashed />
              <Segment from={[1, -0.6]} to={[1, 1.8]} color="var(--viz-grid)" width={1} />
              <FunctionGraph f={(s) => nsPoly(s, coef)} color={curveColor} width={2} />
              {preset === 'cubic' && <PointMark at={[Math.sqrt(3), 0]} color="var(--viz-8)" r={4} hollow />}
              {sk.map((x, i) => (x >= 0 && x <= 2 && i % 2 === 0 ? <PointMark key={i} at={[x, Math.max(-0.58, Math.min(1.78, nsPoly(x, coef)))]} color={pointColor} r={2.5} /> : null))}
              {[0, 1, 2].map((x) => (
                <PlotText key={x} at={[x, -0.6]} offset={[x === 0 ? 4 : x === 2 ? -4 : 0, -8]} anchor={x === 0 ? 'start' : x === 2 ? 'end' : 'middle'}>
                  {x === 0 ? 'σ = 0' : String(x)}
                </PlotText>
              ))}
              {preset === 'cubic' && (
                <PlotText at={[Math.sqrt(3), 0]} offset={[0, -12]} style={{ fill: 'var(--viz-8)' }}>
                  √3
                </PlotText>
              )}
            </Plot>
          </div>
        </div>
      </div>
    </Widget>
  );
}
