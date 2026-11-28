import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num, pct, r2, rng, useNarrow } from '@/widgets/kit';

/** Cuatro bloques de un grafo de aumentos y su incrustación espectral con ruido de medida. */
const CENTERS: [number, number][] = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)'];
const POINTS = (() => {
  const g = rng(241);
  return CENTERS.flatMap((_, c) => Array.from({ length: 20 }, () => ({ c, nx: g.normal(), ny: g.normal() })));
})();

export default function AugmentationGraph({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [eps, setEps] = useState(0.15);
  const narrow = useNarrow();
  const signal = Math.sqrt(1 - eps);
  const noise = 0.23;
  const pts = POINTS.map(p => ({ ...p, x: signal * CENTERS[p.c][0] + noise * p.nx, y: signal * CENTERS[p.c][1] + noise * p.ny }));
  const fit = pts.filter((_, i) => i % 20 < 10);
  const test = pts.filter((_, i) => i % 20 >= 10);
  const fitted = CENTERS.map((_, c): [number, number] => {
    const group = fit.filter(p => p.c === c);
    return [group.reduce((s, p) => s + p.x, 0) / group.length, group.reduce((s, p) => s + p.y, 0) / group.length];
  });
  const classify = (x: number, y: number) => {
    let best = 0, score = -Infinity;
    fitted.forEach(([a, b], c) => {
      const s = a * x + b * y - (a * a + b * b) / 2;
      if (s > score) { score = s; best = c; }
    });
    return best;
  };
  const errors = test.filter(p => classify(p.x, p.y) !== p.c).length;
  const pos = (v: number) => r2(120 + v * 67);
  return (
    <Widget locale={locale} onReset={() => setEps(0.15)} hint={en ? "Increase mixing between classes. The centroid probe is fitted on 40 measurements and evaluated on 40 more." : "Aumenta la mezcla entre clases. La sonda de centroides se ajusta con 40 mediciones y se evalúa con otras 40."}
      controls={<Slider label={en ? "Between-class mixing $\\varepsilon$" : "Mezcla entre clases $\\varepsilon$"} min={0} max={1} step={0.01} value={eps} onChange={setEps} format={v => num(v, 2)} />}
      readouts={<><Readout label={en ? "Probability of switching classes $3\\varepsilon/4$" : "Probabilidad de cruzar de clase $3\\varepsilon/4$"} value={num(3 * eps / 4, 2)} /><Readout label={en ? "Class eigenvalue $1-\\varepsilon$" : "Autovalor de clase $1-\\varepsilon$"} value={num(1 - eps, 2)} emphasis /><Readout label={en ? "Gap to the remaining eigenvalues" : "Brecha respecto a los autovalores restantes"} value={num(1 - eps, 2)} /><Readout label={en ? "Linear probe test errors" : "Errores de la sonda lineal en test"} value={`${errors} / ${test.length} (${pct(errors / test.length, 1)})`} /></>}>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '1rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem' }}>{en ? 'Two spectral coordinates and noisy measurements' : 'Dos coordenadas espectrales y mediciones ruidosas'}</div>
          <svg viewBox="0 0 240 240" role="img" aria-label={en ? "Four classes in the spectral embedding with measurement noise" : "Cuatro clases en la incrustación espectral con ruido de medida"} style={{ display: 'block', width: '100%', maxWidth: 300 }}>
            <line x1="20" x2="220" y1="120" y2="120" stroke="var(--viz-grid)" />
            <line x1="120" x2="120" y1="20" y2="220" stroke="var(--viz-grid)" />
            {pts.map((p, i) => <circle key={i} cx={pos(p.x)} cy={pos(-p.y)} r="3.5" fill={COLORS[p.c]} opacity="0.65" />)}
            {CENTERS.map(([x, y], c) => <circle key={c} cx={pos(signal * x)} cy={pos(-signal * y)} r="6" fill={COLORS[c]} stroke="var(--viz-surface)" strokeWidth="2" />)}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem' }}>{en ? 'Probability of moving between classes' : 'Probabilidad de pasar entre clases'}</div>
          <svg viewBox="0 0 180 180" role="img" aria-label={en ? "Transition matrix for the four classes" : "Matriz de transición entre las cuatro clases"} style={{ display: 'block', width: '100%', maxWidth: 180 }}>
            {CENTERS.flatMap((_, i) => CENTERS.map((__, j) => <rect key={`${i}-${j}`} x={10 + 40 * j} y={10 + 40 * i} width="36" height="36" rx="3" fill="var(--viz-1)" opacity={r2(0.1 + 0.9 * (i === j ? 1 - eps + eps / 4 : eps / 4))} />))}
          </svg>
          <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem' }}>{en ? `Three nodes per class. Diagonal: ${num(1 - eps + eps / 4, 2)}. Off-diagonal: ${num(eps / 4, 2)}.` : `Tres nodos por clase; diagonal: ${num(1 - eps + eps / 4, 2)}; fuera de ella: ${num(eps / 4, 2)}.`}</div>
        </div>
      </div>
      <Legend items={COLORS.map((color, i) => ({ label: (en ? `class ${i + 1}` : `clase ${i + 1}`), color, kind: 'dot' as const }))} />
    </Widget>
  );
}
