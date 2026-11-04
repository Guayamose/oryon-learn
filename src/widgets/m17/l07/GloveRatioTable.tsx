import { useState } from 'react';
import { Readout, Segmented, Widget, num, r2, useNarrow } from '@/widgets/kit';

type Probe = 'solid' | 'gas' | 'water' | 'fashion';
// Tabla 1 de Pennington, Socher y Manning (2014), valores impresos.
const DATA: Record<Probe, { ice: number; steam: number; iceLabel: string; steamLabel: string; ratio: string }> = {
  solid: { ice: 1.9e-4, steam: 2.2e-5, iceLabel: '1,9 × 10⁻⁴', steamLabel: '2,2 × 10⁻⁵', ratio: '8,9' },
  gas: { ice: 6.6e-5, steam: 7.8e-4, iceLabel: '6,6 × 10⁻⁵', steamLabel: '7,8 × 10⁻⁴', ratio: '0,085' },
  water: { ice: 3e-3, steam: 2.2e-3, iceLabel: '3,0 × 10⁻³', steamLabel: '2,2 × 10⁻³', ratio: '1,36' },
  fashion: { ice: 1.7e-5, steam: 1.8e-5, iceLabel: '1,7 × 10⁻⁵', steamLabel: '1,8 × 10⁻⁵', ratio: '0,96' },
};

export default function GloveRatioTable() {
  const [probe, setProbe] = useState<Probe>('solid');
  const narrow = useNarrow();
  const entry = DATA[probe];
  const width = narrow ? 360 : 600, left = 76, right = width - 25;
  const x = (probability: number) => left + (Math.log10(probability) + 5) / 3 * (right - left);
  const ticks = [
    { value: 1e-5, label: '10⁻⁵' }, { value: 1e-4, label: '10⁻⁴' },
    { value: 1e-3, label: '10⁻³' }, { value: 1e-2, label: '10⁻²' },
  ];
  const points = [
    { label: 'ice', value: entry.ice, color: 'var(--viz-1)', y: 35 },
    { label: 'steam', value: entry.steam, color: 'var(--viz-2)', y: 75 },
  ];

  return <Widget layout="bottom" ariaLabel="Cocientes de coocurrencia entre ice y steam" onReset={() => setProbe('solid')}
    hint="Selecciona una palabra sonda y compara sus probabilidades de contexto y sus cocientes."
    controls={<Segmented<Probe> label="Palabra sonda k" value={probe} onChange={setProbe} options={[
      { value: 'solid', label: 'solid' }, { value: 'gas', label: 'gas' },
      { value: 'water', label: 'water' }, { value: 'fashion', label: 'fashion' },
    ]} />}
    readouts={<>
      <Readout label="P(k | ice), publicado" value={entry.iceLabel} />
      <Readout label="P(k | steam), publicado" value={entry.steamLabel} />
      <Readout label="Cociente publicado" value={entry.ratio} />
      <Readout label="División de valores impresos" value={num(entry.ice / entry.steam, 4)} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Comparación para la sonda <strong>{probe}</strong>. La tabla original solo aporta esta pareja de palabras centrales, ice y steam; procede de un corpus de 6000 millones de tokens.</p>
    <svg viewBox={`0 0 ${width} 140`} width="100%" role="img" aria-label={`Probabilidad impresa de ${probe} dado ice: ${entry.iceLabel}; dado steam: ${entry.steamLabel}. El eje de probabilidades es logarítmico.`}>
      {ticks.map(tick => <g key={tick.label}>
        <line x1={r2(x(tick.value))} x2={r2(x(tick.value))} y1="15" y2="99" stroke="var(--line)" />
        <text x={r2(x(tick.value))} y="118" fill="var(--ink-2)" fontSize="11" textAnchor="middle">{tick.label}</text>
      </g>)}
      {points.map(point => <g key={point.label}>
        <text x={left - 10} y={point.y + 4} fill="var(--ink)" fontSize="12" textAnchor="end">{point.label}</text>
        <line x1={left} x2={right} y1={point.y} y2={point.y} stroke="var(--line)" />
        <circle cx={r2(x(point.value))} cy={point.y} r="7" fill={point.color} />
      </g>)}
      <text x={left} y="137" fill="var(--ink-2)" fontSize="11">Probabilidad condicional, escala logarítmica</text>
    </svg>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>El cociente publicado es {entry.ratio}; dividir las dos probabilidades tal como están impresas da aproximadamente {num(entry.ice / entry.steam, 4)}. Las cifras aparecen redondeadas por separado; las probabilidades impresas no permiten recuperar con exactitud el cociente original.</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>Fuente: <a href="https://aclanthology.org/D14-1162.pdf">Pennington, Socher y Manning, GloVe, tabla 1</a>. Todos los denominadores publicados aquí son positivos. Estos valores describen ese corpus, no una garantía general sobre el significado de las palabras.</p>
  </Widget>;
}
