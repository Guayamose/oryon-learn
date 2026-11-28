import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, BarChart, Readout, rng, num } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';

type Scheme = 'multinomial' | 'stratified' | 'systematic';

/** Simula el número de descendientes de cada partícula con pesos explícitos. */
function experiment(first: number, seed: number) {
  const n = 4;
  const weights = [first, (1 - first) * 0.5, (1 - first) * 0.3, (1 - first) * 0.2];
  const schemes: Scheme[] = ['multinomial', 'stratified', 'systematic'];
  const random = rng(seed);
  const repetitions = 1000;
  const sum = schemes.map(() => Array(n).fill(0));
  const sum2 = schemes.map(() => Array(n).fill(0));
  const pick = (u: number) => {
    let total = 0;
    for (let i = 0; i < n; i++) {
      total += weights[i];
      if (u < total || i === n - 1) return i;
    }
    return n - 1;
  };
  for (let r = 0; r < repetitions; r++) {
    schemes.forEach((scheme, k) => {
      const counts = Array(n).fill(0);
      const shared = random.uniform();
      for (let j = 0; j < n; j++) {
        const u = scheme === 'multinomial' ? random.uniform() : (j + (scheme === 'systematic' ? shared : random.uniform())) / n;
        counts[pick(u)]++;
      }
      counts.forEach((v, i) => { sum[k][i] += v; sum2[k][i] += v * v; });
    });
  }
  return { weights, variance: schemes.map((_, k) => sum2[k].map((v, i) => v / repetitions - (sum[k][i] / repetitions) ** 2)) };
}

/** Compara la varianza de copias para un mismo vector de pesos y tres remuestreos. */
export default function ResamplingSchemes({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [first, setFirst] = useState(0.5);
  const [particle, setParticle] = useState(1);
  const result = useMemo(() => experiment(first, 2026), [first]);
  const i = particle - 1;
  return (
    <Widget locale={localeOverride} layout="bottom" hint={en?'Change the weight and particle; each bar summarizes 1000 resamples with a fixed seed.':'Cambia el peso y la partícula; cada barra resume 1000 remuestreos con semilla fija.'} onReset={() => { setFirst(0.5); setParticle(1); }}
      controls={<><Slider label={en?'First particle weight':'Peso de la primera partícula'} min={0.1} max={0.9} step={0.05} value={first} onChange={setFirst} />
        <Slider label={en?'Observed particle':'Partícula observada'} min={1} max={4} step={1} value={particle} onChange={setParticle} /></>}
      readouts={<><Readout label={en?'Particle weight':'Peso de la partícula'} value={num(result.weights[i], 3)} /><Readout label={en?'Expected copies':'Copias esperadas'} value={num(4 * result.weights[i], 3)} /></>}>
      <BarChart data={[
        { label: 'Multinomial', value: result.variance[0][i] },
        { label: en?'Stratified':'Estratificado', value: result.variance[1][i] },
        { label: en?'Systematic':'Sistemático', value: result.variance[2][i] },
      ]} y={{ label: en?'Copy variance':'Varianza de copias' }} />
    </Widget>
  );
}
