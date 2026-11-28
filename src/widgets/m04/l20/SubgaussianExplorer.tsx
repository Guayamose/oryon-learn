import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Select, Slider, Segmented, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  panelTitle,
  scaleOf,
  linePath,
  linearTicks,
  makeLaw,
  sigmaOpt,
  orliczNorm,
  type LawKey,
  type Tick,
} from './lib';

/*
  Interactivo 2 de m04-l20: ¿es subgaussiana?
  Pregunta: ¿las tres caracterizaciones (MGF, colas, momentos) dicen lo mismo?
  Seis leyes centradas y de varianza 1. Panel 1: log E e^{λX} frente a la parábola λ²/2 (la de la varianza) y la del
  proxy óptimo σ²_opt λ²/2. Panel 2: log₁₀ P(|X| > t) con la cota de Chernoff 2 e^{−t²/(2σ²_opt)}. Panel 3: ‖X‖_p / √p
  (o / p) frente a p. La exponencial se escapa de toda parábola (MGF finita solo para λ < 1), sus colas son rectas y
  ‖X‖_p crece como p; la t de Student falla en las tres. La Bernoulli asimétrica muestra que σ²_opt puede ser mucho
  mayor que la varianza.
*/

const OPTIONS: { value: LawKey; label: string }[] = [
  { value: 'rad', label: 'Rademacher (±1)' },
  { value: 'unif', label: 'Uniforme en [−√3, √3]' },
  { value: 'normal', label: 'Gaussiana N(0, 1)' },
  { value: 'bern', label: 'Bernoulli(q) tipificada' },
  { value: 'exp', label: 'Exponencial(1) − 1' },
  { value: 't5', label: 't de Student (5) tipificada' },
];

// rejilla uniforme más puntos junto a la asíntota de la exponencial en λ = 1
const LAM = [...Array.from({ length: 241 }, (_, i) => -3 + (6 * i) / 240), 0.99, 0.995, 0.998, 0.999, 0.9995, 0.9999].sort((a, b) => a - b);
const TT = Array.from({ length: 241 }, (_, i) => (7 * i) / 240);
const PP = Array.from({ length: 77 }, (_, i) => 1 + (19 * i) / 76);
const C = { law: 'var(--viz-1)', var: 'var(--ink-2)', opt: 'var(--viz-2)', ref: 'var(--ink-3)' };
const Y_TAIL_LO = -9;

