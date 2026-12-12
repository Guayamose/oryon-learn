import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, LineChart, num } from '@/widgets/kit';
import { exactRisk, ridgeRiskMP } from './lib';

/*
  Interactivo 3 de m13-l16: cuando más datos empeoran.
  Pregunta: con p fijo, ¿puede empeorar el error de test al aumentar n?
  Modelo lineal isotrópico: x ~ N(0, I_p), y = xᵀw + ε, ‖w‖² = r² = 1, ε ~ N(0, σ²). Riesgo E‖ŵ − w‖².
  - Mínima norma: fórmula exacta en n finito, σ²p/(n − p − 1) si n ≥ p + 2 y r²(1 − n/p) + σ²n/(p − n − 1) si n ≤ p − 2.
  - Ridge con λ: R(λ) = Σᵢ (λ²r²/p + σ²μᵢ)/(μᵢ + λ)² (Nakkiran et al., 2020, lema 1), con los autovalores μᵢ de XᵀX
    sustituidos por n veces la ley de Marchenko-Pastur de razón p/n (aproximación de alta dimensión).
  - λ óptimo: λ* = pσ²/r² (lema 2 del mismo trabajo), que no depende de n.
*/

const R2 = 1;
const C_MN = 'var(--viz-8)';
const C_RIDGE = 'var(--viz-1)';
const C_OPT = 'var(--viz-3)';
const NMAX = 400;
const clampR = (v: number) => Math.min(50, Math.max(0.011, v));

export default function SampleWiseNonmonotonic({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [p, setP] = useState(100);
  const [s2, setS2] = useState(0.25);
  const [logLam, setLogLam] = useState(0);
  const [nCur, setNCur] = useState(80);
  const lam = 10 ** logLam;
  const lamStar = (p * s2) / R2;

  const curves = useMemo(() => {
    const ns: number[] = [];
    for (let n = 5; n <= NMAX; n += n < 60 ? 1 : n < 160 ? 2 : 5) ns.push(n);
    const mn: [number, number][] = [];
    const rd: [number, number][] = [];
    const op: [number, number][] = [];
    for (const n of ns) {
      const e = exactRisk(n, p, R2, s2);
      mn.push([n, Number.isFinite(e) ? clampR(e) : NaN]);
      rd.push([n, clampR(ridgeRiskMP(n, p, R2, s2, lam))]);
      op.push([n, s2 > 0 ? clampR(ridgeRiskMP(n, p, R2, s2, lamStar)) : NaN]);
    }
    return { mn, rd, op };
  }, [p, s2, lam, lamStar]);

  const eCur = exactRisk(nCur, p, R2, s2);
  const rCur = ridgeRiskMP(nCur, p, R2, s2, lam);
  const oCur = s2 > 0 ? ridgeRiskMP(nCur, p, R2, s2, lamStar) : exactRisk(nCur, p, R2, 0);
  // mejor riesgo de mínima norma con menos datos que nCur
  let bestLess = Infinity;
  let bestN = 0;
  for (let n = 5; n < nCur; n++) {
    const e = exactRisk(n, p, R2, s2);
    if (e < bestLess) {
      bestLess = e;
      bestN = n;
    }
  }
  const worse = Number.isFinite(eCur) && eCur > bestLess * 1.001;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setP(100);
        setS2(0.25);
        setLogLam(0);
        setNCur(80);
      }}
      hint={tr("Recorre $n$ a través de $p$. Pon $\\sigma^2 = 0$ y la joroba desaparece; sube $\\lambda$ hasta $\\lambda^*$ y también.", "Move $n$ through $p$. Set $\\sigma^2 = 0$ and the hump disappears; increase $\\lambda$ to $\\lambda^*$ and it also disappears.")}
      controls={
        <>
          <Slider label={tr("Muestras $n$", "Samples $n$")} value={nCur} min={5} max={NMAX} step={1} onChange={setNCur} format={(v) => String(v)} />
          <Slider label={tr("Dimensión $p$", "Dimension $p$")} value={p} min={20} max={200} step={10} onChange={setP} format={(v) => String(v)} />
          <Slider label={tr("Ruido $\\sigma^2$ (con $r^2 = 1$)", "Noise $\\sigma^2$ (with $r^2 = 1$)")} value={s2} min={0} max={1} step={0.05} onChange={setS2} format={(v) => num(v, 2)} />
          <Slider label={tr("$\\log_{10}\\lambda$ de la curva ridge", "$\\log_{10}\\lambda$ of the ridge curve")} value={logLam} min={-3} max={3} step={0.05} onChange={setLogLam} format={(v) => `λ = ${num(10 ** v, 3)}`} color={C_RIDGE} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Mínima norma (exacto)", "Minimum norm (exact)")} value={Number.isFinite(eCur) ? num(eCur, 3) : '∞ (n = p ± 1, p)'} color={C_MN} emphasis />
          <Readout label={tr("Ridge con el $\\lambda$ elegido", "Ridge with chosen $\\lambda$")} value={num(rCur, 3)} color={C_RIDGE} />
          <Readout label={tr("Ridge con $\\lambda^* = p\\sigma^2/r^2$", "Ridge with $\\lambda^* = p\\sigma^2/r^2$")} value={s2 > 0 ? `${num(oCur, 3)}  (λ* = ${num(lamStar, 1)})` : `${num(oCur, 3)} ${tr("(límite de mínima norma sin ruido)", "(noiseless minimum-norm limit)")}`} color={C_OPT} />
          {worse && (
            <Callout tone="warn">
              <RichText text={`${tr("Más datos, peor modelo: con ", "More data, worse model: with ")}$n = ${bestN}$${tr(" el interpolador tenía riesgo ", " the interpolator had risk ")}${num(bestLess, 3)}${tr("; con ", "; with ")}$n = ${nCur}$, ${num(eCur, 3)}.`} />
            </Callout>
          )}
        </>
      }
    >
      <LineChart
        height={330}
        marker={nCur}
        endDots={false}
        series={[
          { name: tr("mínima norma (λ → 0), exacto", "minimum norm (λ → 0), exact"), points: curves.mn, color: C_MN },
          { name: tr("ridge, λ elegido (Marchenko-Pastur)", "ridge, chosen λ (Marchenko-Pastur)"), points: curves.rd, color: C_RIDGE },
          { name: tr("ridge, λ* óptimo (Marchenko-Pastur)", "ridge, optimal λ* (Marchenko-Pastur)"), points: curves.op, color: C_OPT, dashed: true },
          { name: 'n = p', points: [[p, 0.01], [p, 50]], color: 'var(--ink-3)', dashed: true },
        ]}
        x={{ label: tr("muestras de entrenamiento n", "training samples n"), domain: [5, NMAX] }}
        y={{ label: tr("riesgo E‖ŵ − w‖² (log)", "risk E‖ŵ − w‖² (log)"), log: true, domain: [0.01, 50] }}
      />
    </Widget>
  );
}
