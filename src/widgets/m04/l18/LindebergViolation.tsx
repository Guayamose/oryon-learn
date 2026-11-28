import { useMemo, useState } from 'react';
import { Widget, Select, Slider, Toggle, Readout, Legend, RichText } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  areaPath,
  linearTicks,
  phi,
  Phi,
  invertCf,
  cmul,
  type Cx,
  type Tick,
} from './lib';

/*
  Interactivo 3 de m04-l18: un sumando que domina.
  Pregunta: ¿qué pasa con la normalidad si un sumando concentra una fracción fija q de la varianza total?
  S = √q·Z_D + √((1−q)/m)·(U₁ + … + U_m), con Z_D estandarizada (forma elegida) y U_i uniformes estandarizadas.
  Se calcula la ley exacta por inversión de la función característica. Izquierda: densidad de S frente a N(0, 1) y frente
  a la ley límite m → ∞, que es √q·Z_D + √(1−q)·N(0, 1) (no la normal). Derecha: la condición de Lindeberg L_n(ε) y la
  razón de Feller (mayor varianza individual / varianza total) frente al número de sumandos.
*/

type Shape = 'rad' | 'unif' | 'exp' | 'bern';
const SHAPES: { value: Shape; label: string }[] = [
  { value: 'rad', label: 'Rademacher (±1)' },
  { value: 'unif', label: 'Uniforme' },
  { value: 'exp', label: 'Exponencial centrada' },
  { value: 'bern', label: 'Bernoulli(0.05)' },
];

const P_B = 0.05;
const S_B = Math.sqrt(P_B * (1 - P_B));
const SQ3 = Math.sqrt(3);
const sinc = (x: number) => (Math.abs(x) < 1e-8 ? 1 : Math.sin(x) / x);

/** función característica de la forma dominante, estandarizada */
function cfShape(shape: Shape, s: number): Cx {
  switch (shape) {
    case 'rad':
      return [Math.cos(s), 0];
    case 'unif':
      return [sinc(SQ3 * s), 0];
    case 'exp': {
      const a = 1 / (1 + s * s);
      return cmul([Math.cos(s), -Math.sin(s)], [a, s * a]);
    }
    default: {
      const u = s / S_B;
      return cmul([Math.cos(-P_B * u), Math.sin(-P_B * u)], [1 - P_B + P_B * Math.cos(u), P_B * Math.sin(u)]);
    }
  }
}

/** E[Z²; |Z| > a] de la forma dominante estandarizada */
function tailSecond(shape: Shape, a: number): number {
  switch (shape) {
    case 'rad':
      return a < 1 ? 1 : 0;
    case 'unif':
      return a >= SQ3 ? 0 : 1 - a ** 3 / (3 * SQ3);
    case 'exp': {
      const up = Math.exp(-1 - a) * (a * a + 2 * a + 2);
      const lo = a < 1 ? Math.exp(-1) * (Math.E - Math.exp(a) * (a * a - 2 * a + 2)) : 0;
      return up + lo;
    }
    default: {
      const big = (1 - P_B) / S_B;
      const small = P_B / S_B;
      return (big > a ? P_B * big * big : 0) + (small > a ? (1 - P_B) * small * small : 0);
    }
  }
}

const W = 0.06; // suavizado gaussiano de la inversión (quita el fenómeno de Gibbs; menor que cualquier detalle visible)
const T_MAX = 80;
const STEPS = 2000;
const XS = Array.from({ length: 241 }, (_, i) => -6 + (12 * i) / 240);

function realPow(v: number, m: number): number {
  const a = Math.abs(v) ** m;
  return v < 0 && m % 2 === 1 ? -a : a;
}

function lawOf(shape: Shape, q: number, m: number | null) {
  const phiFn = (t: number): Cx => {
    const d = cfShape(shape, Math.sqrt(q) * t);
    const rest = m === null ? Math.exp(-((1 - q) * t * t) / 2) : realPow(sinc(SQ3 * Math.sqrt((1 - q) / m) * t), m);
    const w = Math.exp(-(W * W * t * t) / 2);
    return [d[0] * rest * w, d[1] * rest * w];
  };
  return invertCf(phiFn, XS, T_MAX, STEPS, 0);
}

