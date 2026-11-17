import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, rng, num } from '@/widgets/kit';

/** Distribución de la brecha para pérdidas Bernoulli independientes por hipótesis. */
export default function GapHistogram() {
  const [n, setN] = useState(40);
  const [m, setM] = useState(10);
  const result = useMemo(() => {
    const cdf = [2 ** -n];
    let p = cdf[0];
    for (let k = 1; k <= n; k++) { p *= (n - k + 1) / k; cdf.push(cdf[k - 1] + p); }
    const draw = (u: number) => { let lo = 0, hi = n; while (lo < hi) { const mid = (lo + hi) >> 1; if (cdf[mid] >= u) hi = mid; else lo = mid + 1; } return lo; };
    const g = rng(1391), fixed: number[] = [], selected: number[] = [];
    for (let r = 0; r < 800; r++) {
      const counts = Array.from({ length: m }, () => draw(g.uniform()));
      fixed.push(0.5 - counts[0] / n);
      selected.push(0.5 - Math.min(...counts) / n);
    }
    const hist = (values: number[]) => Array.from({ length: 21 }, (_, i) => {
      const lo = -0.5 + i / 21, hi = -0.5 + (i + 1) / 21;
      const f = values.filter(v => v >= lo && (v < hi || i === 20)).length / values.length;
      return [[lo, f], [hi, f]] as [number, number][];
    }).flat();
    const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
    return { fixed: hist(fixed), selected: hist(selected), fixedMean: mean(fixed), selectedMean: mean(selected) };
  }, [n, m]);
  const ymax = Math.min(1, Math.max(0.1, Math.ceil(Math.max(...result.fixed.map(p => p[1]), ...result.selected.map(p => p[1])) * 11) / 10));
  return <Widget onReset={() => { setN(40); setM(10); }} hint="Aumenta el número de hipótesis y luego el tamaño de la muestra. Cada curva escalonada resume 800 repeticiones deterministas."
    controls={<><Slider label="Muestra n" min={10} max={200} step={10} value={n} onChange={setN} /><Slider label="Hipótesis candidatas" min={1} max={50} step={1} value={m} onChange={setM} /></>}
    readouts={<><Readout label="Brecha media, hipótesis fija" value={num(result.fixedMean, 3)} /><Readout label="Brecha media, ERM" value={num(result.selectedMean, 3)} emphasis /></>}>
    <LineChart height={260} series={[{name:'fija',points:result.fixed,color:'var(--viz-1)'},{name:'elegida por ERM',points:result.selected,color:'var(--viz-8)'}]} x={{label:'riesgo menos error de entrenamiento',domain:[-0.5,0.5]}} y={{label:'frecuencia por intervalo',domain:[0,ymax]}} />
  </Widget>;
}
