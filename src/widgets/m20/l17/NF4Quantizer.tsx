import { useState } from 'react';
import { Legend, Segmented, Slider, Widget, num, useNarrow } from '@/widgets/kit';
import weights from './nf4-weights.json';
import { FP4, INT4, NF4, quantize } from './nf4Math';

const series = [{ label: 'NF4', levels: NF4, color: 'var(--viz-1)' },
  { label: 'INT4', levels: INT4, color: 'var(--viz-2)' },
  { label: 'FP4', levels: FP4, color: 'var(--viz-3)' }];
const xAt = (x: number) => 20 + (x + 1) * 280;

function Histogram({ values }: { values: number[] }) {
  const narrow = useNarrow();
  const bins = Array.from({ length: 24 }, () => 0);
  values.forEach(x => bins[Math.min(23, Math.max(0, Math.floor((x + 1) * 12)))]++);
  const max = Math.max(1, ...bins);
  return <svg viewBox="0 0 600 185" width="100%" style={{ flex: '1 1 0', minWidth: 0 }} role="img" aria-label="Histograma de pesos dividido por el máximo absoluto del bloque">
    <line x1="20" y1="150" x2="580" y2="150" stroke="var(--viz-axis)" />
    {bins.map((n, i) => <rect key={i} x={20 + i * 560 / bins.length + 1} y={150 - 130 * n / max}
      width={560 / bins.length - 2} height={130 * n / max} fill="var(--ink-3)" opacity="0.7" />)}
    {[-1, 0, 1].map(x => <text key={x} x={xAt(x)} y="177" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow ? 26 : 14}>{x}</text>)}
  </svg>;
}

function LevelRow({ label, levels, color, selected }: { label: string; levels: number[]; color: string; selected?: number }) {
  return <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', margin: '.2rem 0' }}>
    <span style={{ width: '3.5rem', flexShrink: 0, color, fontSize: 'var(--text-sm)' }}>{label}</span>
    <svg viewBox="0 0 600 22" width="100%" style={{ flex: '1 1 0', minWidth: 0 }} aria-label={`Niveles de ${label}`} role="img">
      <line x1="20" y1="11" x2="580" y2="11" stroke="var(--viz-axis)" />
      {levels.map((x, i) => <line key={i} x1={xAt(x)} x2={xAt(x)} y1={i === selected ? 0 : 3} y2={i === selected ? 22 : 19} stroke={color} strokeWidth={i === selected ? 5 : 3} />)}
    </svg>
  </div>;
}

export default function NF4Quantizer() {
  const [sizeText, setSize] = useState('64'), [block, setBlock] = useState(0), [outlier, setOutlier] = useState(1);
  const [format, setFormat] = useState('NF4'), [level, setLevel] = useState(0);
  const size = Number(sizeText);
  const nblocks = weights.values.length / size, selected = Math.min(block, nblocks - 1);
  const values = weights.values.slice(selected * size, (selected + 1) * size);
  let extreme = 0;
  values.forEach((v, i) => { if (Math.abs(v) > Math.abs(values[extreme])) extreme = i; });
  values[extreme] *= outlier;
  const results = series.map(s => ({ ...s, ...quantize(values, s.levels) }));
  const chosen = results.find(s => s.label === format)!;
  const positions = chosen.indexes.flatMap((index, i) => index === level ? [i] : []);
  const levelMse = positions.length ? positions.reduce((sum, i) => sum + (values[i] - chosen.reconstructed[i]) ** 2, 0) / positions.length : null;
  return <Widget layout="bottom" hint="Cambia el bloque y amplifica su valor de mayor magnitud. Compara errores y niveles." onReset={() => { setSize('64'); setBlock(0); setOutlier(1); setFormat('NF4'); setLevel(0); }}
    controls={<><Segmented label="Tamaño de bloque" value={sizeText} onChange={n => { setSize(n); setBlock(0); }} options={['32', '64', '128', '256'].map(n => ({ value: n, label: n }))} />
      <Slider label="Bloque, desde cero" value={selected} min={0} max={nblocks - 1} step={1} onChange={setBlock} />
      <Slider label="Multiplicador del valor extremo" value={outlier} min={1} max={8} step={0.5} onChange={setOutlier} />
      <Segmented label="Inspeccionar nivel" value={format} onChange={v => { setFormat(v); setLevel(0); }} options={series.map(s => ({ value: s.label, label: s.label }))} />
      <Slider label="Índice del nivel" value={level} min={0} max={chosen.levels.length - 1} step={1} onChange={setLevel} /></>}
    readouts={<><div><span>Máximo absoluto</span><br/><strong>{num(results[0].scale, 5)}</strong></div>
      {results.map(s => <div key={s.label}><span>{s.label}, MSE</span><br/><strong>{s.mse.toExponential(3)}</strong></div>)}</>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>El histograma divide el bloque por su máximo absoluto. Las marcas muestran los valores disponibles en cada formato; el MSE se calcula en las unidades originales.</p>
    <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center' }}><span aria-hidden="true" style={{ width: '3.5rem', flexShrink: 0 }} /><Histogram values={results[0].normalized} /></div>
    {series.map(s => <LevelRow key={s.label} {...s} selected={s.label === format ? level : undefined} />)}
    <Legend items={series.map(s => ({ label: s.label, color: s.color }))} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Nivel {format} {level}: {num(chosen.levels[level], 4)} normalizado. Tiene {positions.length} pesos asignados; su MSE {levelMse === null ? 'no está definido porque no hay asignaciones' : `es ${levelMse.toExponential(3)}`}.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>Peso real: {weights.model}, revisión {weights.revision.slice(0, 12)}, tensor q de la primera capa, bloque {selected}. El control sustituye solo el valor de mayor magnitud por ese valor multiplicado por {num(outlier, 1)}. Los 512 valores originales son los primeros contiguos del tensor; su SHA-256 BF16 está registrado en el laboratorio.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>NF4 tiene 16 niveles y cero exacto; INT4 y FP4 tienen 15 valores distintos porque sus códigos incluyen dos ceros. Cada formato usa el vecino más próximo; el empate se resuelve hacia el nivel menor. Ninguno garantiza menor MSE para todos los bloques.</p>
  </Widget>;
}
