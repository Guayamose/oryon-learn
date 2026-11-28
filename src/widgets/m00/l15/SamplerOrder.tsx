import { useEffect, useMemo, useState } from 'react';
import { Widget, ControlGroup, Segmented, Slider, Toggle, Readout, Callout, Legend, RichText, Player, useStepper } from '@/widgets/kit';
import { samplerEpochs, type SamplerKind, r2, pct, useWidth } from './lib';

/**
 * Interactivo 3 de m00-l15: ¿qué ve el modelo en cada época?
 * 20 muestras (15 de la clase A, 5 de la B, guardadas en ese orden). El lector elige el sampler, batch_size,
 * drop_last y la semilla, y la animación coloca cada índice en su lote durante tres épocas. Debajo, cuántas
 * veces se ha visto cada muestra en cada época: aparecen los duplicados, las muestras nunca vistas y el efecto
 * de volver a sembrar el generador.
 */

const N = 20;
const LABELS = Array.from({ length: N }, (_, i) => (i < 15 ? 0 : 1));
const EPOCHS = 3;
const C_A = 'var(--viz-1)';
const C_B = 'var(--viz-2)';
const C_BAD = 'var(--viz-8)';

const KINDS: { value: SamplerKind; label: string }[] = [
  { value: 'seq', label: 'Secuencial' },
  { value: 'random', label: 'Aleatorio' },
  { value: 'replace', label: 'Con reemplazo' },
  { value: 'weighted', label: 'Ponderado por clase' },
];

const CODE: Record<SamplerKind, string> = {
  seq: 'DataLoader(ds, batch_size=B)  # SequentialSampler',
  random: 'DataLoader(ds, batch_size=B, shuffle=True)  # RandomSampler',
  replace: 'RandomSampler(ds, replacement=True, num_samples=len(ds))',
  weighted: 'WeightedRandomSampler(w, num_samples=len(ds))  # w = 1/frecuencia de la clase',
};

