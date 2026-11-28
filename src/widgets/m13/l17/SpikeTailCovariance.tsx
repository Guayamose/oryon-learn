import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, LineChart, num, useNarrow, useWidth, r2 } from '@/widgets/kit';
import { makeSpectrum, effectiveRanks, simulateRisk } from './lib';

/*
  Interactivo 2 de m13-l17: diseñar un espectro benigno.
  Modelo explícito: x = Sigma^{1/2} z con z ~ N(0, I), Sigma diagonal con k autovalores de señal iguales a 1 y una
  cola de p_t autovalores con perfil i^(-alpha) y suma «masa de la cola», agrupados en 14 bloques de índices
  logarítmicos (el espectro dibujado es exactamente el escalonado que se simula). theta* reparte norma 1 entre las
  k direcciones de señal; ruido de varianza sigma^2. Se calculan r_0, k* = min{k : r_k >= b n} con b = 1, r_{k*} y
  R_{k*}, y se simula el riesgo en exceso del interpolador de mínima norma (sesgo theta*^T B theta* y varianza
  sigma^2 tr(C), lema 7 de Bartlett et al.) promediando 6 muestras exactas: la cola entra solo por las matrices de
  Gram de sus bloques, que siguen distribuciones de Wishart y se muestrean con la descomposición de Bartlett.
*/

type Preset = 'benigno' | 'corta' | 'pesada' | 'empinada';
const PRESETS: Record<Preset, { k: number; logPt: number; logMass: number; alpha: number }> = {
  // los mismos cuatro espectros que la celda «Interpolación benigna: cuatro espectros», con n = 50
  benigno: { k: 5, logPt: Math.log10(5000), logMass: Math.log10(5), alpha: 0 },
  corta: { k: 5, logPt: Math.log10(75), logMass: Math.log10(5), alpha: 0 },
  pesada: { k: 5, logPt: Math.log10(5000), logMass: Math.log10(150), alpha: 0 },
  empinada: { k: 5, logPt: Math.log10(5000), logMass: Math.log10(5), alpha: 1.5 },
};

const TICK: Record<number, string> = { [-3]: '0.001', [-2]: '0.01', [-1]: '0.1', 0: '1', 1: '10', 2: '100' };
const C_SIG = 'var(--viz-2)';
const C_TAIL = 'var(--viz-1)';
const C_BIAS = 'var(--viz-7)';
const C_VAR = 'var(--viz-3)';
const C_TOT = 'var(--viz-5)';

