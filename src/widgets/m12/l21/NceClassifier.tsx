import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, Region, Polygon, Slider, Select, Readout, Callout, RichText, Legend, ROLE } from '@/widgets/kit';
import { useNarrow, num, pct, panelTitle, dataGrid, sampleData, sampleNoise, fitNce, modelStats, polyLog, TRUE_TH, logGauss, sigmoid } from './lib';

/*
  Interactivo «Distinguir datos de ruido» de m12-l21.
  Pregunta: ¿qué aprende la regresión logística de datos frente a ruido y cuándo deja de servir para estimar la densidad?
  Modelo explícito: datos con log p̃(x) = 0.6x + 4x² − 2x⁴ (1000 muestras exactas por la inversa de la distribución);
  ruido N(μ, σ²) con ν·1000 muestras; modelo log p_m(x) = θ₁x + θ₂x² + θ₃x³ + θ₄x⁴ + c (contiene a los datos) ajustado
  por NCE (Newton con búsqueda lineal, lib.ts). Se dibujan p_d, la densidad estimada exp(log p_m), ν p_n, el clasificador
  aprendido h = σ(log p_m − log(ν p_n)) y el de Bayes p_d/(p_d + ν p_n). Además se repite el ajuste con 20 semillas
  y se resume el error.
*/

const NUS = [0.25, 0.5, 1, 2, 5, 10];
type PresetKey = 'good' | 'narrow' | 'wide' | 'shifted';
const PRESETS: Record<PresetKey, { label: string; mu: number; ls: number; ni: number }> = {
  good: { label: 'Ruido parecido a los datos', mu: 0, ls: Math.log10(1.2), ni: 2 },
  narrow: { label: 'Ruido demasiado estrecho', mu: 0, ls: Math.log10(0.3), ni: 2 },
  wide: { label: 'Ruido demasiado ancho', mu: 0, ls: Math.log10(5), ni: 2 },
  shifted: { label: 'Ruido desplazado', mu: 2.5, ls: Math.log10(0.5), ni: 2 },
};
const TD = 1000;
const REPS = 20;

