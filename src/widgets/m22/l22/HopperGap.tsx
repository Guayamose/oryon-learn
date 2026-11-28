import { useState } from 'react';
import { Widget, Select, Readout, LineChart, num } from '@/widgets/kit';
import recorded from './hopper_curves.json';

type Case = keyof typeof recorded;
const labels: Record<Case, string> = { ddpg: 'DDPG', td3: 'TD3', no_min: 'TD3 sin mínimo', no_delay: 'TD3 sin retraso', no_smoothing: 'TD3 sin suavizado' };

/** Diagnóstico de una ejecución corta real: Q inicial y retorno descontado de dos episodios. */
export default function HopperGap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const englishLabels: Record<Case, string> = { ddpg: 'DDPG', td3: 'TD3', no_min: 'TD3 without minimum', no_delay: 'TD3 without delay', no_smoothing: 'TD3 without smoothing' };
  const [mode, setMode] = useState<Case>('td3');
  const rows = recorded[mode];
  const last = rows[rows.length - 1];
  return (
    <Widget locale={locale} hint={english ? 'Compare conditions and the gap between initial Q and observed return. This is one short seed.' : 'Compara condiciones y la distancia entre Q inicial y el retorno observado. Es una sola semilla corta.'}
      onReset={() => setMode('td3')}
      controls={<Select label={english ? 'Condition' : 'Condición'} value={mode} onChange={setMode} options={(Object.keys(labels) as Case[]).map(k => ({ value: k, label: english ? englishLabels[k] : labels[k] }))} />}
      readouts={<><Readout label={english ? 'Final Q − return gap' : 'Diferencia final Q − retorno'} value={num(last.q - last.observed, 2)} />
        <Readout label={english ? 'Episodes per point' : 'Episodios por punto'} value="2" /><Readout label={english ? 'Truncated at last point' : 'Truncados en último punto'} value={String(last.truncated)} /></>}>
      <LineChart series={[
        { name: english ? 'Critic at start' : 'Crítico al inicio', points: rows.map(r => [r.step, r.q] as [number, number]), color: 'var(--viz-1)' },
        { name: english ? 'Observed discounted return' : 'Retorno descontado observado', points: rows.map(r => [r.step, r.observed] as [number, number]), color: 'var(--viz-2)' },
      ]} x={{ label: english ? 'transitions' : 'transiciones', domain: [256, 1024] }} y={{ label: english ? 'value or return' : 'valor o retorno' }} height={260} />
    </Widget>
  );
}
