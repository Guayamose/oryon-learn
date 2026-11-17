import { useState } from 'react';
import { Widget, Select, Readout, LineChart, num } from '@/widgets/kit';
import recorded from './hopper_curves.json';

type Case = keyof typeof recorded;
const labels: Record<Case, string> = { ddpg: 'DDPG', td3: 'TD3', no_min: 'TD3 sin mínimo', no_delay: 'TD3 sin retraso', no_smoothing: 'TD3 sin suavizado' };

/** Diagnóstico de una ejecución corta real: Q inicial y retorno descontado de dos episodios. */
export default function HopperGap() {
  const [mode, setMode] = useState<Case>('td3');
  const rows = recorded[mode];
  const last = rows[rows.length - 1];
  return (
    <Widget hint="Compara condiciones y la distancia entre Q inicial y el retorno observado. Es una sola semilla corta."
      onReset={() => setMode('td3')}
      controls={<Select label="Condición" value={mode} onChange={setMode} options={(Object.keys(labels) as Case[]).map(k => ({ value: k, label: labels[k] }))} />}
      readouts={<><Readout label="Diferencia final Q − retorno" value={num(last.q - last.observed, 2)} />
        <Readout label="Episodios por punto" value="2" /><Readout label="Truncados en último punto" value={String(last.truncated)} /></>}>
      <LineChart series={[
        { name: 'Crítico al inicio', points: rows.map(r => [r.step, r.q] as [number, number]), color: 'var(--viz-1)' },
        { name: 'Retorno descontado observado', points: rows.map(r => [r.step, r.observed] as [number, number]), color: 'var(--viz-2)' },
      ]} x={{ label: 'transiciones', domain: [256, 1024] }} y={{ label: 'valor o retorno' }} height={260} />
    </Widget>
  );
}
