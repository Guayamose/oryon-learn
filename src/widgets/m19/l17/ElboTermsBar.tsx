import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Legend, Segmented, Slider, Widget, num } from '@/widgets/kit';
import data from './ddpm-short.json';

type Variance = 'beta' | 'posterior';
export default function ElboTermsBar({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [variance, setVariance] = useState<Variance>('posterior');
  const [t, setT] = useState(20);
  const rows = useMemo(() => {
    const raw = Array.from({ length: data.T - 1 }, (_, i) => {
      const j = i + 2, beta = data.beta[j], alpha = 1 - beta;
      const v = variance === 'beta' ? beta : beta * (1 - data.alpha_bar[j - 1]) / (1 - data.alpha_bar[j]);
      const weight = beta * beta / (2 * v * alpha * (1 - data.alpha_bar[j]));
      const mse = data.test_noise_mse_total_by_t[j - 1];
      return { t: j, weight, mse, weighted: weight * mse };
    });
    const simpleSum = raw.reduce((a, r) => a + r.mse, 0), weightedSum = raw.reduce((a, r) => a + r.weighted, 0);
    return raw.map(r => ({ ...r, simple: 100 * r.mse / simpleSum, elbo: 100 * r.weighted / weightedSum }));
  }, [variance]);
  const selected = rows[t - 2], ymax = Math.max(...rows.map(r => Math.max(r.simple, r.elbo))) * 1.1;
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the reverse variance and time step to compare the distribution of weights across loss terms." : "Cambia la varianza inversa y el paso para comparar cómo se reparte el peso entre términos."} onReset={() => { setVariance('posterior'); setT(20); }}
    controls={<><Segmented label={en ? "Reverse variance σ²ₜ" : "Varianza inversa σ²ₜ"} value={variance} onChange={setVariance} options={[{ value: 'posterior', label: (en ? "Posterior β̃ₜ" : 'β̃ₜ posterior') }, { value: 'beta', label: 'βₜ' }]} /><Slider label={en ? "Step t" : "Paso t"} value={t} min={2} max={data.T} step={1} onChange={setT} /></>}
    readouts={<><div><span style={{ color: 'var(--ink-2)' }}>{en ? "Total 2D test MSE" : "MSE total 2D en test"}</span><br /><strong>{num(selected.mse, 5)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>{en ? "Weight λₜ" : "Peso λₜ"}</span><br /><strong>{num(selected.weight, 5)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>{en ? "Weighted share" : "Fracción ponderada"}</span><br /><strong>{num(selected.elbo, 2)} %</strong></div><div><span style={{ color: 'var(--ink-2)' }}>{en ? "Uniform share" : "Fracción uniforme"}</span><br /><strong>{num(selected.simple, 2)} %</strong></div></>}
  >
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 .6rem' }}>{en ? "Each pair shows the step’s share of the respective total from t = 2 to t = 100. The vertical scale is in percent." : "Cada par muestra la contribución del paso a su propia suma entre t = 2 y t = 100. La escala vertical es porcentaje, no nats."}</p>
    <div style={{maxWidth:660,margin:'0 auto'}}>
    <div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{num(ymax, 1)} %</div>
    <svg viewBox="0 0 660 240" width="100%" height="190" preserveAspectRatio="none" role="img" aria-label={en ? "Normalized weighted and uniform loss contributions by step" : "Contribuciones normalizadas de pérdida ponderada y uniforme por paso"} style={{ display: 'block' }}>
      <line x1="42" y1="225" x2="648" y2="225" stroke="var(--ink-2)" />
      <line x1="42" y1="20" x2="42" y2="225" stroke="var(--ink-2)" />
      {rows.map((r, i) => { const x = 44 + i * 6.08, a = 200 * r.elbo / ymax, b = 200 * r.simple / ymax; return <g key={r.t}><rect x={x} y={225-a} width="2.6" height={a} fill="var(--viz-1)" /><rect x={x+2.8} y={225-b} width="2.6" height={b} fill="var(--viz-2)" />{r.t === t && <line x1={x+2.6} y1="16" x2={x+2.6} y2="225" stroke="var(--ink)" strokeWidth="1" />}</g>; })}
    </svg>
    <div style={{display:'flex',justifyContent:'space-between',paddingLeft:'6%',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}><span>2</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
    <div style={{textAlign:'center',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>paso t</div>
    </div>
    <Legend items={[{ label: (en ? "λₜ × error, normalized" : 'λₜ × error, normalizado'), color: 'var(--viz-1)' }, { label: (en ? "Uniformly weighted error, normalized" : 'Error uniforme, normalizado'), color: 'var(--viz-2)' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '.6rem 0 0' }}>{en ? <>Noise prediction squared error is summed across both coordinates and averaged over 2,048 independent test examples at each step (noise seed 1724). The lab’s MLP was trained on the spiral for 1,800 updates. These values are measured prediction errors. Each distribution is normalized separately, so the bar heights compare shares within each sum.</> : <>MSE de predicción del ruido, sumada en las dos coordenadas y promediada en 2048 ejemplos de test independientes para cada paso (semilla de ruido 1724). Procede del MLP del laboratorio, entrenado 1800 actualizaciones en la espiral; no es una curva teórica ni una medida de calidad generativa. Los dos repartos se normalizan por separado: sus alturas no comparan magnitudes absolutas.</>}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '.5rem 0 0' }}>{en ? <>For ε parameterization and fixed scalar variance, λₜ = βₜ² / [2σₜ²αₜ(1 − ᾱₜ)]. The plot shows the network-dependent terms of the intermediate KL divergences. It excludes constants, L₀ and Lₜₑᵣₘᵢₙₐₗ. At step 1, β̃₁ = 0 and reconstruction accounts for that term. The schedule and measurements come from the 100-step experiment.</> : <>Para la parametrización por ε y varianza escalar fijada, λₜ = βₜ² / [2σₜ²αₜ(1 − ᾱₜ)]. Se muestra solo la parte dependiente de la red de los KL intermedios, sin constantes, L₀ ni Lₜₑᵣₘᵢₙₐₗ. El paso 1 se excluye porque β̃₁ = 0 y se trata mediante el término de reconstrucción. El calendario y las mediciones son los del experimento de 100 pasos.</>}</p>
  </Widget>;
}