export default function SubgaussianExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Uniforme en [−√3, √3]":"Uniform on [−√3, √3]","Gaussiana N(0, 1)":"Gaussian N(0, 1)","Bernoulli(q) tipificada":"Standardized Bernoulli(q)","Exponencial(1) − 1":"Exponential(1) − 1","t de Student (5) tipificada":"Standardized Student's t (5)"};
  const narrow = useNarrow();
  const [key, setKey] = useState<LawKey>('exp');
  const [q, setQ] = useState(0.1);
  const [norm, setNorm] = useState<'sqrt' | 'lin'>('sqrt');
  const [ref1, w1] = useWidth<HTMLDivElement>(300, 220);
  const [ref2, w2] = useWidth<HTMLDivElement>(300, 220);
  const [ref3, w3] = useWidth<HTMLDivElement>(300, 220);

  const law = useMemo(() => makeLaw(key, q), [key, q]);
  const gauss = useMemo(() => makeLaw('normal'), []);
  const s2 = useMemo(() => sigmaOpt(law), [law]);
  const psi2 = useMemo(() => orliczNorm(law, 2), [law]);
  const psi1 = useMemo(() => orliczNorm(law, 1), [law]);

  const verdict: { tone: 'good' | 'info' | 'warn'; text: string } = Number.isFinite(psi2)
    ? { tone: 'good', text: (locale === 'en' ? `Sub-Gaussian: the MGF lies below the parabola $\\sigma^2_{\\text{opt}}\\lambda^2/2$ with $\\sigma^2_{\\text{opt}} = ${num(s2, 3)}$, tails decay like $e^{-ct^2}$ and $\\|X\\|_p/\\sqrt{p}$ is bounded.` : `Subgaussiana: la MGF queda bajo la parábola $\\sigma^2_{\\text{opt}}\\lambda^2/2$ con $\\sigma^2_{\\text{opt}} = ${num(s2, 3)}$, las colas caen como $e^{-ct^2}$ y $\\|X\\|_p/\\sqrt{p}$ está acotado.`) }
    : Number.isFinite(psi1)
      ? { tone: 'info', text: tr("Subexponencial pero no subgaussiana: la MGF solo existe para $\\lambda < 1$, la cola es una recta en escala logarítmica y $\\|X\\|_p$ crece como $p$, no como $\\sqrt{p}$.", "Sub-exponential but not sub-Gaussian: the MGF exists only for $\\lambda < 1$, the tail is linear on a logarithmic scale, and $\\|X\\|_p$ grows like $p$, not $\\sqrt{p}$.") }
      : { tone: 'warn', text: tr("Ni subgaussiana ni subexponencial: $\\E e^{\\lambda X} = \\infty$ para todo $\\lambda \\neq 0$, la cola es polinómica ($\\sim t^{-5}$) y los momentos de orden $p \\ge 5$ son infinitos.", "Neither sub-Gaussian nor sub-exponential: $\\E e^{\\lambda X} = \\infty$ for all $\\lambda \\neq 0$, the tail is polynomial ($\\sim t^{-5}$), and moments of order $p \\ge 5$ are infinite.") };

  /* ---------- panel 1: log-MGF ---------- */
  const H = narrow ? 210 : 240;
  const m = { l: 38, r: 10, t: 22, b: 34 };
  const yMgfHi = 4.5;
  const sx1 = scaleOf(-3, 3, m.l, w1 - m.r);
  const sy1 = scaleOf(0, yMgfHi, H - m.b, m.t);
  const mgf = LAM.map((l) => law.logMgf(l));
  const parVar = LAM.map((l) => (l * l) / 2);
  const parOpt = Number.isFinite(s2) && Math.abs(s2 - 1) > 0.01 ? LAM.map((l) => (s2 * l * l) / 2) : null;
  // asíntota de la exponencial y del caso sin MGF
  const blow = key === 'exp' ? 1 : key === 't5' ? 0 : null;

  /* ---------- panel 2: colas ---------- */
  const sx2 = scaleOf(0, 7, m.l, w2 - m.r);
  const sy2 = scaleOf(Y_TAIL_LO, 0, H - m.b, m.t);
  const lg = (v: number) => (v > 0 ? Math.max(Y_TAIL_LO - 1, Math.log10(v)) : Y_TAIL_LO - 1);
  const tail = TT.map((t) => lg(law.tail(t)));
  const tailG = TT.map((t) => lg(gauss.tail(t)));
  const tailB = Number.isFinite(s2) ? TT.map((t) => lg(Math.min(1, 2 * Math.exp((-t * t) / (2 * s2))))) : null;
  const yTicks2: Tick[] = [0, -2, -4, -6, -8].map((v) => ({ v, label: v === 0 ? '1' : `10${v === -2 ? '⁻²' : v === -4 ? '⁻⁴' : v === -6 ? '⁻⁶' : '⁻⁸'}` }));

  /* ---------- panel 3: momentos ---------- */
  const f3 = (p: number, v: number) => (norm === 'sqrt' ? v / Math.sqrt(p) : v / p);
  const mom = PP.map((p) => f3(p, law.lp(p)));
  const momG = PP.map((p) => f3(p, gauss.lp(p)));
  const finite = mom.filter(Number.isFinite);
  const y3hi = Math.min(6, Math.max(1.2, ...finite, ...momG) * 1.12);
  const sx3 = scaleOf(1, 20, m.l, w3 - m.r);
  const sy3 = scaleOf(0, y3hi, H - m.b, m.t);
  const momClip = mom.map((v) => (Number.isFinite(v) ? Math.min(v, y3hi * 1.5) : NaN));

  const reset = () => {
    setKey('exp');
    setQ(0.1);
    setNorm('sqrt');
  };

  const grid3: CSSProperties = {
    display: 'grid',
    gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))',
    gap: '0.6rem 0.9rem',
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Cambia de ley y compara los tres paneles. Con la Bernoulli, baja $q$: la varianza sigue siendo 1, pero el proxy óptimo $\\sigma^2_{\\text{opt}}$ se dispara.", "Change the law and compare the three panels. For Bernoulli, lower $q$: variance remains 1, but the optimal proxy $\\sigma^2_{\\text{opt}}$ shoots up.")}
      controls={
        <>
          <Select label={tr("Ley de $X$ (centrada, varianza 1)", "Law of $X$ (centered, variance 1)")} value={key} options={OPTIONS.map((option) => ({ ...option, label: tr(option.label, globalsEn[option.label] ?? option.label) }))} onChange={setKey} />
          {key === 'bern' && <Slider label="$q = \Pr(B = 1)$" value={q} min={0.01} max={0.5} step={0.01} onChange={setQ} format={(v) => num(v, 2)} />}
          <Segmented
            label={tr("Momentos divididos por", "Moments divided by")}
            value={norm}
            options={[
              { value: 'sqrt', label: tr("$\\sqrt{p}$ (escala ψ₂)", "$\\sqrt{p}$ (ψ₂ scale)") },
              { value: 'lin', label: tr("$p$ (escala ψ₁)", "$p$ (ψ₁ scale)") },
            ]}
            onChange={setNorm}
          />
        </>
      }
      readouts={
        <>
          <Readout label="$\Var(X)$" value="1" />
          <Readout label={tr("Proxy óptimo $\\sigma^2_{\\text{opt}} = \\sup_\\lambda 2\\log\\E e^{\\lambda X}/\\lambda^2$", "Optimal proxy $\\sigma^2_{\\text{opt}} = \\sup_\\lambda 2\\log\\E e^{\\lambda X}/\\lambda^2$")} value={Number.isFinite(s2) ? num(s2, 3) : '∞'} emphasis />
          <Readout label="$\|X\|_{\psi_2}$" value={Number.isFinite(psi2) ? num(psi2, 3) : '∞'} />
          <Readout label="$\|X\|_{\psi_1}$" value={Number.isFinite(psi1) ? num(psi1, 3) : '∞'} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={grid3}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("MGF: $\\log \\E e^{\\lambda X}$ frente a parábolas", "MGF: $\\log \\E e^{\\lambda X}$ versus parabolas")} />
          </div>
          <div ref={ref1} style={{ minWidth: 0 }}>
            <Frame width={w1} height={H} m={m} sx={sx1} sy={sy1} xTicks={linearTicks(-3, 3, 6)} yTicks={linearTicks(0, yMgfHi, 4)} xLabel="λ" ariaLabel={tr("Logaritmo de la función generadora de momentos frente a la parábola de la varianza", "Log moment generating function versus variance parabola")}>
              {blow !== null && <rect x={sx1(blow) + (blow === 0 ? 1 : 0)} y={m.t} width={Math.max(0, w1 - m.r - sx1(blow))} height={H - m.t - m.b} fill="var(--viz-8)" opacity={0.08} />}
              {key === 't5' && <rect x={m.l} y={m.t} width={Math.max(0, sx1(0) - m.l - 1)} height={H - m.t - m.b} fill="var(--viz-8)" opacity={0.08} />}
              <path d={linePath(LAM, parVar, sx1, sy1)} fill="none" stroke={C.var} strokeWidth={1.5} strokeDasharray="5 4" />
              {parOpt && <path d={linePath(LAM, parOpt, sx1, sy1)} fill="none" stroke={C.opt} strokeWidth={1.6} strokeDasharray="2 3" />}
              <path d={linePath(LAM, mgf, sx1, sy1)} fill="none" stroke={C.law} strokeWidth={2.6} />
              {key === 't5' && <circle cx={sx1(0)} cy={sy1(0)} r={4} fill={C.law} />}
              {blow !== null && (
                <SvgText x={sx1(blow === 0 ? 0 : blow) + (blow === 0 ? 0 : 4)} y={m.t + 14} anchor={blow === 0 ? 'middle' : 'start'} color="var(--viz-8)">
                  {blow === 0 ? tr("∞ para todo λ ≠ 0", "∞ for every λ ≠ 0") : tr("∞ para λ ≥ 1", "∞ for λ ≥ 1")}
                </SvgText>
              )}
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("Colas: $\\Pr(|X| > t)$ en escala logarítmica", "Tails: $\\Pr(|X| > t)$ on a logarithmic scale")} />
          </div>
          <div ref={ref2} style={{ minWidth: 0 }}>
            <Frame width={w2} height={H} m={m} sx={sx2} sy={sy2} xTicks={linearTicks(0, 7, 7)} yTicks={yTicks2} xLabel="t" ariaLabel={tr("Probabilidad de cola en escala logarítmica", "Tail probability on a logarithmic scale")}>
              <path d={linePath(TT, tailG, sx2, sy2)} fill="none" stroke={C.ref} strokeWidth={1.3} />
              {tailB && <path d={linePath(TT, tailB, sx2, sy2)} fill="none" stroke={C.opt} strokeWidth={1.6} strokeDasharray="2 3" />}
              <path d={linePath(TT, tail, sx2, sy2)} fill="none" stroke={C.law} strokeWidth={2.6} strokeLinejoin="round" />
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={norm === 'sqrt' ? tr("Momentos: $\\|X\\|_p / \\sqrt{p}$", "Moments: $\\|X\\|_p / \\sqrt{p}$") : tr("Momentos: $\\|X\\|_p / p$", "Moments: $\\|X\\|_p / p$")} />
          </div>
          <div ref={ref3} style={{ minWidth: 0 }}>
            <Frame width={w3} height={H} m={m} sx={sx3} sy={sy3} xTicks={linearTicks(1, 20, 5)} yTicks={linearTicks(0, y3hi, 4)} xLabel="p" ariaLabel={tr("Normas Lp divididas por raíz de p o por p", "Lp norms divided by square root of p or by p")}>
              <path d={linePath(PP, momG, sx3, sy3)} fill="none" stroke={C.ref} strokeWidth={1.3} />
              <path d={linePath(PP, momClip, sx3, sy3)} fill="none" stroke={C.law} strokeWidth={2.6} />
              {key === 't5' && (
                <>
                  <line x1={sx3(5)} x2={sx3(5)} y1={m.t} y2={H - m.b} stroke="var(--viz-8)" strokeWidth={1.2} strokeDasharray="3 3" />
                  <SvgText x={sx3(5) + 4} y={m.t + 14} color="var(--viz-8)">
                    {tr(" ∞ para p ≥ 5 ", " ∞ for p ≥ 5 ")}</SvgText>
                </>
              )}
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: locale === 'en' ? law.label.replace('Uniforme', 'Uniform').replace('Gaussiana', 'Gaussian').replace(' tipificada', ' standardized').replace('Exponencial', 'Exponential').replace('t de Student', "Student's t") : law.label, color: C.law, kind: 'line' },
            { label: tr("parábola de la varianza $\\lambda^2/2$", "variance parabola $\\lambda^2/2$"), color: C.var, kind: 'dash' },
            ...(Number.isFinite(s2) ? [{ label: tr("proxy óptimo: $\\sigma^2_{\\text{opt}}\\lambda^2/2$ y su cota $2e^{-t^2/(2\\sigma^2_{\\text{opt}})}$", "optimal proxy: $\\sigma^2_{\\text{opt}}\\lambda^2/2$ and its bound $2e^{-t^2/(2\\sigma^2_{\\text{opt}})}$"), color: C.opt, kind: 'dash' as const }] : []),
            { label: tr("gaussiana de referencia", "reference Gaussian"), color: C.ref, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
