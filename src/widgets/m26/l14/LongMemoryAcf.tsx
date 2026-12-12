import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, num, r2, type Series } from '@/widgets/kit';

const MAX_N = 1000;
const MIN_ACF = 1e-6;

/** Aproximación de Lanczos para log Γ(z), con reflexión para 0 < z < 1/2. */
function logGamma(z: number): number {
  const p = [0.9999999999998099, 676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  const x = z - 1;
  let sum = p[0];
  for (let i = 1; i < p.length; i++) sum += p[i] / (x + i);
  const t = x + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(sum);
}

/** ρ(k) = ρ(k−1)(k−1+d)/(k−d), con ρ(0)=1, para ARFIMA(0,d,0). */
function fractionalAcf(d: number, maxLag: number): number[] {
  const acf = [1];
  for (let k = 1; k <= maxLag; k++) acf.push(acf[k - 1] * (k - 1 + d) / (k - d));
  return acf;
}

/** σ² de la innovación que hace γ(0)=1: Γ(1−d)²/Γ(1−2d). */
function fractionalInnovationVariance(d: number): number {
  return Math.exp(2 * logGamma(1 - d) - logGamma(1 - 2 * d));
}

function fractionalSpectrum(omega: number, d: number): number {
  if (!(omega > 0)) return Infinity;
  return fractionalInnovationVariance(d) * (2 * Math.sin(omega / 2)) ** (-2 * d) / (2 * Math.PI);
}

function arSpectrum(omega: number, phi: number): number {
  return (1 - phi * phi) / (2 * Math.PI * ((1 - phi) ** 2 + 4 * phi * Math.sin(omega / 2) ** 2));
}

/** Suma exacta de las covarianzas a ventana finita para γ(0)=1. */
function meanVariances(acf: number[]): number[] {
  const out = [NaN, 1];
  let sumRho = 0, sumKRho = 0;
  for (let n = 2; n <= acf.length; n++) {
    const k = n - 1;
    sumRho += acf[k];
    sumKRho += k * acf[k];
    out.push((n + 2 * (n * sumRho - sumKRho)) / (n * n));
  }
  return out;
}

export default function LongMemoryAcf({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [d, setD] = useState(0.3);
  const [phi, setPhi] = useState(0.85);
  const [n, setN] = useState(200);
  const quantities = useMemo(() => {
    const frac = fractionalAcf(d, MAX_N);
    const ar = Array.from({ length: MAX_N + 1 }, (_, k) => phi ** k);
    const fracMean = meanVariances(frac);
    const arMean = meanVariances(ar);
    const acfSeries: Series[] = [
      { name: 'AR(1)', color: 'var(--viz-1)', points: ar.slice(1).flatMap((v, i) => v >= MIN_ACF ? [[i + 1, v] as [number, number]] : []) },
      { name: 'ARFIMA(0,d,0)', color: 'var(--viz-2)', dashed: true, points: frac.slice(1).map((v, i) => [i + 1, v]) },
    ];
    const freqs = Array.from({ length: 121 }, (_, i) => 10 ** (-4 + 4 * i / 120));
    const spectrumSeries: Series[] = [
      { name: 'AR(1)', color: 'var(--viz-1)', points: freqs.map((omega) => [omega, arSpectrum(omega, phi)]) },
      { name: 'ARFIMA(0,d,0)', color: 'var(--viz-2)', dashed: true, points: freqs.map((omega) => [omega, fractionalSpectrum(omega, d)]) },
    ];
    const meanSeries: Series[] = [
      { name: 'AR(1)', color: 'var(--viz-1)', points: arMean.slice(1, MAX_N + 1).map((v, i) => [i + 1, v]) },
      { name: 'ARFIMA(0,d,0)', color: 'var(--viz-2)', dashed: true, points: fracMean.slice(1, MAX_N + 1).map((v, i) => [i + 1, v]) },
    ];
    return { frac, ar, fracMean, arMean, acfSeries, spectrumSeries, meanSeries };
  }, [d, phi]);

  return <Widget locale={locale}
    hint={tr("Compara las colas de la ACF y aumenta n. Acerca φ a 1 para ver cómo una memoria corta puede parecer persistente.")}
    onReset={() => { setD(0.3); setPhi(0.85); setN(200); }}
    controls={<>
      <Slider label={tr("Memoria fraccional d")} value={d} min={0.02} max={0.48} step={0.02} onChange={setD} format={(v) => num(v, 2)} />
      <Slider label={tr("Coeficiente AR(1) φ")} value={phi} min={0.1} max={0.99} step={0.01} onChange={setPhi} format={(v) => num(v, 2)} />
      <Slider label={tr("Tamaño de la media n")} value={n} min={10} max={1000} step={10} onChange={setN} />
    </>}
    readouts={<>
      <Readout label={tr("Varianza de cada proceso")} value="1" />
      <Readout label={`${en ? "AR(1) mean variance, n = " : "Varianza de la media AR(1), n = "}${n}`} value={num(quantities.arMean[n], 5)} />
      <Readout label={`${en ? "ARFIMA mean variance, n = " : "Varianza de la media ARFIMA, n = "}${n}`} value={num(quantities.fracMean[n], 5)} emphasis />
      <Readout label={tr("Exponente asintótico ARFIMA")} value={num(2 * d - 1, 2)} />
      <Readout label={tr("Varianza de innovación ARFIMA")} value={num(fractionalInnovationVariance(d), 4)} />
    </>}
  >
    <div style={{ minWidth: 0, padding: '0.25rem' }}>
      <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("ACF teórica en escala log-log para retardos positivos.")}{""}</p>
      <LineChart series={quantities.acfSeries} x={{ log: true, domain: [1, MAX_N], label: tr("retardo k") }} y={{ log: true, domain: [MIN_ACF, 1] }} height={210} endDots={false} hover={false} />
      <p style={{ margin: '0.5rem 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Densidad espectral por radián cerca del origen, con frecuencia angular ω positiva.")}{""}</p>
      <LineChart series={quantities.spectrumSeries} x={{ log: true, domain: [1e-4, 1], label: tr("ω (rad/muestra)") }} y={{ log: true }} height={210} endDots={false} hover={false} />
      <p style={{ margin: '0.5rem 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Varianza exacta de la media muestral frente a n; la línea vertical indica el n elegido.")}{""}</p>
      <LineChart series={quantities.meanSeries} x={{ log: true, domain: [1, MAX_N], label: tr("tamaño n") }} y={{ log: true }} marker={r2(n)} height={210} endDots={false} hover={false} />
      <p style={{ margin: '0.65rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("Ambos procesos tienen media cero y varianza 1. El AR(1) usa 0 < φ < 1 y varianza de innovación 1−φ². El ARFIMA cumple (1−B)ᵈXₜ = εₜ con 0 < d < 1/2 y varianza de innovación Γ(1−d)²/Γ(1−2d). Se limita φ a valores positivos para mostrar su ACF en logaritmos.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("La ACF AR vale φᵏ. Para el ARFIMA parte de ρ(0)=1 y aplica ρ(k)=ρ(k−1)(k−1+d)/(k−d). La curva AR se deja de dibujar cuando baja de 10⁻⁶, límite inferior de la gráfica. A retardos grandes, la primera decae exponencialmente y la segunda como k^(2d−1).")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("La densidad fraccional es σ²ε |2 sen(ω/2)|^(−2d)/(2π); diverge al acercarse a cero, pero su integral es finita porque d < 1/2. Se dibuja desde ω=10⁻⁴, no en cero. La varianza de cada media se calcula exactamente con [n + 2Σₖ₌₁ⁿ⁻¹(n−k)ρ(k)]/n²: para n grande decae como 1/n en el AR(1) y como n^(2d−1) en el ARFIMA. Una muestra finita puede parecer distinta de su régimen asintótico.")}{"\n      "}</p>
    </div>
  </Widget>;
}