export default function SamplerOrder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [kind, setKind] = useState<SamplerKind>('seq');
  const [B, setB] = useState(6);
  const [dropLast, setDropLast] = useState(true);
  const [seed, setSeed] = useState(0);
  const [reseed, setReseed] = useState(false);
  const [ref, width] = useWidth<HTMLDivElement>(640);

  const plans = useMemo(() => samplerEpochs(kind, LABELS, B, dropLast, seed, reseed, EPOCHS), [kind, B, dropLast, seed, reseed]);
  // secuencia de colocaciones: (época, lote, posición) en orden de extracción, incluidas las del lote descartado
  const draws = useMemo(() => {
    const out: { e: number; b: number; s: number; i: number; dropped: boolean }[] = [];
    plans.forEach((p, e) => {
      p.batches.forEach((bt, b) => bt.forEach((i, s) => out.push({ e, b, s, i, dropped: false })));
      if (p.dropped) p.dropped.forEach((i, s) => out.push({ e, b: p.batches.length, s, i, dropped: true }));
    });
    return out;
  }, [plans]);

  const stepper = useStepper(draws.length, { interval: 130, startAtEnd: true });
  const { setStep, setPlaying } = stepper;
  useEffect(() => {
    setPlaying(false);
    setStep(draws.length - 1);
  }, [draws, setStep, setPlaying]);
  const shownUpTo = stepper.step; // índice del último dibujado
  const curEpoch = draws[Math.min(shownUpTo, draws.length - 1)]?.e ?? 0;

  /* ------------------------------ estadísticas ------------------------------ */
  const counts = useMemo(() => {
    // counts[e][i]: veces que el modelo ve la muestra i en la época e (sin contar el lote descartado)
    const cnt = Array.from({ length: EPOCHS }, () => new Array(N).fill(0));
    draws.forEach((d, k) => {
      if (k <= shownUpTo && !d.dropped) cnt[d.e][d.i]++;
    });
    return cnt;
  }, [draws, shownUpTo]);
  const epochDone = (e: number) => {
    let last = -1;
    draws.forEach((d, k) => {
      if (d.e === e) last = k;
    });
    return last <= shownUpTo;
  };
  const stats = (e: number) => {
    const c = counts[e];
    const seen = c.filter((x) => x > 0).length;
    const dup = c.reduce((s, x) => s + Math.max(0, x - 1), 0);
    const total = c.reduce((s, x) => s + x, 0);
    const nb = c.reduce((s, x, i) => s + (LABELS[i] === 1 ? x : 0), 0);
    return { seen, dup, total, fracB: total ? nb / total : 0 };
  };
  const st = stats(curEpoch);
  const neverAll = epochDone(EPOCHS - 1) ? LABELS.filter((_, i) => counts.every((c) => c[i] === 0)).length : null;
  const sameEpochs = plans.every((p) => JSON.stringify(p.batches) === JSON.stringify(plans[0].batches));
  const steps = plans[0].batches.length;

  /* ------------------------------ geometría ------------------------------ */
  const narrow = width < 520;
  const padB = 4;
  const gapB = narrow ? 6 : 10;
  const LW = narrow ? 50 : 64;
  const avail = width - LW - 6;
  const nBoxes = Math.ceil(N / B);
  // lado de una casilla: que quepan todos los lotes de una época en una línea si se puede
  const s = Math.max(narrow ? 18 : 20, Math.min(32, Math.floor((avail - (nBoxes - 1) * gapB - nBoxes * 2 * padB) / (nBoxes * B))));
  const boxW = (len: number) => len * s + 2 * padB;
  // reparte los lotes de una época en líneas
  const layoutEpoch = (e: number) => {
    const p = plans[e];
    const items = [...p.batches.map((bt) => ({ len: bt.length, dropped: false })), ...(p.dropped ? [{ len: p.dropped.length, dropped: true }] : [])];
    const pos: { x: number; line: number }[] = [];
    let x = 0;
    let line = 0;
    items.forEach(() => {
      const w = boxW(B);
      if (x > 0 && x + w > avail) {
        x = 0;
        line++;
      }
      pos.push({ x, line });
      x += w + gapB;
    });
    return { items, pos, lines: line + 1 };
  };
  const layouts = plans.map((_, e) => layoutEpoch(e));
  const lineH = s + 2 * padB + 16;
  const epochTops: number[] = [];
  let yy = 4;
  layouts.forEach((l) => {
    epochTops.push(yy);
    yy += l.lines * lineH + 6;
  });
  const H = yy;

  // panel de conteos
  const cs = Math.min(narrow ? 15 : 30, Math.floor((width - LW - 6) / N) - 2);
  const cg = 2;
  const countsTop = 18;
  const CH = countsTop + EPOCHS * (cs + 4) + 22;

  const drawIndex = (e: number, b: number, sIdx: number) => draws.findIndex((d) => d.e === e && d.b === b && d.s === sIdx);

  const message = (() => {
    if (kind === 'seq')
      return en ? 'With the sequential sampler each epoch is identical and batches inherit the file order: the first contain only class A, while B is concentrated at the end, where drop_last always discards the same samples. If data is ordered by class, date or length, each step’s gradient is biased.' : 'Con el sampler secuencial cada época es idéntica y los lotes heredan el orden del fichero: los primeros son solo de la clase A y la B se concentra al final, donde además drop_last descarta siempre las mismas muestras. Si los datos están ordenados por clase, por fecha o por longitud, el gradiente de cada paso está sesgado.';
    if (sameEpochs) return en ? 'All three epochs are identical: reseeding the generator at the start of each epoch repeats the same permutation. Seed once, before the epoch loop.' : 'Las tres épocas son idénticas: al volver a sembrar el generador al empezar cada época se repite la misma permutación. Siembra una vez, antes del bucle de épocas.';
    if (kind === 'random') return dropLast && plans.some((p) => p.dropped) ? en ? 'Without replacement each epoch is a permutation: there are never duplicates. With drop_last, the samples in the incomplete batch change between epochs, so it is very rare for one to be missed in every epoch.' : 'Sin reemplazo cada época es una permutación: nunca hay duplicados. Con drop_last, las muestras que caen en el lote incompleto cambian de una época a otra, así que es muy raro que una se pierda en todas.' : en ? 'Without replacement each epoch is a permutation: each sample appears exactly once.' : 'Sin reemplazo cada época es una permutación: cada muestra aparece exactamente una vez.';
    if (kind === 'replace') return en ? `With replacement there are ${st.dup} repeats and ${N - st.seen} unseen samples in this epoch. On average, a fraction $(1 - 1/n)^n \\approx e^{-1} \\approx 37\\,\\%$ remains unseen.` : `Con reemplazo hay ${st.dup} repeticiones y ${N - st.seen} muestras sin ver en esta época. En media, una fracción $(1 - 1/n)^n \\approx e^{-1} \\approx 37\\,\\%$ se queda sin ver.`;
    const all = [0, 1, 2].map(stats);
    const tot = all.reduce((a, x) => a + x.total, 0);
    const fb = tot ? all.reduce((a, x) => a + x.fracB * x.total, 0) / tot : 0;
    return en ? `Weighted by class: each draw is from class B with probability 1/2, versus 25% in the data (in these three epochs it appeared in ${pct(fb)} of draws; with so few, chance matters). This is achieved by repeating its 5 samples, each about twice per epoch, while many class A samples are unseen.` : `Ponderado por clase: cada extracción es de la clase B con probabilidad 1/2, frente al 25 % de los datos (en estas tres épocas ha salido en el ${pct(fb)} de las extracciones; con tan pocas, el azar pesa). Se consigue repitiendo sus 5 muestras, cada una unas 2 veces por época, mientras muchas de la clase A no se ven.`;
  })();

  const reset = () => {
    setKind('seq');
    setB(6);
    setDropLast(true);
    setSeed(0);
    setReseed(false);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? 'Choose a sampler and press play to watch batches fill. Try “With replacement” and “Weighted by class”, then reseed each epoch.' : 'Elige un sampler y pulsa reproducir para ver cómo se llenan los lotes. Prueba «Con reemplazo» y «Ponderado por clase», y después vuelve a sembrar en cada época.'}
      controls={
        <>
          <ControlGroup title="Sampler">
            <Segmented label={en ? 'Index order' : 'Orden de los índices'} value={kind} onChange={setKind} options={en ? KINDS.map((o, i) => ({ ...o, label: ['Sequential', 'Random', 'With replacement', 'Weighted by class'][i] })) : KINDS} />
            <Slider label="batch_size" value={B} min={3} max={8} step={1} onChange={setB} format={(v) => `${v}`} />
            <Toggle label="drop_last" checked={dropLast} onChange={setDropLast} />
          </ControlGroup>
          <ControlGroup title={en ? 'Generator' : 'Generador'}>
            <Slider label={en ? 'Seed' : 'Semilla'} value={seed} min={0} max={9} step={1} onChange={setSeed} format={(v) => `${v}`} />
            <Toggle label={en ? 'Reseed at the start of each epoch' : 'Volver a sembrar al empezar cada época'} checked={reseed} onChange={setReseed} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'steps per epoch' : 'pasos por época'} value={`${steps}${plans[0].dropped ? en ? ` (${plans[0].dropped.length} discarded)` : ` (se descartan ${plans[0].dropped.length})` : ''}`} />
          <Readout label={en ? `epoch ${curEpoch + 1}: distinct samples seen` : `época ${curEpoch + 1}: muestras distintas vistas`} value={`${st.seen} ${en ? 'of' : 'de'} ${N}`} />
          <Readout label={en ? `epoch ${curEpoch + 1}: repeats` : `época ${curEpoch + 1}: repeticiones`} value={`${st.dup}`} color={st.dup ? C_BAD : undefined} />
          <Readout label={en ? `epoch ${curEpoch + 1}: class B among seen` : `época ${curEpoch + 1}: clase B en lo visto`} value={`${pct(st.fracB)} (${en ? 'data' : 'datos'}: 25 %)`} color={C_B} />
          <Readout label={en ? 'never seen in the 3 epochs' : 'nunca vistas en las 3 épocas'} value={neverAll === null ? '…' : `${neverAll}`} emphasis={!!neverAll} />
          <Callout tone={kind === 'seq' || sameEpochs ? 'warn' : 'info'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ padding: '0 0.2rem 0.35rem', fontSize: 'var(--text-xs)', color: 'var(--ink-3)', overflowWrap: 'anywhere' }}>
          <code>{CODE[kind]}</code>
        </div>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Indices in each batch over three epochs' : 'Índices de cada lote durante tres épocas'}>
          {layouts.map((lay, e) => (
            <g key={e}>
              <text x={0} y={epochTops[e] + 16 + padB + s / 2} fontSize={narrow ? 11 : 12} fontWeight={600} fill={e === curEpoch ? 'var(--ink)' : 'var(--ink-2)'}>
                {`${en ? 'epoch' : 'época'} ${e + 1}`}
              </text>
              {lay.items.map((it, b) => {
                const bx = LW + lay.pos[b].x;
                const by = epochTops[e] + lay.pos[b].line * lineH + 14;
                const idxs = it.dropped ? (plans[e].dropped as number[]) : plans[e].batches[b];
                const seenHere = counts[e];
                return (
                  <g key={b} opacity={it.dropped ? 0.75 : 1}>
                    <text x={bx + 2} y={by - 3} fontSize={10} fill={it.dropped ? C_BAD : 'var(--ink-3)'}>
                      {it.dropped ? (en ? 'discarded' : 'descartado') : `${en ? 'batch' : 'lote'} ${b}`}
                    </text>
                    <rect x={bx} y={by} width={boxW(B)} height={s + 2 * padB} rx={5} fill="none" stroke={it.dropped ? C_BAD : 'var(--line-strong, var(--ink-3))'} strokeOpacity={it.dropped ? 0.8 : 0.45} strokeDasharray={it.dropped ? '4 3' : undefined} />
                    {Array.from({ length: B }, (_, k) => {
                      const x = bx + padB + k * s;
                      const y = by + padB;
                      const di = k < idxs.length ? drawIndex(e, b, k) : -1;
                      if (k >= idxs.length) return null;
                      const i = idxs[k];
                      const shown = di <= shownUpTo;
                      const isDup = shown && !it.dropped && seenHere[i] > 1;
                      return (
                        <g key={k}>
                          {shown ? (
                            <>
                              <rect x={r2(x + 1)} y={r2(y + 1)} width={s - 2} height={s - 2} rx={3} fill={LABELS[i] ? C_B : C_A} fillOpacity={it.dropped ? 0.35 : 0.88} stroke={isDup ? C_BAD : 'none'} strokeWidth={2.2} />
                              <text x={r2(x + s / 2)} y={r2(y + s / 2 + 4)} textAnchor="middle" fontSize={narrow ? 9.5 : 11} fontWeight={600} fill={it.dropped ? 'var(--ink-2)' : 'var(--viz-surface)'} fontFamily="var(--font-mono)">
                                {i}
                              </text>
                            </>
                          ) : (
                            <rect x={r2(x + 1)} y={r2(y + 1)} width={s - 2} height={s - 2} rx={3} fill="none" stroke="var(--ink-3)" strokeOpacity={0.35} strokeDasharray="2 2" />
                          )}
                          {di === shownUpTo && stepper.playing && <rect x={r2(x - 0.5)} y={r2(y - 0.5)} width={s + 1} height={s + 1} rx={4} fill="none" stroke="var(--ink)" strokeWidth={1.5} />}
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
        <div style={{ padding: '0.1rem 0.2rem 0.3rem' }}>
          <Player stepper={stepper} label={(k) => en ? `draw ${k + 1} of ${draws.length}` : `extracción ${k + 1} de ${draws.length}`} />
        </div>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0 0 0.2rem' }}>{en ? 'Times the model sees each sample, per epoch' : 'Veces que el modelo ve cada muestra, por época'}</div>
        <svg width={width} height={CH} viewBox={`0 0 ${width} ${CH}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Count of each sample per epoch' : 'Conteo de apariciones de cada muestra por época'}>
          {LABELS.map((y, i) => (
            <text key={`i${i}`} x={r2(LW + i * (cs + cg) + cs / 2)} y={12} textAnchor="middle" fontSize={narrow ? 8.5 : 10} fill={y ? C_B : C_A} fontFamily="var(--font-mono)" fontWeight={600}>
              {i}
            </text>
          ))}
          {counts.map((c, e) => (
            <g key={e}>
              <text x={0} y={r2(countsTop + e * (cs + 4) + cs / 2 + 4)} fontSize={narrow ? 10 : 11} fill="var(--ink-2)">
                {`${en ? 'epoch' : 'época'} ${e + 1}`}
              </text>
              {c.map((v, i) => {
                const x = LW + i * (cs + cg);
                const y = countsTop + e * (cs + 4);
                const done = epochDone(e);
                if (v === 0)
                  return <rect key={i} x={r2(x + 0.5)} y={r2(y + 0.5)} width={cs - 1} height={cs - 1} rx={3} fill="none" stroke={done ? C_BAD : 'var(--ink-3)'} strokeOpacity={done ? 0.9 : 0.3} strokeDasharray="2 2" />;
                return (
                  <g key={i}>
                    <rect x={r2(x)} y={r2(y)} width={cs} height={cs} rx={3} fill={LABELS[i] ? C_B : C_A} fillOpacity={Math.min(1, 0.35 + 0.3 * v)} stroke={v > 1 ? C_BAD : 'none'} strokeWidth={1.8} />
                    {v > 1 && (
                      <text x={r2(x + cs / 2)} y={r2(y + cs / 2 + 3.5)} textAnchor="middle" fontSize={narrow ? 9 : 10.5} fontWeight={700} fill="var(--viz-surface)">
                        {v}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
        <div style={{ padding: '0 0.2rem', minWidth: 0 }}>
          <Legend
            items={[
              { label: en ? 'class A (indices 0 to 14)' : 'clase A (índices 0 a 14)', color: C_A, kind: 'area' },
              { label: en ? 'class B (indices 15 to 19)' : 'clase B (índices 15 a 19)', color: C_B, kind: 'area' },
              { label: en ? 'repeated in epoch / never seen' : 'repetida en la época / nunca vista', color: C_BAD, kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