function RiskBars({ bias, variance, theory, sigma2, locale }: { bias: number; variance: number; theory: number | null; sigma2: number; locale: Locale }) {
  const en = locale === 'en';
  const [ref, width] = useWidth<HTMLDivElement>(420);
  const lo = -3;
  const hi = 2;
  const L = 116;
  const R = 14;
  const X = (v: number) => r2(L + ((Math.log10(Math.min(Math.max(v, 10 ** lo), 10 ** hi)) - lo) / (hi - lo)) * (width - L - R));
  const rows = [
    { label: (en ? "bias" : 'sesgo'), v: bias, c: C_BIAS },
    { label: (en ? "variance" : 'varianza'), v: variance, c: C_VAR },
    { label: (en ? "excess risk" : 'riesgo en exceso'), v: bias + variance, c: C_TOT },
  ];
  const H = 178;
  const y0 = 18;
  const bh = 26;
  const gap = 18;
  const refs = [
    { v: sigma2, label: (en ? "σ² (noise)" : 'σ² (ruido)'), dash: '5 4', top: true },
    { v: 1, label: (en ? "zero-predictor risk" : 'riesgo nulo'), dash: '2 3', top: false },
  ];
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg viewBox={`0 0 ${width} ${H}`} width={width} height={H} style={{ display: 'block', width: '100%', height: 'auto', overflow: 'visible' }} role="img" aria-label={en ? "Bias, variance and excess risk on a log scale" : "Sesgo, varianza y riesgo en exceso en escala logarítmica"}>
        {[-3, -2, -1, 0, 1, 2].map((e) => (
          <g key={e}>
            <line x1={X(10 ** e)} x2={X(10 ** e)} y1={y0 - 6} y2={y0 + 3 * (bh + gap) - gap + 4} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={X(10 ** e)} y={y0 + 3 * (bh + gap) - gap + 20} textAnchor="middle" fontSize={11} fill="var(--ink-3)">
              {TICK[e]}
            </text>
          </g>
        ))}
        {rows.map((r, i) => (
          <g key={r.label}>
            <text x={L - 8} y={y0 + i * (bh + gap) + bh / 2 + 4} textAnchor="end" fontSize={12} fill="var(--ink-2)">
              {r.label}
            </text>
            <rect x={L} y={y0 + i * (bh + gap)} width={Math.max(0, X(r.v) - L)} height={bh} rx={3} fill={r.c} opacity={0.85} />
            <text x={Math.min(X(r.v) + 6, width - R - 30)} y={y0 + i * (bh + gap) + bh / 2 + 4} fontSize={11} fill="var(--ink)">
              {num(r.v, 3)}
            </text>
          </g>
        ))}
        {theory !== null && (
          <g>
            <line x1={X(theory)} x2={X(theory)} y1={y0 + (bh + gap) - 4} y2={y0 + (bh + gap) + bh + 4} stroke="var(--ink)" strokeWidth={2} />
            <text x={X(theory)} y={y0 + (bh + gap) - 7} textAnchor="middle" fontSize={10} fill="var(--ink)">
              {en ? 'theory' : 'teoría'}
            </text>
          </g>
        )}
        {refs.map((rf) => (
          <g key={rf.label}>
            <line x1={X(rf.v)} x2={X(rf.v)} y1={y0 - 10} y2={y0 + 3 * (bh + gap) - gap + 4} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray={rf.dash} />
            <text x={X(rf.v)} y={rf.top ? y0 - 12 : y0 + 3 * (bh + gap) - gap + 34} textAnchor="middle" fontSize={10} fill="var(--ink-2)">
              {rf.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function SpikeTailCovariance({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [preset, setPreset] = useState<Preset | 'propio'>('benigno');
  const [k, setK] = useState(5);
  const [logPt, setLogPt] = useState(PRESETS.benigno.logPt);
  const [logMass, setLogMass] = useState(PRESETS.benigno.logMass);
  const [alpha, setAlpha] = useState(0);
  const [n, setN] = useState(50);
  const [sigma, setSigma] = useState(0.5);
  const pT = Math.round(10 ** logPt);
  const mass = 10 ** logMass;

  const S = useMemo(() => makeSpectrum(k, pT, mass, alpha), [k, pT, mass, alpha]);
  const ranks = useMemo(() => effectiveRanks(S, n), [S, n]);
  const sim = useMemo(() => simulateRisk(S, n, 6, 12345), [S, n]);
  const s2 = sigma * sigma;
  const variance = s2 * sim.variance;
  const theory = ranks.kStar !== null && ranks.RK !== null ? s2 * (ranks.kStar / n + n / ranks.RK) : null;

  // espectro escalonado para el dibujo: (índice, autovalor)
  const sig: [number, number][] = [
    [1, 1],
    [Math.max(k, 1.0001), 1],
  ];
  const tail: [number, number][] = [];
  let idx = k;
  for (let j = 0; j < S.m.length; j++) {
    tail.push([idx + 1, S.lev[j]]);
    tail.push([idx + S.m[j], S.lev[j]]);
    idx += S.m[j];
  }
  const yMin = Math.min(...S.lev, 1) / 3;
  const apply = (p: Preset) => {
    const q = PRESETS[p];
    setPreset(p);
    setK(q.k);
    setLogPt(q.logPt);
    setLogMass(q.logMass);
    setAlpha(q.alpha);
  };
  const custom = <T,>(f: (v: T) => void) => (v: T) => {
    setPreset('propio');
    f(v);
  };
  const verdict =
    sim.bias + variance < 0.25 * s2 + 0.02
      ? (en ? "The interpolator fits the noise and keeps excess risk small relative to $\\sigma^2$. This is benign at the selected $n$." : 'El interpolador ajusta el ruido y aun así su riesgo en exceso es pequeño frente a $\\sigma^2$: interpolación benigna para este $n$.')
      : variance > s2
        ? (en ? "Variance exceeds $\\sigma^2$. The tail is too short or too steep to absorb noise effectively." : 'La varianza supera a $\\sigma^2$: la cola no tiene dimensiones suficientes (o es demasiado empinada) para absorber el ruido.')
        : sim.bias > variance
          ? (en ? "Bias dominates. The large tail mass regularizes so strongly that it suppresses signal." : 'Domina el sesgo: la cola pesa tanto que actúa como una regularización enorme y aplasta también la señal.')
          : (en ? "The tail still contributes appreciable variance at this $n$." : 'Ni benigno ni catastrófico para este $n$: la varianza absorbida por la cola es apreciable.');

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        apply('benigno');
        setN(50);
        setSigma(0.5);
      }}
      hint={en ? "Compare the four spectra and adjust the tail. Check where $k^*$ falls and which risk terms change." : "Empieza por los cuatro espectros de muestra y después ajusta la cola a mano. Mira dónde cae $k^*$ y qué término del riesgo cambia."}
      controls={
        <>
          <Segmented
            value={preset === 'propio' ? ('benigno' as Preset) : preset}
            options={[
              { value: 'benigno', label: (en ? "Benign" : 'Benigno') },
              { value: 'corta', label: (en ? "Short tail" : 'Cola corta') },
              { value: 'pesada', label: (en ? "Heavy tail" : 'Cola pesada') },
              { value: 'empinada', label: (en ? "Steep tail" : 'Cola empinada') },
            ]}
            onChange={(v) => apply(v as Preset)}
          />
          <Slider label={en ? "Signal directions $k$ (eigenvalue 1)" : "Direcciones de señal $k$ (autovalor 1)"} value={k} min={1} max={10} step={1} onChange={custom((v: number) => setK(Math.round(v)))} />
          <Slider label={en ? "Tail length $p_t$" : "Longitud de la cola $p_t$"} value={logPt} min={Math.log10(50)} max={5} step={0.05} onChange={custom(setLogPt)} format={(v) => Math.round(10 ** v).toLocaleString(en ? 'en-US' : 'es-ES')} />
          <Slider label={en ? "Tail mass $\\sum_{i>k}\\lambda_i$" : "Masa de la cola $\\sum_{i>k}\\lambda_i$"} value={logMass} min={-1} max={3} step={0.05} onChange={custom(setLogMass)} format={(v) => num(10 ** v, 2)} />
          <Slider label={en ? "Tail decay $\\alpha$" : "Caída $\\alpha$ de la cola"} value={alpha} min={0} max={2} step={0.05} onChange={custom(setAlpha)} format={(v) => num(v, 2)} />
          <Slider label={en ? "Sample count $n$" : "Muestras $n$"} value={n} min={25} max={150} step={25} onChange={(v) => setN(Math.round(v))} />
          <Slider label={en ? "Noise $\\sigma$" : "Ruido $\\sigma$"} value={sigma} min={0.1} max={1} step={0.05} onChange={setSigma} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label="$r_0(\Sigma)/n$" value={num(ranks.r0 / n, 3)} />
          <Readout label={en ? "$k^*$ (with $b = 1$)" : "$k^*$ (con $b = 1$)"} value={ranks.kStar === null ? (en ? "none" : 'no existe') : String(ranks.kStar)} />
          <Readout label={en ? "$r_{k^*}/n$ and $R_{k^*}/n$" : "$r_{k^*}/n$ y $R_{k^*}/n$"} value={ranks.rK === null || ranks.RK === null ? (en ? "undefined" : 'no definidos') : `${num(ranks.rK / n, 2)} ${en ? 'and' : 'y'} ${num(ranks.RK / n, 2)}`} />
          <Readout label="$\sigma^2(k^*/n + n/R_{k^*})$" value={theory === null ? (en ? "undefined" : 'no definido') : num(theory, 4)} />
          <Readout label={en ? "Simulated excess risk / $\\sigma^2$" : "Riesgo en exceso simulado / $\\sigma^2$"} value={num((sim.bias + variance) / s2, 3)} color={C_TOT} emphasis />
          <Callout tone={sim.bias + variance < 0.25 * s2 + 0.02 ? 'good' : 'warn'}>
            <RichText text={verdict} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 240 : 280}
            hover={false}
            endDots={false}
            marker={ranks.kStar !== null ? ranks.kStar + 1 : undefined}
            series={[
              { name: (en ? "signal" : 'señal'), points: sig, color: C_SIG },
              { name: (en ? "tail" : 'cola'), points: tail, color: C_TAIL },
            ]}
            x={{ label: (en ? "index i (log), with k* + 1 marked" : 'índice i (log); la línea vertical es k* + 1'), log: true, domain: [1, k + pT] }}
            y={{ label: (en ? "eigenvalue λᵢ (log)" : 'autovalor λᵢ (log)'), log: true, domain: [yMin, 2] }}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <RiskBars bias={sim.bias} variance={variance} theory={theory} sigma2={s2} locale={locale} />
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginTop: 6 }}>
            <RichText text={(en ? `Mean over six exact samples with $n = ${n}$. The theory marker is the theorem’s variance term up to constants.` : `Media de 6 muestras exactas con $n = ${n}$; la marca «teoría» es el término de varianza del teorema sin sus constantes.`)} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
