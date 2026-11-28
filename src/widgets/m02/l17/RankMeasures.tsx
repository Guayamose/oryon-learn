import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { numericalRank, stableRank, effectiveRank, energyRank, nf, pow10Label, r2, useElementWidth } from './lib';

/*
  Cinco maneras de contar el rango.
  Pregunta: si casi ninguna matriz real tiene valores singulares exactamente nulos, ¿qué número describe su "dimensión"?
  El lector elige la forma del espectro (ley de potencias, exponencial, rango bajo más ruido), le añade un suelo de ruido
  y fija la tolerancia del rango numérico. Ve los 40 valores singulares en escala logarítmica con la línea de tolerancia
  y, debajo, las cinco medidas sobre un mismo eje de 0 a 40: rango algebraico (salta a 40 con el mínimo ruido),
  rango numérico (depende de la tolerancia), k para el 90 % de energía, rango estable ‖A‖_F²/‖A‖₂² y rango efectivo
  exp(H(p)). Las dos últimas son continuas y no necesitan umbral.
*/

const P = 40;

/** 10^v legible para exponentes no enteros: 10⁻³, 1.8·10⁻³... */
function powLabel(v: number) {
  const e = Math.floor(v + 1e-9);
  const m = 10 ** (v - e);
  return Math.abs(m - 1) < 1e-6 ? pow10Label(e) : `${m.toFixed(1)}·${pow10Label(e)}`;
}
type Family = 'power' | 'exp' | 'lowrank';
const ENGLISH_FAMILIES: { value: Family; label: string }[] = [
  { value: 'power', label: 'Power law' },
  { value: 'exp', label: 'Exponential' },
  { value: 'lowrank', label: 'Rank 5 + noise' },
];

const FAMILIES: { value: Family; label: string }[] = [
  { value: 'power', label: 'Potencia' },
  { value: 'exp', label: 'Exponencial' },
  { value: 'lowrank', label: 'Rango 5 + ruido' },
];

function spectrum(f: Family, a: number, floorLog: number) {
  const eta = floorLog <= -12 ? 0 : 10 ** floorLog;
  return Array.from({ length: P }, (_, j) => {
    const i = j + 1;
    let s: number;
    if (f === 'power') s = i ** -a;
    else if (f === 'exp') s = Math.exp(-a * (i - 1));
    else s = i <= 5 ? 1 - 0.12 * (i - 1) : 0;
    return Math.sqrt(s * s + eta * eta);
  });
}