export default function NceClassifier({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [preset, setPreset] = useState<PresetKey>('good');
  const [mu, setMu] = useState(PRESETS.good.mu);
  const [ls, setLs] = useState(PRESETS.good.ls);
  const [ni, setNi] = useState(PRESETS.good.ni);
  const sig = 10 ** ls;
  const nu = NUS[ni];
  const { logZ } = dataGrid();

  const fit = useMemo(() => {
    const xd = sampleData(1, TD);
    const xn = sampleNoise(2, Math.round(nu * TD), mu, sig);
    const f = fitNce(xd, xn, mu, sig, nu);
    // histograma de los datos (densidad), 48 cajas en [−3, 3]
    const B = 48;
    const cnt = new Array(B).fill(0);
    for (const x of xd) {
      const b = Math.floor(((x + 3) / 6) * B);
      if (b >= 0 && b < B) cnt[b]++;
    }
    const hist = cnt.map((c) => c / (TD * (6 / B)));
    return { f, st: f.ok ? modelStats(f.th) : null, hist };
  }, [mu, sig, nu]);

  // repeticiones con 20 semillas, después de montar y con un pequeño retardo para no bloquear el arrastre
  const [reps, setReps] = useState<{ key: string; medKL: number; rmseC: number; fails: number } | null>(null);
  const key = `${mu}|${sig}|${nu}`;
  useEffect(() => {
    const id = setTimeout(() => {
      const kls: number[] = [];
      let se = 0;
      let fails = 0;
      for (let r = 0; r < REPS; r++) {
        const f = fitNce(sampleData(1000 + r, TD), sampleNoise(5000 + r, Math.round(nu * TD), mu, sig), mu, sig, nu);
        if (!f.ok) {
          fails++;
          continue;
        }
        kls.push(modelStats(f.th).kl);
        se += (f.th[4] + logZ) ** 2;
      }
      kls.sort((a, b) => a - b);
      setReps({ key, medKL: kls.length ? kls[Math.floor(kls.length / 2)] : NaN, rmseC: kls.length ? Math.sqrt(se / kls.length) : NaN, fails });
    }, 180);
    return () => clearTimeout(id);
  }, [key, mu, sig, nu, logZ]);

  const pd = (x: number) => Math.exp(polyLog(x, TRUE_TH) - logZ);
  const pn = (x: number) => nu * Math.exp(logGauss(x, mu, sig));
  const pm = (x: number) => (fit.f.ok ? Math.exp(Math.min(polyLog(x, fit.f.th) + fit.f.th[4], 5)) : 0);
  const hLearned = (x: number) => sigmoid(polyLog(x, fit.f.th) + fit.f.th[4] - Math.log(pn(x)));
  const hBayes = (x: number) => pd(x) / (pd(x) + pn(x));
  const YMAX = 1.6;
  const B = fit.hist.length;
  const repOk = reps && reps.key === key;
  const fmtKL = (v: number) => (Number.isFinite(v) ? (v < 1e3 ? num(v, 4) : v.toExponential(1).replace('e+', 'e')) : '—');

  const reset = (k: PresetKey = 'good') => {
    setPreset(k);
    setMu(PRESETS[k].mu);
    setLs(PRESETS[k].ls);
    setNi(PRESETS[k].ni);
  };

  return (
    <Widget
      onReset={() => reset('good')}
      hint={en ? "Change the noise width, center and amount. The model does not know Z: it learns it as another classifier parameter." : "Cambia la anchura, el centro y la cantidad de ruido. El modelo no conoce Z: la aprende como un parámetro más del clasificador."}
      controls={
        <>
          <Select label={en ? "Noise" : "Ruido"} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? ({good:'Noise similar to data',narrow:'Noise too narrow',wide:'Noise too wide',shifted:'Shifted noise'} as Record<PresetKey,string>)[k] : PRESETS[k].label }))} onChange={(k) => reset(k)} />
          <Slider label={en ? "Noise width $\\sigma_n$" : "Anchura del ruido $\\sigma_n$"} value={ls} min={Math.log10(0.2)} max={Math.log10(6)} step={0.01} onChange={setLs} format={(v) => num(10 ** v, 2)} color="var(--viz-3)" />
          <Slider label={en ? "Noise center $\\mu_n$" : "Centro del ruido $\\mu_n$"} value={mu} min={-3} max={3} step={0.1} onChange={setMu} format={(v) => num(v, 1)} color="var(--viz-3)" />
          <Slider label={en ? "Ratio $\\nu = T_n / T_d$" : "Razón $\\nu = T_n / T_d$"} value={ni} min={0} max={NUS.length - 1} step={1} onChange={(v) => setNi(Math.round(v))} format={(v) => String(NUS[Math.round(v)])} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$-\\log Z$ true" : "$-\\log Z$ verdadero"} value={num(-logZ, 3)} />
          <Readout label={en ? "$\\hat c$ learned" : "$\\hat c$ aprendido"} value={fit.f.ok ? num(fit.f.th[4], 3) : (en ? "does not converge" : 'no converge')} emphasis />
          <Readout label={en ? "Mass $\\int \\hat p$" : "Masa $\\int \\hat p$"} value={fit.st ? num(fit.st.mass, 3) : '—'} />
          <Readout label="$\KL(p_d \,\|\, \hat p)$" value={fit.st ? fmtKL(fit.st.kl) : '—'} />
          <Readout label={en ? "Classifier accuracy" : "Acierto del clasificador"} value={pct(fit.f.acc, 1)} />
          <Readout label={`${en ? 'Median KL across' : 'KL mediana en'} ${REPS} ${en ? 'repetitions' : 'repeticiones'}`} value={repOk ? fmtKL(reps!.medKL) : '…'} />
          <Readout label={en ? "Root mean squared error of $\\hat c$" : "Raíz del error cuadrático medio de $\\hat c$"} value={repOk ? (Number.isFinite(reps!.rmseC) ? num(reps!.rmseC, 3) : '—') : '…'} />
          <Readout label={en ? "Non-normalizable fits" : "Ajustes no normalizables"} value={repOk ? `${reps!.fails} ${en ? 'of' : 'de'} ${REPS}` : '…'} />
          {!fit.f.ok && (
            <Callout tone="warn">
              <RichText text={en ? "The fit is not a density: $\\hat\\theta_4 \\ge 0$ or the parameters diverge. Where there is no noise, nothing prevents unbounded model growth: the classifier is almost always correct without learning the data distribution." : "El ajuste no es una densidad: $\\hat\\theta_4 \\ge 0$ o los parámetros divergen. Donde no hay ruido, nada impide que el modelo crezca sin límite: el clasificador acierta casi siempre sin aprender la forma de los datos."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? "Densities: data $p_d$, estimate $\\hat p = e^{\\log p_m}$ and scaled noise $\\nu p_n$" : "Densidades: datos $p_d$, estimación $\\hat p = e^{\\log p_m}$ y ruido escalado $\\nu p_n$"} />
      </div>
      <Plot x={[-4, 4]} y={[0, YMAX]} equal={false} height={narrow ? 210 : 250} grid="major" xStep={1} yStep={0.5} ticks ariaLabel="Densidad de los datos, densidad estimada por NCE y densidad del ruido">
        {fit.hist.map((v, b) => {
          const x0 = -3 + (6 * b) / B;
          const x1 = x0 + 6 / B;
          const top = Math.min(v, YMAX);
          return <Polygon key={b} points={[[x0, 0], [x1, 0], [x1, top], [x0, top]]} fill={ROLE.data} fillOpacity={0.18} />;
        })}
        <Region f={(x) => Math.min(pn(x), YMAX)} a={-4} b={4} color="var(--viz-3)" opacity={0.12} />
        <FunctionGraph f={(x) => Math.min(pn(x), YMAX * 1.02)} color="var(--viz-3)" width={1.75} dashed />
        <FunctionGraph f={pd} color={ROLE.truth} width={2} dashed />
        {fit.f.ok && <FunctionGraph f={(x) => Math.min(pm(x), YMAX * 1.02)} color={ROLE.model} width={2.5} />}
      </Plot>
      <div style={{ marginTop: '0.75rem' }}>
        <Legend
          items={[
            { label: (en ? "data samples" : 'muestras de datos'), color: ROLE.data, kind: 'area' },
            { label: (en ? "true $p_d$" : '$p_d$ verdadera'), color: ROLE.truth, kind: 'dash' },
            { label: (en ? "$\\\\hat p$ from NCE" : "$\\\\hat p$ de NCE"), color: ROLE.model },
            { label: '$\\nu\\, p_n$', color: 'var(--viz-3)', kind: 'dash' },
          ]}
        />
      </div>
      <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
        <RichText text={en ? "Classifier: probability that $x$ is a data point" : "Clasificador: probabilidad de que $x$ sea un dato"} />
      </div>
      <Plot x={[-4, 4]} y={[0, 1]} equal={false} height={narrow ? 120 : 140} grid="major" xStep={1} yStep={0.5} ticks ariaLabel={en ? "Clasificador learned y clasificador de Bayes" : "Clasificador aprendido y clasificador de Bayes"}>
        <FunctionGraph f={hBayes} color={ROLE.truth} width={2} dashed />
        {fit.f.ok && <FunctionGraph f={hLearned} color="var(--viz-5)" width={2.25} />}
      </Plot>
      <div style={{ marginTop: '0.75rem' }}>
        <Legend
          items={[
            { label: (en ? "$h = \\\\sigma(\\\\log p_m - \\\\log \\\\nu p_n)$ learned" : "$h = \\\\sigma(\\\\log p_m - \\\\log \\\\nu p_n)$ aprendido"), color: 'var(--viz-5)' },
            { label: 'Bayes: $p_d/(p_d + \\nu p_n)$', color: ROLE.truth, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
