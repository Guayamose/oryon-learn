import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num, r2 } from '@/widgets/kit';
import data from './losses.json';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

// Pérdidas de la ejecución corta del laboratorio (Pythia 14M, r=4, alfa=8, AdamW 2e-3, 8 lotes nuevos).
export default function LossComparison({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [step, setStep] = useState(8);
  const a = data.own_losses, b = data.peft_losses, base = data.base_losses;
  const min = Math.min(...a, ...b, ...base) - 0.1, max = Math.max(...a, ...b, ...base) + 0.1;
  const x = (i: number) => 56 + (i / (a.length - 1)) * 380;
  const y = (v: number) => 220 - ((v - min) / (max - min)) * 170;
  const points = (values: number[]) => values.map((v, i) => `${r2(x(i))},${r2(y(v))}`).join(' ');
  const maxGap = Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  return (
    <Widget
      locale={locale}
      hint={english ? 'Move the step: recorded losses match numerically, and neither implementation clearly improves on the base model in 8 steps.' : 'Mueve el paso: las pérdidas registradas coinciden numéricamente, y en 8 pasos ninguna implementación mejora de forma clara al modelo base.'}
      onReset={() => setStep(8)}
      controls={<Slider label={english ? 'Step' : 'Paso'} min={1} max={a.length} step={1} value={step} onChange={setStep} />}
      readouts={
        <>
          <Readout label={english ? 'Custom LoRA' : 'LoRA propio'} value={num(a[step - 1], 5)} color="var(--viz-1)" emphasis />
          <Readout label="PEFT" value={num(b[step - 1], 5)} color="var(--viz-2)" />
          <Readout label={english ? 'Custom minus PEFT' : 'Propio menos PEFT'} value={num(a[step - 1] - b[step - 1], 6)} />
          <Readout label={english ? 'Custom minus base' : 'Propio menos base'} value={num(a[step - 1] - base[step - 1], 3)} />
          <Readout label={english ? 'Max |custom − PEFT|' : 'Máx. |propio − PEFT|'} value={num(maxGap, 6)} />
        </>
      }
    >
      <svg viewBox="0 0 470 262" role="img" aria-label={english ? 'Base, custom LoRA, and PEFT losses over eight batches' : 'Pérdidas del modelo base, LoRA propio y PEFT en ocho lotes'} style={{ width: '100%', maxHeight: 320 }}>
        <line x1="56" y1="220" x2="436" y2="220" stroke="var(--ink-3)" />
        <line x1="56" y1="40" x2="56" y2="220" stroke="var(--ink-3)" />
        <line x1={r2(x(step - 1))} y1="40" x2={r2(x(step - 1))} y2="220" stroke="var(--ink-3)" strokeDasharray="2 4" />
        <polyline points={points(base)} fill="none" stroke="var(--ink-3)" strokeWidth="2" strokeDasharray="2 3" />
        <polyline points={points(a)} fill="none" stroke="var(--viz-1)" strokeWidth="5" strokeLinecap="round" />
        <polyline points={points(b)} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="6 4" />
        <circle cx={r2(x(step - 1))} cy={r2(y(a[step - 1]))} r="6" fill="var(--viz-1)" stroke="var(--bg)" strokeWidth="2" />
        <text x="56" y="28" fill="var(--ink-2)" fontSize="12">{english ? 'Training loss (nats per token)' : 'Pérdida de entrenamiento (nats por token)'}</text>
        <text x="48" y="44" textAnchor="end" fill="var(--ink-2)" fontSize="12">{num(max, 2)}</text>
        <text x="48" y="224" textAnchor="end" fill="var(--ink-2)" fontSize="12">{num(min, 2)}</text>
        {a.map((_, i) => (
          <text key={i} x={r2(x(i))} y="238" textAnchor="middle" fill="var(--ink-2)" fontSize="12">{i + 1}</text>
        ))}
        <text x="246" y="257" textAnchor="middle" fill="var(--ink-2)" fontSize="12">{english ? 'Step (new batch each time)' : 'Paso (lote nuevo en cada uno)'}</text>
      </svg>
      <Legend
        items={[
          { label: english ? 'Custom LoRA' : 'LoRA propio', color: 'var(--viz-1)' },
          { label: english ? 'PEFT (dashed, on top)' : 'PEFT (discontinua, encima)', color: 'var(--viz-2)', kind: 'dash' },
          { label: english ? 'Unadapted base model' : 'Modelo base sin adaptar', color: 'var(--ink-3)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