/** Interactivo de m02-l17: rango algebraico, numérico, estable y efectivo de un mismo espectro. */
export default function RankMeasures({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [fam, setFam] = useState<Family>('exp');
  const [a, setA] = useState(0.25);
  const [floorLog, setFloorLog] = useState(-12);
  const [tolLog, setTolLog] = useState(-3);

  const s = useMemo(() => spectrum(fam, a, floorLog), [fam, a, floorLog]);
  const tol = 10 ** tolLog * s[0];
  const measures = [
    { label: (en ? "algebraic rank" : 'rango algebraico'), value: s.filter((x) => x > 0).length, color: 'var(--ink-2)', int: true },
    { label: (en ? `numerical rank (ε = ${powLabel(tolLog)}·σ₁)` : `rango numérico (ε = ${powLabel(tolLog)}·σ₁)`), value: numericalRank(s, tol), color: 'var(--viz-8)', int: true },
    { label: (en ? "k for 90% of energy" : 'k para el 90 % de energía'), value: energyRank(s, 0.9), color: 'var(--viz-2)', int: true },
    { label: (en ? "stable rank" : 'rango estable'), value: stableRank(s), color: 'var(--viz-1)', int: false },
    { label: (en ? "effective rank" : 'rango efectivo'), value: effectiveRank(s), color: 'var(--viz-3)', int: false },
  ];

  const paramLabel = fam === 'power' ? (en ? "Exponent $p$ in $\\sigma_i = i^{-p}$" : 'Exponente $p$ en $\\sigma_i = i^{-p}$') : fam === 'exp' ? (en ? "Rate $\\alpha$ in $\\sigma_i = e^{-\\alpha(i-1)}$" : 'Tasa $\\alpha$ en $\\sigma_i = e^{-\\alpha(i-1)}$') : (en ? "No parameter (5 values from 1 to 0.52)" : 'Sin parámetro (5 valores de 1 a 0.52)');

  const reset = () => {
    setFam('exp');
    setA(0.25);
    setFloorLog(-12);
    setTolLog(-3);
  };

  const sr = measures[3].value;
  const er = measures[4].value;
  let note: { tone: 'info' | 'good' | 'warn'; text: string };
  if (floorLog > -12 && fam === 'lowrank')
    note =
      10 ** floorLog < tol
        ? { tone: 'info', text: (en ? "With noise, algebraic rank jumps to 40, but the floor $\\eta$ is below tolerance and numerical rank stays at 5. The continuous measures change appreciably only when $\\eta$ approaches the signal's $\\sigma_i$." : 'Con ruido, el rango algebraico salta a 40, pero el suelo $\\eta$ queda bajo la tolerancia y el rango numérico sigue en 5. Las medidas continuas solo cambian de verdad cuando $\\eta$ se acerca a los $\\sigma_i$ de la señal.') }
        : { tone: 'warn', text: (en ? "The noise floor $\\eta$ exceeds the tolerance, so numerical rank counts noise directions as well. Raise the tolerance above $\\eta$ to see rank 5 again." : 'El suelo de ruido $\\eta$ supera la tolerancia: el rango numérico cuenta también las direcciones de ruido. Sube la tolerancia por encima de $\\eta$ para volver a ver 5.') };
  else if (fam === 'power' && a < 0.6) note = { tone: 'warn', text: (en ? "With slow decay, there is no natural rank. Any threshold is arbitrary, and capturing the energy takes many directions." : 'Con un decaimiento lento no hay un rango natural: cualquier umbral es arbitrario y la energía necesita muchas direcciones.') };
  else note = { tone: 'info', text: (en ? `The stable rank (${nf(sr, 1)}) is dominated by $\\sigma_1$. The effective rank (${nf(er, 1)}) measures how many directions share the mass $\\sum_i \\sigma_i$.` : `El rango estable (${nf(sr, 1)}) está dominado por $\\sigma_1$; el efectivo (${nf(er, 1)}) cuenta cuántas direcciones comparten la masa $\\sum_i \\sigma_i$.`) };

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={en ? "Change the shape of the spectrum, add a noise floor, and adjust the tolerance." : "Cambia la forma del espectro, añade un suelo de ruido y mueve la tolerancia."}
      onReset={reset}
      controls={
        <>
          <Segmented label={en ? "Spectrum" : "Espectro"} value={fam} options={en ? ENGLISH_FAMILIES : FAMILIES} onChange={(v) => { setFam(v); setA(v === 'power' ? 1.5 : 0.25); }} />
          <Slider label={paramLabel} value={a} min={fam === 'power' ? 0 : 0.02} max={fam === 'power' ? 3 : 0.8} step={0.01} onChange={setA} format={(v) => v.toFixed(2)} disabled={fam === 'lowrank'} />
          <Slider label={en ? "Noise floor $\\eta$" : "Suelo de ruido $\\eta$"} value={floorLog} min={-12} max={-0.5} step={0.25} onChange={setFloorLog} format={(v) => (v <= -12 ? '0' : powLabel(v))} />
          <Slider label={en ? "Numerical rank tolerance $\\varepsilon / \\sigma_1$" : "Tolerancia del rango numérico $\\varepsilon / \\sigma_1$"} value={tolLog} min={-12} max={-0.5} step={0.25} onChange={setTolLog} format={(v) => powLabel(v)} color="var(--viz-8)" />
        </>
      }
      readouts={
        <>
          {measures.map((m) => (
            <Readout key={m.label} label={m.label} value={m.int ? String(m.value) : nf(m.value, 2)} color={m.color} emphasis={!m.int} />
          ))}
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <Bars s={s} tol={tol} locale={locale} />
      <Scale measures={measures} locale={locale} />
    </Widget>
  );
}

function Bars({ s, tol, locale }: { s: number[]; tol: number; locale: Locale }) {
  const en = locale === 'en';
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const W = Math.max(280, width);
  const H = 190;
  const ml = 46;
  const mr = 10;
  const mt = 10;
  const mb = 30;
  const top = 0.15;
  const bottom = -12.5;
  const ys = (v: number) => mt + ((top - Math.max(bottom, Math.log10(Math.max(v, 1e-300)))) / (top - bottom)) * (H - mt - mb);
  const bw = (W - ml - mr) / P;
  const base = H - mb;
  const ty = r2(ys(tol));
  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, alignItems: 'baseline', marginBottom: 4 }}>
        <span style={{ fontSize: '0.8rem', color: 'var(--ink-2)', fontFamily: 'var(--font-sans)' }}>
          <RichText text={en ? "Singular values $\\sigma_1 \\ge \\dots \\ge \\sigma_{40}$ (log scale)" : "Valores singulares $\\sigma_1 \\ge \\dots \\ge \\sigma_{40}$ (escala logarítmica)"} />
        </span>
        <Legend
          items={[
            { label: (en ? "above tolerance" : 'sobre la tolerancia'), color: 'var(--viz-1)', kind: 'area' },
            { label: (en ? "below tolerance" : 'bajo la tolerancia'), color: 'var(--ink-3)', kind: 'area' },
            { label: (en ? "tolerance ε" : 'tolerancia ε'), color: 'var(--viz-8)', kind: 'line' },
          ]}
        />
      </div>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Spectrum with the numerical rank tolerance" : "Espectro con la tolerancia del rango numérico"}>
        {[0, -3, -6, -9, -12].map((e) => (
          <g key={e}>
            <line x1={ml} x2={W - mr} y1={r2(ys(10 ** e))} y2={r2(ys(10 ** e))} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={ml - 6} y={r2(ys(10 ** e)) + 4} textAnchor="end" fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-sans)">
              {pow10Label(e)}
            </text>
          </g>
        ))}
        {s.map((v, i) => {
          const x0 = r2(ml + i * bw + bw * 0.15);
          const w = r2(Math.min(14, bw * 0.7));
          const y = v > 0 ? r2(ys(v)) : base;
          return <rect key={i} x={x0} y={y} width={w} height={r2(Math.max(0, base - y))} rx={Math.min(3, w / 2)} fill={v > tol ? 'var(--viz-1)' : 'var(--ink-3)'} opacity={v > tol ? 0.9 : 0.35} />;
        })}
        {[1, 10, 20, 30, 40].map((t) => (
          <text key={t} x={r2(ml + (t - 0.5) * bw)} y={base + 16} textAnchor="middle" fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-sans)">
            {t}
          </text>
        ))}
        <line x1={ml} x2={W - mr} y1={base} y2={base} stroke="var(--viz-axis)" strokeWidth={1} />
        <line x1={ml} x2={W - mr} y1={ty} y2={ty} stroke="var(--viz-8)" strokeWidth={2} />
      </svg>
    </div>
  );
}

