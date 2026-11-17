import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';

/** Integra un carro de primer orden con observaciones retrasadas y control muestreado. */
export default function ControlLatency() {
  const [hz, setHz] = useState(5);
  const [delay, setDelay] = useState(0.2);
  const [noise, setNoise] = useState(0.1);
  const points = useMemo(() => {
    const dt = 0.02, history = [0], out: [number, number][] = [[0, 0]];
    let x = 0, u = 0, next = 0;
    for (let i = 1; i <= 500; i++) {
      const t = (i - 1) * dt;
      if (t + 1e-9 >= next) {
        const j = Math.max(0, i - 1 - Math.round(delay / dt));
        const observed = history[j] + noise * Math.sin(17 * t);
        u = 3 * (1 - observed);
        next += 1 / hz;
      }
      x += dt * u;
      history.push(x);
      out.push([i * dt, x]);
    }
    return out;
  }, [hz, delay, noise]);
  return <Widget layout="bottom" hint="Aumenta el retraso y compara con un muestreo más rápido. El ruido es una señal determinista, no una medición real." onReset={() => { setHz(5); setDelay(0.2); setNoise(0.1); }}
    controls={<><Slider label="Frecuencia (Hz)" value={hz} min={1} max={10} step={1} onChange={setHz} /><Slider label="Latencia (s)" value={delay} min={0} max={0.6} step={0.02} onChange={setDelay} /><Slider label="Amplitud del ruido" value={noise} min={0} max={0.3} step={0.05} onChange={setNoise} /></>}
    readouts={<Readout label="Posición final" value={num(points[points.length - 1][1], 2)} />}>
    <LineChart series={[{ name: 'Posición', points, color: 'var(--viz-1)' }, { name: 'Referencia', points: [[0, 1], [10, 1]], color: 'var(--ink-2)', dashed: true }]} x={{ label: 'tiempo (s)', domain: [0, 10] }} y={{ label: 'posición' }} />
  </Widget>;
}
