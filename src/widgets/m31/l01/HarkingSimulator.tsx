import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Button, rng, pct, num, r2 } from '@/widgets/kit';

const PROJECTS = 2048;
const MAX_K = 30;
const CRITICAL = 1.959963984540054;

/** Selección bajo nulo: reutilizar datos frente a confirmar en una muestra independiente. */
export default function HarkingSimulator({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [k, setK] = useState(10);
  const [n, setN] = useState(40);
  const [seed, setSeed] = useState(31);
  const sample = useMemo(() => {
    const random = rng(seed);
    return Array.from({ length: PROJECTS }, () => ({
      exploratory: Array.from({ length: MAX_K }, () => random.normal()),
      reserved: random.normal(),
    }));
  }, [seed]);
  const result = useMemo(() => {
    let reused = 0, heldout = 0, selectedMagnitude = 0;
    sample.forEach(row => {
      let best = 0;
      for (let i = 0; i < k; i++) if (Math.abs(row.exploratory[i]) > best) best = Math.abs(row.exploratory[i]);
      if (best > CRITICAL) reused++;
      if (Math.abs(row.reserved) > CRITICAL) heldout++;
      selectedMagnitude += best;
    });
    return { reused: reused / PROJECTS, heldout: heldout / PROJECTS, meanEffect: selectedMagnitude / PROJECTS / Math.sqrt(n) };
  }, [sample, k, n]);
  const theoretical = 1 - 0.95 ** k;
  return <Widget locale={locale} layout="bottom" hint={tr("Aumenta k y compara la selección con un test independiente. Cambia n: la escala del efecto cambia, pero no la tasa nominal bajo este modelo.")}
    onReset={() => { setK(10); setN(40); setSeed(31); }}
    controls={<><Slider label={tr("Análisis explorados k")} value={k} min={1} max={30} step={1} onChange={setK} />
      <Slider label={tr("Observaciones por análisis n")} value={n} min={10} max={200} step={10} onChange={setN} />
      <Button onClick={() => setSeed(seed + 1)}>{""}{tr("Nuevos proyectos")}{""}</Button></>}
    readouts={<><Readout label={tr("Reutilizando datos")} value={pct(result.reused)} /><Readout label={tr("Con reserva")} value={pct(result.heldout)} />
      <Readout label={tr("Teoría al reutilizar")} value={pct(theoretical)} /><Readout label={tr("Media del efecto absoluto elegido")} value={num(result.meanEffect, 3)} /></>}>
    <div role="img" aria-label={`${en ? "Same data " : "Mismos datos "}${pct(result.reused)}${en ? ", holdout " : ", reserva "}${pct(result.heldout)}${en ? "; scale from 0 to 100 percent" : "; escala de 0 a 100 por ciento"}`}>
      {[{ label: tr("Mismos datos"), value: result.reused }, { label: tr("Reserva"), value: result.heldout }].map(row =>
        <div key={row.label} style={{ marginBottom: '0.8rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', color: 'var(--ink)' }}><span>{row.label}</span><strong>{pct(row.value)}</strong></div>
          <div style={{ height: '1rem', marginTop: '0.25rem', background: 'var(--surface-2)', borderRadius: 'var(--r-xs)' }}>
            <div style={{ height: '100%', width: `${r2(100 * row.value)}%`, background: 'var(--viz-1)', borderRadius: 'var(--r-xs)' }} />
          </div>
        </div>)}
      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-2)', fontSize: '0.8rem' }}><span>0 %</span><span>100 %</span></div>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.85rem' }}>{""}{tr("Modelo:")}{" "}{PROJECTS} {" "}{tr("proyectos, efectos verdaderos nulos, análisis independientes y normal estándar con varianza conocida. Se elige el mayor valor absoluto y se prueba siempre una vez en la reserva; el umbral bilateral es 5 %.")}{""}</p>
  </Widget>;
}