function Scale({ measures, locale }: { measures: { label: string; value: number; color: string }[]; locale: Locale }) {
  const en = locale === 'en';
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const W = Math.max(280, width);
  const narrow = W < 520;
  const labelW = narrow ? 0 : 210;
  const rowH = narrow ? 34 : 24;
  const ml = labelW + 10;
  const mr = 16;
  const H = measures.length * rowH + 30;
  const xs = (v: number) => ml + (v / P) * (W - ml - mr);
  const ticks = [0, 5, 10, 20, 30, 40];
  return (
    <div ref={ref} style={{ minWidth: 0, marginTop: 12 }}>
      <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', marginBottom: 4 }}>{en ? 'Five measures on the same axis (0 to 40)' : 'Las cinco medidas sobre el mismo eje (0 a 40)'}</div>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Comparison of rank measures" : "Comparación de las medidas de rango"}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={r2(xs(t))} x2={r2(xs(t))} y1={4} y2={H - 24} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={r2(xs(t))} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-sans)">
              {t}
            </text>
          </g>
        ))}
        {measures.map((m, i) => {
          const y = narrow ? 8 + i * rowH + 20 : 8 + i * rowH + 8;
          const x = r2(xs(m.value));
          return (
            <g key={m.label}>
              {narrow ? (
                <text x={ml} y={y - 10} fontSize={11} fill="var(--ink-2)" fontFamily="var(--font-sans)">
                  {m.label}
                </text>
              ) : (
                <text x={labelW} y={y + 4} textAnchor="end" fontSize={11.5} fill="var(--ink-2)" fontFamily="var(--font-sans)">
                  {m.label}
                </text>
              )}
              <line x1={r2(xs(0))} x2={x} y1={y} y2={y} stroke={m.color} strokeWidth={2} opacity={0.35} />
              <circle cx={x} cy={y} r={5} fill={m.color} stroke="var(--viz-surface)" strokeWidth={2} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
