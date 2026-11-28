import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, LineChart, Player, useStepper, num, r2 } from '@/widgets/kit';

type Pattern = 'doble' | 'lineal' | 'unidad';

/** Visualiza el campo receptivo exacto de convoluciones causales de núcleo dos. */
export default function DilationReceptiveField({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [pattern, setPattern] = useState<Pattern>('doble');
  const [levels, setLevels] = useState(10);
  const [blocks, setBlocks] = useState(3);
  const dilations = useMemo(() => Array.from({ length: blocks * levels }, (_, i) => {
    const level = i % levels;
    return pattern === 'doble' ? 2 ** level : pattern === 'lineal' ? level + 1 : 1;
  }), [pattern, levels, blocks]);
  const lengths = useMemo(() => dilations.reduce<number[]>((a, d) => [...a, a[a.length - 1] + d], [1]), [dilations]);
  const stepper = useStepper(dilations.length + 1, { interval: 350, startAtEnd: true });
  const step = Math.min(stepper.step, dilations.length);
  const length = lengths[step];
  const previousLength = step ? lengths[step - 1] : 1;
  const dilation = step ? dilations[step - 1] : 0;
  const full = lengths[lengths.length - 1];
  // Coordenadas de celdas: cada intervalo dibuja exactamente esa cantidad de muestras.
  const left = 24;
  const available = 352;
  const scale = available / length;
  const width = (n: number) => r2(n * scale);
  const shiftedLeft = r2(left + (length - dilation - previousLength) * scale);
  const previousLeft = r2(left + (length - previousLength) * scale);
  const resetTimeline = () => { stepper.setPlaying(false); stepper.setStep(0); };
  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Reproduce la pila, cambia las dilataciones y compara cuántas muestras de historia cubre cada patrón.")}
      onReset={() => { setPattern('doble'); setLevels(10); setBlocks(3); stepper.setPlaying(false); stepper.setStep(30); }}
      controls={
        <>
          <Segmented label={tr("Dilataciones por bloque")} value={pattern} onChange={(v) => { setPattern(v); resetTimeline(); }} options={[
            { value: 'doble', label: '1, 2, 4, ...' },
            { value: 'lineal', label: '1, 2, 3, ...' },
            { value: 'unidad', label: tr("Solo 1") },
          ]} />
          <Slider label={tr("Capas por bloque")} min={1} max={10} step={1} value={levels} onChange={(v) => { setLevels(v); resetTimeline(); }} />
          <Slider label={tr("Bloques")} min={1} max={3} step={1} value={blocks} onChange={(v) => { setBlocks(v); resetTimeline(); }} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Capa")} value={`${step} / ${dilations.length}`} />
          <Readout label={tr("Dilatación de esta capa")} value={step ? String(dilation) : tr("sin capa")} />
          <Readout label={tr("Muestras en el campo")} value={String(length)} emphasis />
          <Readout label={tr("Historia a 16 kHz")} value={`${num((length - 1) / 16, 2)} ms`} />
        </>
      }
    >
      <Legend items={[
        { label: tr("Camino sin desplazar"), color: 'var(--viz-1)', kind: 'area' },
        { label: tr("Camino desplazado"), color: 'var(--viz-2)', kind: 'area' },
      ]} />
      <svg viewBox="0 0 400 155" role="img" aria-label={tr("Dos intervalos de muestras pasadas y su unión")} style={{ width: '100%', display: 'block', maxHeight: 200 }}>
        <text x="24" y="19" fontSize="11" fill="var(--ink-2)">{""}{tr("Historia de la capa anterior")}{""}</text>
        <rect x={previousLeft} y="27" width={width(previousLength)} height="20" fill="var(--viz-1)" fillOpacity="0.6" />
        {step > 0 && <>
          <text x="24" y="69" fontSize="11" fill="var(--ink-2)">{""}{tr("La misma historia desplazada hacia el pasado")}{""}</text>
          <rect x={shiftedLeft} y="77" width={width(previousLength)} height="20" fill="var(--viz-2)" fillOpacity="0.6" />
        </>}
        <line x1="24" x2="376" y1="113" y2="113" stroke="var(--ink-2)" />
        <text x="24" y="132" fontSize="11" fill="var(--ink-2)">{`t − ${length - 1}`}</text>
        <text x="376" y="132" textAnchor="end" fontSize="11" fill="var(--ink-2)">t</text>
      </svg>
      <Player locale={locale} stepper={stepper} label={(n) => `${n}/${dilations.length}`} />
      <div style={{ marginTop: '0.9rem' }}>
        <LineChart series={[{ name: tr("Campo receptivo"), points: lengths.map((n, i) => [i, n] as [number, number]), color: 'var(--viz-1)' }]}
          x={{ label: tr("Capas"), domain: [0, dilations.length] }} y={{ label: tr("Muestras"), domain: [0, Math.max(2, full)] }} marker={step} height={220} hover={false} />
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
        {"\n        "}{tr("Cada capa usa las posiciones t y t − dilatación de la capa anterior. Sin saltos de muestreo, el campo aumenta en la dilatación. En estos patrones los intervalos se solapan o son contiguos, así que no quedan huecos. La historia mide la separación entre la primera y la última muestra; a 16 kHz son 1/16 ms por separación.")}{"\n      "}</p>
    </Widget>
  );
}
