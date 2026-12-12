import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Player, Readout, Widget, num, rng, useStepper } from '@/widgets/kit';
import trained from './digits-model.json';

type Frame = { probability: number; posterior: number[]; value: number };
type Overrides = Record<number, number>;
const TOTAL = trained.train_counts.reduce((a, b) => a + b, 0);

// Modelo entrenado: clase latente y píxeles Bernoulli independientes dentro de
// cada clase. El suavizado Beta(1,1) evita probabilidades exactamente 0 o 1.
const probabilities = trained.active_counts.map((row, k) =>
  row.map((count) => (count + 1) / (trained.train_counts[k] + 2)));

function trace(seed: number, overrides: Overrides): Frame[] {
  const random = rng(seed);
  let posterior = trained.train_counts.map((n) => n / TOTAL);
  const frames: Frame[] = [];
  for (let i = 0; i < 64; i++) {
    const conditional = posterior.reduce((sum, w, k) => sum + w * probabilities[k][i], 0);
    const u = random.uniform(); // un uniforme fijo por posición, incluso si el píxel se fija
    const value = overrides[i] ?? (u < conditional ? 1 : 0);
    frames.push({ probability: conditional, posterior: [...posterior], value });
    const next = posterior.map((w, k) => w * (value ? probabilities[k][i] : 1 - probabilities[k][i]));
    const normalizer = next.reduce((a, b) => a + b, 0);
    posterior = next.map((w) => w / normalizer);
  }
  return frames;
}

/** Muestreo ancestral exacto de un modelo de mezcla Bernoulli ajustado a dígitos. */
export default function AncestralDigit({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [seed, setSeed] = useState(9);
  const [overrides, setOverrides] = useState<Overrides>({});
  const player = useStepper(65, { interval: 180, startAtEnd: true });
  const frames = useMemo(() => trace(seed, overrides), [seed, overrides]);
  const step = player.step;
  const current = step < 64 ? frames[step] : null;
  const posterior = current?.posterior ?? (() => {
    const last = frames[63];
    const weights = last.posterior.map((w, k) => w * (last.value ? probabilities[k][63] : 1 - probabilities[k][63]));
    const sum = weights.reduce((a, b) => a + b, 0);
    return weights.map((w) => w / sum);
  })();
  const maxClass = posterior.indexOf(Math.max(...posterior));
  const forcedCount = Object.keys(overrides).length;

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Reproduce la generación. Pulsa un píxel ya generado para cambiarlo y observa cómo se recalcula la continuación con los mismos números aleatorios.")}
      onReset={() => { setSeed(9); setOverrides({}); player.reset(); player.setStep(64); }}
      controls={<>
        <Button onClick={() => { setSeed((s) => s + 1); setOverrides({}); player.reset(); player.setStep(64); }}>{""}{tr("Otra muestra")}{""}</Button>
        <Button onClick={() => setOverrides({})}>{""}{tr("Quitar píxeles fijados")}{""}</Button>
      </>}
      readouts={<>
        <Readout label={tr("Siguiente píxel activo")} value={current ? num(current.probability, 3) : tr("terminado")} emphasis />
        <Readout label={tr("Clase más probable dado el prefijo")} value={`${maxClass} (${num(posterior[maxClass], 3)})`} />
        <Readout label={tr("Píxeles fijados")} value={String(forcedCount)} />
      </>}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 15rem), 1fr))', gap: '1rem', alignItems: 'start', padding: '0.5rem', minWidth: 0 }}>
        <div style={{ minWidth: 0, maxWidth: '20rem', width: '100%', margin: '0 auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gap: 2 }}>
            {frames.map((frame, i) => {
              const seen = i < step;
              const isNext = i === step;
              const fixed = Object.prototype.hasOwnProperty.call(overrides, i);
              return <button key={i} type="button" disabled={!seen} onClick={() => {
                player.setPlaying(false);
                setOverrides((old) => ({ ...old, [i]: frame.value ? 0 : 1 }));
              }} aria-label={`${en ? "Pixel " : "Píxel "}${i + 1}: ${seen ? (frame.value ? tr("activo") : tr("inactivo")) : isNext ? tr("siguiente") : tr("sin generar")}${fixed ? tr(", fijado") : ''}`} title={seen ? tr("Pulsa para fijar el valor opuesto") : isNext ? tr("Siguiente píxel") : tr("Aún sin generar")} style={{
                aspectRatio: '1', minWidth: 0, padding: 0, borderRadius: 2,
                background: seen ? (frame.value ? 'var(--viz-1)' : 'var(--surface)') : 'var(--surface-2)',
                border: isNext ? '2px solid var(--viz-5)' : fixed ? '2px solid var(--viz-2)' : '1px solid var(--line-strong)',
                cursor: seen ? 'pointer' : 'default',
                fontSize: '0.65rem', fontWeight: 700,
              }}>{seen && frame.value ? '●' : ''}{fixed ? '×' : ''}{isNext ? '→' : ''}</button>;
            })}
          </div>
          <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0' }}>{en ? '● active; → next; × fixed by you. Marks can be combined.' : '● activo; → siguiente; × fijado por ti. Las marcas pueden combinarse.'}</p>
        </div>
        <div style={{ minWidth: 0 }}>
          <strong style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)' }}>{""}{tr("Probabilidad de cada clase tras el prefijo")}{""}</strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, minmax(0, 1fr))', gap: 3, alignItems: 'end', height: 100, marginTop: '0.5rem' }}>
            {posterior.map((p, k) => <div key={k} title={`${k}: ${num(p, 3)}`} style={{ height: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'end', alignItems: 'stretch' }}>
              <div style={{ height: `${Math.max(1, p * 75)}%`, background: 'var(--viz-3)', borderRadius: '2px 2px 0 0' }} />
              <span style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{k}</span>
            </div>)}
          </div>
          <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0' }}>{""}{tr("Las barras son la posterior de la clase latente. El siguiente píxel promedia sus probabilidades con esos pesos.")}{""}</p>
        </div>
      </div>
      <Player locale={locale} stepper={player} label={(s) => `${s} / 64`} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', padding: '0 0.5rem', margin: '0.5rem 0' }}>
        {"\n        "}{tr("Modelo verificable: mezcla de diez Bernoulli producto ajustada con las etiquetas de entrenamiento de load_digits, umbral > 8 y suavizado Beta(1,1). La clase se marginaliza, no se revela al generar. No es MADE: dentro de cada clase los píxeles son independientes. Las muestras son esquemáticas y pueden ser ruidosas.")}{"\n      "}</p>
    </Widget>
  );
}
