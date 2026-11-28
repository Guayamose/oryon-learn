import { useMemo, useState } from 'react';
import { Widget, Histogram, Slider, Segmented, Readout, Button, rng, fmt } from '@/widgets/kit';

type Dist = 'uniforme' | 'exponencial' | 'bernoulli';

const MOMENTS: Record<Dist, { mean: number; sd: number }> = {
  uniforme: { mean: 0.5, sd: Math.sqrt(1 / 12) },
  exponencial: { mean: 1, sd: 1 },
  bernoulli: { mean: 0.2, sd: Math.sqrt(0.2 * 0.8) },
};

/** Teorema central del límite: la media de n variables iid, estandarizada, se parece a una normal. */
export default function CLTDemo({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [dist, setDist] = useState<Dist>('exponencial');
  const [n, setN] = useState(5);
  const [seed, setSeed] = useState(1);
  const reps = 4000;
  const z = useMemo(() => {
    const r = rng(seed);
    const draw = () => (dist === 'uniforme' ? r.uniform() : dist === 'exponencial' ? -Math.log(1 - r.uniform()) : r.uniform() < 0.2 ? 1 : 0);
    const { mean, sd } = MOMENTS[dist];
    return Array.from({ length: reps }, () => {
      let s = 0;
      for (let i = 0; i < n; i++) s += draw();
      return (s / n - mean) / (sd / Math.sqrt(n));
    });
  }, [dist, n, seed]);
  const skew = useMemo(() => {
    const m = z.reduce((a, b) => a + b, 0) / z.length;
    const v = z.reduce((a, b) => a + (b - m) ** 2, 0) / z.length;
    return z.reduce((a, b) => a + (b - m) ** 3, 0) / z.length / v ** 1.5;
  }, [z]);
  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Increase n and watch the skewness disappear." : "Aumenta n y observa cómo desaparece la asimetría."}
      controls={
        <>
          <Segmented label={en ? "Distribution" : "Distribución"} value={dist} onChange={setDist} options={[{ value: 'uniforme', label: en ? 'Uniform' : 'Uniforme' }, { value: 'exponencial', label: en ? 'Exponential' : 'Exponencial' }, { value: 'bernoulli', label: 'Bernoulli(0.2)' }]} />
          <Slider label={en ? "Sample size $n$" : "Tamaño de muestra $n$"} value={n} min={1} max={100} step={1} onChange={setN} format={(v) => String(v)} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'New samples' : 'Nuevas muestras'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Skewness of $Z_n$" : "Asimetría de $Z_n$"} value={fmt(skew, 3)} emphasis />
          <Readout label={en ? "Replicates" : "Réplicas"} value={String(reps)} />
        </>
      }
    >
      <Histogram
        values={z}
        bins={50}
        domain={[-4, 4]}
        density
        name={en ? "Simulated $Z_n$" : "$Z_n$ simulada"}
        overlay={{ f: (x) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI), name: en ? 'density $\\Normal(0, 1)$' : 'densidad $\\Normal(0, 1)$' }}
        x={{ label: 'z' }}
        height={280}
      />
    </Widget>
  );
}
