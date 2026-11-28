import { useState } from 'react';
import { Select, Widget, pct, useNarrow } from '@/widgets/kit';
import type { ScalingRow } from './ScalingCurves';
import rows from './scaling_all.json';

const conditions = [
  ['id', 'En distribución'], ['position', 'Posición'], ['light', 'Iluminación'],
  ['object', 'Objeto'], ['push', 'Impulso'],
] as const;
const names: Record<string, string> = { bc: 'BC', act: 'ACT', diffusion: 'Difusión' };
const conditionsEn: Record<string, string> = {id:'In distribution',position:'Position',light:'Lighting',object:'Object',push:'Impulse'};
const namesEn: Record<string, string> = { bc: 'BC', act: 'ACT', diffusion: 'Diffusion' };
const families = ['bc', 'act', 'diffusion'].filter(family => rows.some(row => row.policy === family));
const data: ScalingRow[] = rows;

/** Tabla por condición basada en los mismos despliegues que la curva. */
export default function ScalingConditionTable({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [size, setSize] = useState('10');
  const narrow = useNarrow();
  const padding = narrow ? '0.25rem' : '0.5rem';
  return <Widget layout="bottom" hint={en ? 'Each cell shows the mean and successes over 100 scenes for seeds 0 and 1, in that order. Per-network intervals are in the curve.' : 'Cada celda muestra la media y los aciertos sobre 100 escenas de las semillas 0 y 1, en ese orden. Los intervalos por red están en la curva.'} onReset={() => setSize('10')}
    controls={<Select label={en ? 'Demonstrations for table' : 'Demostraciones para la tabla'} value={size} onChange={setSize}
      options={[10, 25, 50, 100, 200].map(n => ({ value: String(n), label: String(n) }))} />}>
    <table style={{ display: 'table', tableLayout: 'fixed', width: '100%', borderCollapse: 'collapse', fontSize: narrow ? '0.75rem' : '0.8rem' }}>
      <colgroup><col style={{ width: narrow ? '30%' : undefined }} />
        {families.map(family => <col key={family} />)}</colgroup>
      <thead><tr><th scope="col" style={{ textAlign: 'left', padding }}>{en ? 'Condition' : 'Condición'}</th>
        {families.map(family => <th key={family} scope="col" style={{ textAlign: 'left', padding }}>{(en ? namesEn : names)[family]}</th>)}</tr></thead>
      <tbody>{conditions.map(([condition, label]) => <tr key={condition}>
        <th scope="row" style={{ textAlign: 'left', padding, borderTop: '1px solid var(--viz-grid)', overflowWrap: 'normal' }}>{en ? conditionsEn[condition] : label}</th>
        {families.map(family => {
          const row = data.find(item => item.policy === family && item.condition === condition && item.n === Number(size));
          return <td key={family} style={{ padding, borderTop: '1px solid var(--viz-grid)', verticalAlign: 'top' }}>
            {row ? <>{pct(row.mean)}<br /><small>{narrow ? row.per_seed.map((rate, i) => <span key={i} style={{ display: 'block' }}>{Math.round(rate * 100)}/100</span>) : row.per_seed.map(rate => `${Math.round(rate * 100)}/100`).join(' · ')}</small></> : (en ? 'Pending' : 'Pendiente')}
          </td>;
        })}
      </tr>)}</tbody>
    </table>
  </Widget>;
}
