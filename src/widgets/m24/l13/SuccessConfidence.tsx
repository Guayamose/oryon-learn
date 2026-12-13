import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Plot, Segment, PointMark, Legend, pct } from '@/widgets/kit';

function wilson(k: number, n: number): [number, number] {
  const z = 1.959963984540054, p = k / n, d = 1 + z * z / n;
  const c = (p + z * z / (2 * n)) / d;
  const h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return [c - h, c + h];
}

// Suma exactamente los conteos binomiales independientes. No es un test de significación.
function probabilities(n: number, p: number): number[] {
  const out = [Math.pow(1 - p, n)];
  for (let k = 0; k < n; k++) out.push(out[k] * (n - k) / (k + 1) * p / (1 - p));
  return out;
}

/** Intervalos ilustrativos y probabilidad exacta de invertir el orden de dos proporciones. */
export default function SuccessConfidence({ locale = 'es' }: { locale?: 'es' | 'en' }) {
 const english = locale === 'en';
  const [a, setA] = useState(.8), [b, setB] = useState(.65), [n, setN] = useState(20);
  const result = useMemo(() => {
    const pa = probabilities(n, a), pb = probabilities(n, b);
    let wrong = 0, ties = 0;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      if ((a > b && i < j) || (b > a && j < i)) wrong += pa[i] * pb[j];
      if (i === j) ties += pa[i] * pb[j];
    }
    return { wrong, ties, wa: wilson(Math.round(n * a), n), wb: wilson(Math.round(n * b), n) };
  }, [a, b, n]);
  return <Widget hint={english ? "Change rates and episodes. Intervals show rounded counts; the probability sums all possible samples." : "Cambia tasas y episodios. Los intervalos muestran conteos redondeados; la probabilidad suma todas las muestras posibles."}
    onReset={() => { setA(.8); setB(.65); setN(20); }}
    controls={<><Slider label={english ? "True success A" : "Éxito verdadero A"} min={.05} max={.95} step={.05} value={a} onChange={setA} />
      <Slider label={english ? "True success B" : "Éxito verdadero B"} min={.05} max={.95} step={.05} value={b} onChange={setB} />
      <Slider label={english ? "Episodes per policy" : "Episodios por política"} min={10} max={200} step={10} value={n} onChange={setN} /></>}
    readouts={<><Readout label={english ? "Reversed order" : "Orden invertido"} value={a === b ? (english ? "No worse policy" : "No hay peor política") : pct(result.wrong)} emphasis />
      <Readout label={english ? "Tied successes" : "Empate en éxitos"} value={pct(result.ties)} /></>}>
    <Legend items={[{label:'A',color:'var(--viz-1)',kind:'line'},{label:'B',color:'var(--viz-2)',kind:'dash'}]} />
    <Plot x={[0,1]} y={[0,3]} equal={false} height={180} xLabel={english ? "Proportion" : "Proporción"} ariaLabel={english ? "Wilson intervals for two policies" : "Intervalos de Wilson de dos políticas"}>
      <Segment from={[result.wa[0],2]} to={[result.wa[1],2]} color="var(--viz-1)" width={4} />
      <PointMark at={[Math.round(n*a)/n,2]} color="var(--viz-1)" r={5} label="A" labelOffset={[-14,-10]} />
      <Segment from={[result.wb[0],1]} to={[result.wb[1],1]} color="var(--viz-2)" width={4} dashed />
      <PointMark at={[Math.round(n*b)/n,1]} color="var(--viz-2)" r={5} label="B" labelOffset={[-14,-10]} hollow />
    </Plot>
  </Widget>;
}
