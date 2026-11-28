import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, LineChart, num, useNarrow } from '@/widgets/kit';
import { lnBFExact, lnBFBic, bicGapLimit } from './lib';

/*
  Interactivo 2 de m14-l08: BIC frente a la evidencia exacta.
  Pregunta: ¿BIC aproxima la evidencia con error que tiende a cero, o a una constante? ¿De qué depende esa constante?
  Modelo explícito: una moneda. M0: θ = 1/2. M1: θ ~ Beta(a, a). Con s caras en n lanzamientos el factor de Bayes exacto es
  B(s + a, n − s + a) / B(a, a) · 2^n. BIC lo aproxima por ln L(θ̂) − ln L(1/2) − ½ ln n y AIC por ln L(θ̂) − ln L(1/2) − 1.
  Mantener p̂ = s/n fijo al crecer n es lo que enseña la constante: (exacto − BIC) → ln π(p̂) + ½ ln 2π + ½ ln(p̂(1 − p̂)).
*/

const INIT = { logN: 2, ph: 0.55, a: '1' };
const A_OPTS = [
  { value: '0.5', label: 'Jeffreys, $a = 1/2$' },
  { value: '1', label: 'Uniforme, $a = 1$' },
  { value: '3', label: '$a = 3$' },
];

export default function BicVsExactEvidence({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [logN, setLogN] = useState(INIT.logN);
  const [ph, setPh] = useState(INIT.ph);
  const [aStr, setAStr] = useState(INIT.a);
  const narrow = useNarrow();
  const a = Number(aStr);

  const n = Math.max(2, Math.round(10 ** logN));
  const s = Math.round(ph * n);
  const exact = lnBFExact(s, n, a);
  const bic = lnBFBic(s, n);
  const aic = bic + 0.5 * Math.log(n) - 1;
  const phEff = s / n;
  const lim = bicGapLimit(Math.min(Math.max(phEff, 0.01), 0.99), a);

  const grid = Array.from({ length: 41 }, (_, i) => 1 + (4 * i) / 40);
  const rows = grid.map((g) => {
    const nn = Math.round(10 ** g);
    const ss = Math.round(ph * nn);
    return { g, ex: lnBFExact(ss, nn, a), bi: lnBFBic(ss, nn), ai: lnBFBic(ss, nn) + 0.5 * Math.log(nn) - 1 };
  });
  const limAt = bicGapLimit(Math.min(Math.max(ph, 0.01), 0.99), a);

  return (
    <Widget locale={localeOverride}
      onReset={() => {
        setLogN(INIT.logN);
        setPh(INIT.ph);
        setAStr(INIT.a);
      }}
      hint={en ? "Fix a heads proportion $\\hat p$ and increase sample size: the exact and BIC Bayes factors differ by a constant, not zero. Change the prior to move that constant." : "Fija una proporción de caras $\\hat p$ y mira cómo crece el tamaño muestral: el factor de Bayes exacto y el de BIC se separan una constante, no cero. Cambia el prior y la constante se mueve."}
      controls={
        <>
          <Slider label={en ? "Sample size, $n$" : "Tamaño muestral, $n$"} value={logN} min={1} max={5} step={0.02} onChange={setLogN} format={(v) => String(Math.max(2, Math.round(10 ** v)))} />
          <Slider label={en ? "Heads proportion, $\\hat p$" : "Proporción de caras, $\\hat p$"} value={ph} min={0.5} max={0.8} step={0.01} onChange={setPh} />
          <Segmented label={en ? "Prior for $\\theta$ in $M_1$" : "Prior de $\\theta$ en $M_1$"} options={en ? A_OPTS.map(o => o.value === '1' ? {...o, label:'Uniform, $a = 1$'} : o) : A_OPTS} value={aStr} onChange={setAStr} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? `Observed heads $s$ of $n = ${n}$` : `Caras observadas $s$ de $n = ${n}$`} value={String(s)} />
          <Readout label={en ? "$\\ln \\mathrm{BF}_{10}$ exact" : "$\\ln \\mathrm{BF}_{10}$ exacto"} value={num(exact, 3)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "$\\ln \\mathrm{BF}_{10}$ by BIC" : "$\\ln \\mathrm{BF}_{10}$ por BIC"} value={num(bic, 3)} color="var(--viz-2)" emphasis />
          <Readout label={en ? "Difference, exact − BIC" : "Diferencia, exacto − BIC"} value={num(exact - bic, 4)} />
          <Readout label={en ? "Limit $\\ln\\pi(\\hat p) + \\tfrac12\\ln 2\\pi + \\tfrac12\\ln\\hat p(1-\\hat p)$" : "Límite $\\ln\\pi(\\hat p) + \\tfrac12\\ln 2\\pi + \\tfrac12\\ln\\hat p(1-\\hat p)$"} value={num(lim, 4)} />
          <Readout label={en ? "By AIC, $-\\Delta\\mathrm{AIC}/2$" : "Por AIC, $-\\Delta\\mathrm{AIC}/2$"} value={num(aic, 3)} color="var(--viz-7)" />
          <Callout tone="info">
            <RichText text={en ? "With a fixed proportion other than 1/2, the leading term of $\\ln\\mathrm{BF}$ grows linearly in $n$. At 1/2 that slope vanishes and the logarithmic penalty appears. BIC omits a prior-dependent constant: it is $O(1)$ and does not vanish." : "Con proporción fija distinta de 1/2, el término dominante de $\\ln\\mathrm{BF}$ crece linealmente en $n$. En 1/2 desaparece esa pendiente y aparece la penalización logarítmica. BIC omite una constante que depende del prior: es $O(1)$ y no se desvanece."} />
          </Callout>
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
        <RichText text={en ? "Log Bayes factor of $M_1$ versus $M_0$, against $\\log_{10} n$" : "Logaritmo del factor de Bayes de $M_1$ frente a $M_0$, según $\\log_{10} n$"} />
      </div>
      <LineChart
        height={narrow ? 200 : 240}
        x={{ label: 'log10 n', domain: [1, 5] }}
        y={{ label: 'ln BF10' }}
        marker={Math.log10(n)}
        series={[
          { name: (en ? "exact (evidence)" : "exacto (evidencia)"), color: 'var(--viz-1)', points: rows.map((r) => [r.g, r.ex]) },
          { name: 'BIC', color: 'var(--viz-2)', points: rows.map((r) => [r.g, r.bi]) },
          { name: 'AIC', color: 'var(--viz-7)', dashed: true, points: rows.map((r) => [r.g, r.ai]) },
        ]}
      />
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.1rem 0.25rem' }}>
        <RichText text={en ? "BIC error: exact − BIC, against its theoretical limit" : "Error de BIC: exacto − BIC, frente a su límite teórico"} />
      </div>
      <LineChart
        height={narrow ? 150 : 170}
        x={{ label: 'log10 n', domain: [1, 5] }}
        y={{ label: (en ? "exact − BIC" : "exacto − BIC") }}
        marker={Math.log10(n)}
        endDots={false}
        series={[
          { name: (en ? "exact − BIC" : "exacto − BIC"), color: 'var(--viz-1)', points: rows.map((r) => [r.g, r.ex - r.bi]) },
          { name: (en ? "limit" : "límite"), color: 'var(--ink-2)', dashed: true, points: [[1, limAt], [5, limAt]] },
        ]}
      />
    </Widget>
  );
}
