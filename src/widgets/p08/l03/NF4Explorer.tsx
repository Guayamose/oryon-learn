import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num, r2 } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import input from './weights.json';

type Row = { block: number; histogram: number[]; mse_nf4: number; mse_uniform: number; entropy_nf4: number; entropy_uniform: number };
type Data = { bins: number[]; nf4: number[]; uniform: number[]; rows: Row[]; shape: number[] };
type Levels = 'nf4' | 'uniform' | 'both';
const data = input as Data;

export default function NF4Explorer({ locale: localeOverride }: { locale?: Locale }) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [blockIndex, setBlockIndex] = useState(1);
  const [levels, setLevels] = useState<Levels>('both');
  const row = data.rows[blockIndex];
  const max = Math.max(...row.histogram);
  const px = (v: number) => 50 + (v + 1) * 190;
  const py = (v: number) => 226 - (v / max) * 174;
  const bars = row.histogram.map((v, i) => ({ x: px(data.bins[i]), w: px(data.bins[i + 1]) - px(data.bins[i]), y: py(v) }));
  const blocks = (data.shape[0] * data.shape[1]) / row.block;
  const legend: { label: string; color: string; kind: 'area' | 'line' | 'dash' }[] = [{ label: english ? 'Weights / block maximum' : 'Pesos / máximo del bloque', color: 'var(--viz-1)', kind: 'area' }];
  if (levels !== 'uniform') legend.push({ label: english ? 'NF4 levels' : 'Niveles NF4', color: 'var(--viz-5)', kind: 'line' });
  if (levels !== 'nf4') legend.push({ label: english ? '16-level uniform grid' : 'Rejilla uniforme de 16 niveles', color: 'var(--viz-2)', kind: 'dash' });
  return (
    <Widget
      locale={locale}
      hint={english ? 'Increase the block size: each block maximum moves away from the central mass, normalized weights concentrate near 0, and the uniform grid wastes its outer levels.' : 'Agranda el bloque: el máximo de cada bloque se aleja de la masa central, los pesos normalizados se concentran cerca de 0 y la rejilla uniforme desperdicia sus niveles exteriores.'}
      onReset={() => { setBlockIndex(1); setLevels('both'); }}
      controls={<>
        <Slider label={english ? 'Block size B' : 'Tamaño de bloque B'} min={0} max={data.rows.length - 1} step={1} value={blockIndex} onChange={setBlockIndex} format={(v) => String(data.rows[v].block)} />
        <Segmented label={english ? 'Displayed levels' : 'Niveles mostrados'} value={levels} onChange={setLevels} options={[{ value: 'both', label: english ? 'Both' : 'Ambos' }, { value: 'nf4', label: 'NF4' }, { value: 'uniform', label: english ? 'Uniform' : 'Uniforme' }]} />
      </>}
      readouts={<>
        <Readout label={english ? 'NF4 MSE (×10⁻⁵)' : 'ECM NF4 (×10⁻⁵)'} value={num(row.mse_nf4 * 1e5, 3)} emphasis />
        <Readout label={english ? 'Uniform MSE (×10⁻⁵)' : 'ECM uniforme (×10⁻⁵)'} value={num(row.mse_uniform * 1e5, 3)} />
        <Readout label={english ? 'Uniform / NF4' : 'Uniforme / NF4'} value={num(row.mse_uniform / row.mse_nf4, 2)} />
        <Readout label={english ? 'NF4 / uniform entropy (bits)' : 'Entropía NF4 / unif. (bits)'} value={`${num(row.entropy_nf4, 2)} / ${num(row.entropy_uniform, 2)}`} />
        <Readout label={english ? 'Blocks (exact ±1)' : 'Bloques (±1 exactos)'} value={String(blocks)} />
      </>}
    >
      <svg viewBox="0 0 480 276" role="img" aria-label={english ? 'Histogram of block-normalized weights with NF4 and uniform grid levels' : 'Histograma de pesos normalizados por bloque con los niveles de NF4 y de la rejilla uniforme'} style={{ width: '100%', maxHeight: 300 }}>
        <line x1="50" x2="430" y1="226" y2="226" stroke="var(--ink-2)" />
        {bars.map((b, i) => <rect key={i} x={r2(b.x)} width={r2(b.w)} y={r2(b.y)} height={r2(226 - b.y)} fill="var(--viz-1)" opacity="0.35" />)}
        {levels !== 'uniform' && data.nf4.map((v, i) => <line key={`n${i}`} x1={r2(px(v))} x2={r2(px(v))} y1="42" y2="226" stroke="var(--viz-5)" strokeWidth="1.5" />)}
        {levels !== 'nf4' && data.uniform.map((v, i) => <line key={`u${i}`} x1={r2(px(v))} x2={r2(px(v))} y1="42" y2="226" stroke="var(--viz-2)" strokeDasharray="4 3" strokeWidth="1.5" />)}
        <text x="50" y="26" fill="var(--ink-2)" fontSize="15">{english ? 'Weights per interval (maximum ' : 'Pesos por intervalo (máximo '}{max})</text>
        <text x="50" y="248" fill="var(--ink-2)" fontSize="15" textAnchor="middle">−1</text>
        <text x="240" y="248" fill="var(--ink-2)" fontSize="15" textAnchor="middle">0</text>
        <text x="430" y="248" fill="var(--ink-2)" fontSize="15" textAnchor="middle">1</text>
        <text x="240" y="267" fill="var(--ink-2)" fontSize="15" textAnchor="middle">{english ? 'weight / block absolute maximum' : 'peso / máximo absoluto de su bloque'}</text>
      </svg>
      <Legend items={legend} />
    </Widget>
  );
}