/** Función de Lindeberg L_n(ε) de la suma (con s_n = 1): el dominante más los m sumandos pequeños uniformes. */
function lindeberg(shape: Shape, q: number, m: number, eps: number): number {
  const dom = q > 0 ? q * tailSecond(shape, eps / Math.sqrt(q)) : 0;
  const a = (eps * Math.sqrt(m)) / Math.sqrt(Math.max(1 - q, 1e-12));
  const rest = (1 - q) * (a >= SQ3 ? 0 : 1 - a ** 3 / (3 * SQ3));
  return dom + rest;
}

const NORM_F = XS.map(Phi);
const NORM_D = XS.map(phi);
const ksTo = (F: Float64Array, ref: number[]) => {
  let d = 0;
  for (let i = 0; i < F.length; i++) d = Math.max(d, Math.abs(F[i] - ref[i]));
  return d;
};

const X_TICKS: Tick[] = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((v) => ({ v, label: v < 0 ? `−${-v}` : String(v) }));

export default function LindebergViolation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Uniforme":"Uniform","Exponencial centrada":"Centered exponential"};
  const narrow = useNarrow();
  const [shape, setShape] = useState<Shape>('rad');
  const [q0, setQ0] = useState(0.7);
  const [lm, setLm] = useState(1.5); // log10 m
  const [eps, setEps] = useState(0.3);
  const [equal, setEqual] = useState(false);
  const [refA, wA] = useWidth<HTMLDivElement>(430, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);

  const m = Math.max(1, Math.round(10 ** lm));
  const q = equal ? 1 / (m + 1) : q0;

  const total = useMemo(() => lawOf(shape, q, m), [shape, q, m]);
  const limit = useMemo(() => lawOf(shape, q, null), [shape, q]);
  const dNormal = ksTo(total.F, NORM_F);
  const dLimit = ksTo(total.F, Array.from(limit.F));

  const L = lindeberg(shape, q, m, eps);

  /* ---------- panel A ---------- */
  const hA = narrow ? 270 : 320;
  const mA = { l: 44, r: 10, t: 22, b: 36 };
  const sxA = scaleOf(-4.5, 4.5, mA.l, wA - mA.r);
  let yMax = 0.45;
  for (let i = 0; i < XS.length; i++) yMax = Math.max(yMax, Math.min(1.4, total.f[i] * 1.1), Math.min(1.4, limit.f[i] * 1.1));
  const syA = scaleOf(0, yMax, hA - mA.b, mA.t);

  /* ---------- panel B: Lindeberg y Feller frente a m ---------- */
  const hB = narrow ? 250 : 320;
  const mB = { l: 46, r: 10, t: 22, b: 36 };
  const sxB = scaleOf(0, 3, mB.l, wB - mB.r);
  const syB = scaleOf(-3, 0, hB - mB.b, mB.t);
  const lms = useMemo(() => Array.from({ length: 61 }, (_, i) => (3 * i) / 60), []);
  const qOf = (x: number) => (equal ? 1 / (Math.round(10 ** x) + 1) : q0);
  const lindCurve = lms.map((x) => Math.log10(Math.max(1e-3, lindeberg(shape, qOf(x), Math.max(1, Math.round(10 ** x)), eps))));
  // razón de Feller: la mayor varianza individual, la del dominante (q) o la de un sumando pequeño ((1 − q)/m)
  const fellerOf = (qq: number, mm: number) => Math.max(qq, (1 - qq) / mm);
  const feller = lms.map((x) => Math.log10(Math.max(1e-3, fellerOf(qOf(x), Math.max(1, Math.round(10 ** x))))));

  const reset = () => {
    setShape('rad');
    setQ0(0.7);
    setLm(1.5);
    setEps(0.3);
    setEqual(false);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Sube $q$ con $m$ grande: la densidad no se acerca a la normal, sino a la ley límite naranja, que conserva la forma del dominante. Activa el reparto igual y la normal vuelve.", "Increase $q$ with large $m$: the density approaches the orange limiting law, retaining the dominant term's shape, rather than a normal. Enable equal allocation and the normal returns.")}
      controls={
        <>
          <Select label={tr("Forma del término dominante", "Dominant term shape")} value={shape} options={SHAPES.map((option) => ({ ...option, label: tr(option.label, globalsEn[option.label] ?? option.label) }))} onChange={(v) => setShape(v)} />
          <Slider label={tr("$q$: fracción de varianza del dominante", "$q$: variance fraction of dominant term")} value={q0} min={0} max={0.95} step={0.01} onChange={setQ0} disabled={equal} format={() => num(q, equal ? 3 : 2)} />
          <Slider label={tr("$m$: número de sumandos pequeños", "$m$: number of small summands")} value={lm} min={0} max={3} step={0.02} onChange={setLm} format={() => String(m)} />
          <Slider label={tr("$\\varepsilon$ de Lindeberg", "Lindeberg $\\varepsilon$")} value={eps} min={0.05} max={1} step={0.01} onChange={setEps} format={(v) => num(v, 2)} />
          <Toggle label={tr("Todos con la misma varianza ($q = 1/(m+1)$)", "All with equal variance ($q = 1/(m+1)$)")} checked={equal} onChange={setEqual} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Razón de Feller $\\max_k \\sigma_k^2/s_n^2$", "Feller ratio $\\max_k \\sigma_k^2/s_n^2$")} value={num(fellerOf(q, m), equal ? 3 : 2)} />
          <Readout label="Lindeberg $L_n(\varepsilon)$" value={num(L, 3)} emphasis />
          <Readout label={tr("Distancia de Kolmogorov a $\\Normal(0, 1)$", "Kolmogorov distance to $\\Normal(0, 1)$")} value={num(dNormal, 4)} emphasis />
          <Readout label={tr("Distancia a la ley límite (naranja)", "Distance to limiting law (orange)")} value={num(dLimit, 4)} />
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(locale === 'en' ? `Density of $S = \\sqrt{q}\\,Z_D + \\sqrt{(1-q)/m}\\,(U_1 + \\dots + U_m)$ with $m = ${m}$` : `Densidad de $S = \\sqrt{q}\\,Z_D + \\sqrt{(1-q)/m}\\,(U_1 + \\dots + U_m)$ con $m = ${m}$`)} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={X_TICKS} yTicks={linearTicks(0, yMax, 4)} xLabel="s" yLabel={tr("densidad", "density")} ariaLabel={tr("Densidad de una suma con un término dominante", "Density of a sum with a dominant term")}>
              <path d={areaPath(XS, total.f, 0, sxA, syA)} fill="var(--viz-1)" fillOpacity={0.18} stroke="none" />
              <path d={linePath(XS, NORM_D, sxA, syA)} fill="none" stroke="var(--ink)" strokeWidth={2} strokeDasharray="6 4" />
              <path d={linePath(XS, limit.f, sxA, syA)} fill="none" stroke="var(--viz-2)" strokeWidth={2} />
              <path d={linePath(XS, total.f, sxA, syA)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} strokeLinejoin="round" />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("ley exacta de $S$", "exact law of $S$"), color: 'var(--viz-1)', kind: 'line' },
                { label: '$\\Normal(0, 1)$', color: 'var(--ink)', kind: 'dash' },
                { label: tr("límite $m \\to \\infty$", "limit $m \\to \\infty$"), color: 'var(--viz-2)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("Condición de Lindeberg y razón de Feller frente a $m$", "Lindeberg condition and Feller ratio versus $m$")} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={[0, 1, 2, 3].map((v) => ({ v, label: String(10 ** v) }))} yTicks={[-3, -2, -1, 0].map((v) => ({ v, label: v === 0 ? '1' : v === -1 ? '0.1' : v === -2 ? '0.01' : '0.001' }))} xLabel={tr("m (escala logarítmica)", "m (logarithmic scale)")} ariaLabel={tr("Condición de Lindeberg frente al número de sumandos", "Lindeberg condition versus number of summands")}>
              <path d={linePath(lms, feller, sxB, syB)} fill="none" stroke="var(--viz-3)" strokeWidth={1.8} strokeDasharray="5 4" />
              <path d={linePath(lms, lindCurve, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} strokeLinejoin="round" />
              <line x1={sxB(lm)} x2={sxB(lm)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.25} strokeOpacity={0.7} />
              <circle cx={sxB(lm)} cy={syB(Math.log10(Math.max(1e-3, L)))} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={mB.l + 8} y={hB - mB.b - 8} color="var(--ink-2)">
                {equal ? tr("tiende a 0: se cumple Lindeberg", "tends to 0: Lindeberg holds") : lindeberg(shape, q0, 1000, eps) < 1e-3 ? tr("llega a 0 con este ε (baja ε)", "reaches 0 for this ε (lower ε)") : tr("no tiende a 0: Lindeberg falla", "does not tend to 0: Lindeberg fails")}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: '$L_n(\\varepsilon)$', color: 'var(--viz-1)', kind: 'line' },
                { label: tr("razón de Feller", "Feller ratio"), color: 'var(--viz-3)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
