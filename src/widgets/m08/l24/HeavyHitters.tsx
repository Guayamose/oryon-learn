import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, ControlGroup, Readout, Callout, RichText, Legend, Player, useStepper, num } from '@/widgets/kit';
import { letterStream, runHeavyHitters, type HHMode } from './lib';

/*
  Interactivo de m08-l24: elementos frecuentes con k contadores.
  Pregunta: ¿cómo puede bastar un puñado de contadores para no perder ningún elemento que aparezca más de n/(k+1) veces?
  Un stream de 40 letras sesgado; Misra-Gries (decrementa todos cuando llega un extraño y no hay sitio) o Space-Saving
  (el extraño sustituye al mínimo y hereda su cuenta + 1). A la derecha, la tabla de frecuencias reales frente a las
  estimaciones con su intervalo garantizado.
*/

const LEN = 40;
const STREAM = letterStream(LEN, 17);
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
const MODES: { value: HHMode; label: string }[] = [
  { value: 'mg', label: 'Misra-Gries' },
  { value: 'ss', label: 'Space-Saving' },
];

export default function HeavyHitters({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [k, setK] = useState(3);
  const [mode, setMode] = useState<HHMode>('mg');
  const stepper = useStepper(LEN + 1, { interval: 700, startAtEnd: true });
  const t = stepper.step;

  const steps = useMemo(() => runHeavyHitters(STREAM, k, mode), [k, mode]);
  const st = steps[t];
  const truth = useMemo(() => {
    const c: Record<string, number> = {};
    for (const L of LETTERS) c[L] = 0;
    for (let i = 0; i < t; i++) c[STREAM[i]]++;
    return c;
  }, [t]);

  // Misra-Gries con k contadores garantiza f > n/(k+1); Space-Saving con k contadores, f > n/k
  const thr = mode === 'mg' ? t / (k + 1) : t / k;
  const thrTex = mode === 'mg' ? 'n/(k+1)' : 'n/k';
  const maxCount = Math.max(1, ...LETTERS.map((L) => truth[L]), ...st.counters.map((c) => c.count));
  const estOf = (L: string) => st.counters.find((c) => c.item === L);
  // cota del error de este instante: Misra-Gries, decrementos d; Space-Saving, mínimo contador si la tabla está llena
  const ssMin = st.counters.length < k ? 0 : Math.min(...st.counters.map((c) => c.count));
  const errBound = mode === 'mg' ? st.dec : ssMin;
  const mustHave = LETTERS.filter((L) => truth[L] > thr);
  const missing = mustHave.filter((L) => !estOf(L));

  const eventText = (() => {
    if (en) {
      if (st.event === 'start') return 'Empty stream. Press play or advance step by step.';
      const x = `“${st.item}”`;
      if (st.event === 'inc') return `${x} arrives with an existing counter: increment it.`;
      if (st.event === 'new') return `${x} arrives and a counter is free: assign it with count 1.`;
      if (st.event === 'dec') return `${x} arrives without a counter and there is no room: subtract 1 from all ${k} counters and discard ${x}. ${k + 1} occurrences have been “erased” at once${st.dropped.length ? ` and ${st.dropped.map((d) => `“${d}”`).join(', ')} become free` : ''}.`;
      return `${x} arrives without a counter and the table is full: it replaces “${st.dropped[0]}”, the smallest count, and inherits that count plus 1. It may overestimate ${x} by up to ${estOf(st.item)?.err ?? 0}.`;
    }
    if (st.event === 'start') return 'Stream vacío. Pulsa reproducir o avanza paso a paso.';
    const x = `«${st.item}»`;
    if (st.event === 'inc') return `Llega ${x}, que ya tiene contador: se incrementa.`;
    if (st.event === 'new') return `Llega ${x} y hay un contador libre: lo ocupa con cuenta 1.`;
    if (st.event === 'dec')
      return `Llega ${x}, no tiene contador y no hay sitio: se restan 1 a los ${k} contadores y se descarta ${x}. Se han «borrado» ${k + 1} apariciones de golpe${st.dropped.length ? ` y queda${st.dropped.length > 1 ? 'n' : ''} libre${st.dropped.length > 1 ? 's' : ''} ${st.dropped.map((d) => `«${d}»`).join(', ')}` : ''}.`;
    return `Llega ${x} sin contador y la tabla está llena: sustituye a «${st.dropped[0]}», el de menor cuenta, y hereda su cuenta más 1. Puede sobreestimar a ${x} en hasta ${estOf(st.item)?.err ?? 0}.`;
  })();

  const chip = (L: string, i: number) => {
    const done = i < t;
    const now = i === t - 1;
    return (
      <span
        key={i}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 20,
          height: 22,
          borderRadius: 4,
          fontSize: 12,
          fontFamily: 'var(--font-mono)',
          fontWeight: now ? 700 : 500,
          background: now ? 'var(--viz-5)' : done ? 'var(--surface-3)' : 'var(--surface-2)',
          color: now ? 'var(--surface)' : done ? 'var(--ink-3)' : 'var(--ink)',
          border: '1px solid var(--line)',
        }}
      >
        {L}
      </span>
    );
  };

  const barW = (v: number) => `${(100 * v) / maxCount}%`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? 'Step through and see what happens when a letter without a counter arrives. Change k and the algorithm.' : 'Avanza paso a paso y mira qué ocurre cuando llega una letra sin contador. Cambia k y el algoritmo.'}
      onReset={() => {
        setK(3);
        setMode('mg');
        stepper.setPlaying(false);
        stepper.setStep(LEN);
      }}
      controls={
        <>
          <ControlGroup title={en ? 'Summary' : 'Resumen'}>
            <Segmented label={en ? 'Algorithm' : 'Algoritmo'} value={mode} onChange={setMode} options={MODES} />
            <Slider label={en ? 'Counters $k$' : 'Contadores $k$'} value={k} min={1} max={6} step={1} onChange={setK} format={(v) => String(v)} />
          </ControlGroup>
          <ControlGroup title="Stream">
            <Player locale={locale} stepper={stepper} label={(s) => `n = ${s}`} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Items processed $n$' : 'Elementos procesados $n$'} value={String(t)} />
          <Readout label={mode === 'mg' ? (en ? 'Decrement steps $D$' : 'Pasos de decremento $D$') : (en ? 'Minimum count (overestimate bound)' : 'Cuenta mínima (cota del exceso)')} value={String(errBound)} emphasis />
          <Readout label={`${en ? 'Threshold' : 'Umbral'} $${thrTex}$`} value={num(thr, 2)} />
          <Readout label={`${en ? 'Letters with' : 'Letras con'} $f > ${thrTex}$`} value={mustHave.length ? mustHave.join(', ') : (en ? 'none' : 'ninguna')} />
          <Callout tone={missing.length ? 'warn' : 'good'}>
            <RichText
              text={
                en ? (missing.length ? `Missing ${missing.join(', ')}: this should not happen.` : mode === 'mg' ? 'Every letter with $f > n/(k+1)$ has a counter. Each estimate satisfies $f - D \\le \\hat f \\le f$ and $D \\le n/(k+1)$.' : 'Every letter with $f > n/k$ has a counter. Each estimate satisfies $f \\le \\hat f \\le f + \\varepsilon_x$, with $\\varepsilon_x \\le$ minimum count $\\le n/k$.') : missing.length
                  ? `Falta ${missing.join(', ')}: no debería ocurrir.`
                  : mode === 'mg'
                    ? `Toda letra con $f > n/(k+1)$ tiene contador. Cada estimación cumple $f - D \\le \\hat f \\le f$ y $D \\le n/(k+1)$.`
                    : `Toda letra con $f > n/k$ tiene contador. Cada estimación cumple $f \\le \\hat f \\le f + \\varepsilon_x$, con $\\varepsilon_x \\le$ la cuenta mínima $\\le n/k$.`
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.3rem' }}>{en ? 'The stream (current letter in magenta)' : 'El stream (la letra actual, en magenta)'}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>{STREAM.map(chip)}</div>
        <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)', padding: '0.5rem 0.1rem', minHeight: '3.2em' }}>
          <RichText text={eventText} />
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '0.75rem 1.25rem', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.3rem' }}>{en ? `The ${k} counters` : `Los ${k} contadores`}</div>
          {Array.from({ length: k }, (_, j) => {
            const c = st.counters[j];
            const fresh = c && c.item === st.item && st.event !== 'dec';
            return (
              <div key={j} style={{ display: 'grid', gridTemplateColumns: '1.6rem minmax(0, 1fr) 2rem', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: c ? 'var(--ink)' : 'var(--ink-3)' }}>{c ? c.item : '·'}</span>
                <div style={{ position: 'relative', height: 18, background: 'var(--surface-2)', borderRadius: 4, overflow: 'hidden', border: fresh ? '2px solid var(--viz-5)' : st.event === 'dec' && c ? '2px dashed var(--viz-8)' : '1px solid var(--line)' }}>
                  {c && <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: barW(c.count), background: 'var(--viz-1)', opacity: 0.8 }} />}
                  {c && mode === 'ss' && c.err > 0 && <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: barW(c.err), background: 'var(--viz-8)', opacity: 0.45 }} />}
                </div>
                <span style={{ fontFamily: 'var(--font-mono)', textAlign: 'right' }}>{c ? c.count : 0}</span>
              </div>
            );
          })}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.3rem' }}>{en ? 'True frequency (gray) and estimate (blue) for each letter' : 'Frecuencia real (gris) y estimación (azul) de cada letra'}</div>
          {LETTERS.map((L) => {
            const c = estOf(L);
            const est = c ? c.count : 0;
            const heavy = truth[L] > thr;
            return (
              <div key={L} style={{ display: 'grid', gridTemplateColumns: '1.2rem minmax(0, 1fr) 3.4rem', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: heavy ? 700 : 400, color: heavy ? 'var(--ink)' : 'var(--ink-2)' }}>{L}</span>
                <div style={{ position: 'relative', height: 12 }}>
                  <div style={{ position: 'absolute', left: 0, top: 0, height: 5, width: barW(truth[L]), background: 'var(--ink-3)', borderRadius: 2 }} />
                  <div style={{ position: 'absolute', left: 0, top: 7, height: 5, width: barW(est), background: 'var(--viz-1)', borderRadius: 2 }} />
                  <div style={{ position: 'absolute', left: barW(thr), top: -2, bottom: -2, width: 0, borderLeft: '1.5px dashed var(--viz-2)' }} />
                </div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, textAlign: 'right', color: 'var(--ink-2)' }}>{`${truth[L]} / ${est}`}</span>
              </div>
            );
          })}
          <div style={{ marginTop: '0.4rem' }}>
            <Legend
              items={[
                { label: en ? 'true frequency' : 'frecuencia real', color: 'var(--ink-3)', kind: 'line' },
                { label: en ? 'estimate' : 'estimación', color: 'var(--viz-1)', kind: 'line' },
                { label: `${en ? 'threshold' : 'umbral'} $${thrTex}$`, color: 'var(--viz-2)', kind: 'dash' },
                ...(mode === 'ss' ? [{ label: en ? 'inherited excess' : 'exceso heredado', color: 'var(--viz-8)', kind: 'area' as const }] : []),
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
