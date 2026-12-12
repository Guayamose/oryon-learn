import { useId, useState } from 'react';
import { Readout, Slider, Widget, num, r2, useNarrow } from '@/widgets/kit';

const N = 64;
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export default function ChronoTimescaleHistogram({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [power, setPower] = useState(7);
  const stripeId = useId();
  const narrow = useNarrow();
  const Tmax = 2 ** power;
  // Puntos medios de cuantiles: aproximación determinista de U[1,Tmax−1].
  const chrono = Array.from({ length: N }, (_, j) => {
    const u = 1 + (Tmax - 2) * (j + .5) / N;
    const b = Math.log(u), f = sigmoid(b);
    return 1 / (1 - f);
  });
  const standard = 1 / (1 - sigmoid(1));
  const counts = Array.from({ length: 9 }, (_, k) => ({
    min: 2 ** (k + 1), max: 2 ** (k + 2),
    chrono: chrono.filter(v => v >= 2 ** (k + 1) && v < 2 ** (k + 2)).length,
    standard: standard >= 2 ** (k + 1) && standard < 2 ** (k + 2) ? N : 0,
  }));
  const peak = Math.max(1, ...counts.flatMap(row => [row.chrono, row.standard]));
  const width = narrow ? 360 : 620, left = 32, right = width - 12, slot = (right - left) / counts.length;
  const reset = () => setPower(7);
  return <Widget layout="bottom" ariaLabel={en?"Distribution of chrono timescales":"Distribución de escalas temporales de chrono"} onReset={reset}
    hint={en?"Change maximum T and compare implicit timescales with standard forget bias 1.":"Cambia T máximo y compara las escalas implícitas con un sesgo estándar de olvido igual a 1."}
    controls={<Slider label={en?"Maximum T exponent = 2^x":"Exponente de T máximo = 2^x"} min={3} max={9} step={1} value={power} onChange={setPower} />}
    readouts={<>
      <Readout label={en?"Maximum T":"T máximo"} value={num(Tmax, 0)} /><Readout label={en?"Standard timescale":"Escala estándar"} value={num(standard, 2)} />
      <Readout label={en?"Minimum chrono timescale":"Escala chrono mínima"} value={num(Math.min(...chrono), 2)} /><Readout label={en?"Maximum chrono timescale":"Escala chrono máxima"} value={num(Math.max(...chrono), 2)} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{en ? <>Model without input or recurrence in preactivations: b𝒇=log(U), bᵢ=−b𝒇 and U uniform between 1 and maximum T−1. For a reproducible drawing we use {N} equally spaced quantiles, not a training run or observed random sample. The displayed timescale is 1/(1−σ(b𝒇)).</> : <>Modelo sin entrada ni recurrencia en las preactivaciones: b𝒇=log(U), bᵢ=−b𝒇 y U uniforme entre 1 y T máximo−1. Para que el dibujo sea reproducible usamos {N} cuantiles equiespaciados, no una ejecución de entrenamiento ni una muestra aleatoria observada. La escala mostrada es 1/(1−σ(b𝒇)).</>}</p>
    <svg viewBox={`0 0 ${width} 190`} width="100%" role="img" aria-label={en ? `Histogram of ${N} chrono quantiles and ${N} standard biases, grouped in logarithmic timescale bins.` : `Histograma de ${N} cuantiles chrono y ${N} sesgos estándar, agrupados en intervalos logarítmicos de escala.`}>
      <defs>
        <pattern id={stripeId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--ink)" strokeWidth="1.5" opacity=".7" />
        </pattern>
      </defs>
      <line x1={left} x2={right} y1="150" y2="150" stroke="var(--line)" />
      {counts.map((row, i) => {
        const x = left + i * slot, bh1 = 120 * row.standard / peak, bh2 = 120 * row.chrono / peak;
        return <g key={row.min}>
          <rect x={r2(x + slot * .1)} y={r2(150 - bh1)} width={r2(slot * .35)} height={r2(bh1)} fill="var(--viz-2)" />
          <rect x={r2(x + slot * .55)} y={r2(150 - bh2)} width={r2(slot * .35)} height={r2(bh2)} fill="var(--viz-1)" />
          <rect x={r2(x + slot * .55)} y={r2(150 - bh2)} width={r2(slot * .35)} height={r2(bh2)} fill={`url(#${stripeId})`} />
          <text x={r2(x + slot / 2)} y="168" textAnchor="middle" fill="var(--ink-2)" fontSize="10">{row.min}</text>
        </g>;
      })}
      <text x="4" y="32" fill="var(--ink-2)" fontSize="11">{peak}</text><text x="8" y="154" fill="var(--ink-2)" fontSize="11">0</text>
      <text x={left} y="187" fill="var(--ink-2)" fontSize="11">{en?"Lower bound of each interval [a, 2a)":"Límite inferior de cada intervalo [a, 2a)"}</text>
    </svg>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{en ? <>Solid left bars: bias 1 · striped right bars: chrono. Considering only the bias, σ(log U)=U/(1+U), so the approximate timescale is 1+U and lies between 2 and maximum T.</> : <>Barras izquierdas lisas: sesgo 1 · barras derechas rayadas: chrono. Al tomar solo el sesgo, σ(log U)=U/(1+U), así que la escala aproximada es 1+U y queda entre 2 y T máximo.</>}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? <>The exact decay timescale to 1/e is −1/log(f). In a real network preactivations include inputs and state, so effective timescales change through the sequence. Empirical learning curves require running the lab and are not included in this histogram.</> : <>La escala exacta de caída a 1/e es −1/log(f). En una red real las preactivaciones incluyen entradas y estado, por lo que las escalas efectivas cambian durante la secuencia. Las curvas empíricas de aprendizaje requieren ejecutar el laboratorio y no están incluidas en este histograma.</>}</p>
  </Widget>;
}
