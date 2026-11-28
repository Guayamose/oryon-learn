import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Select, Readout, Callout, RichText } from '@/widgets/kit';
import { buildComponents, num, r2, useNarrow, useWidth, type Component, type GenKind, type Strategy } from './lib';

/*
  Interactivo 1 de m00-l20: el árbol de semillas.
  Pregunta: ¿cómo se reparten semillas entre el proceso principal, los trabajadores del DataLoader y las réplicas
  sin que dos componentes acaben con el mismo flujo, o con flujos correlacionados?
  Dos réplicas del experimento, cada una con proceso principal y cuatro trabajadores. El lector elige el generador
  (MINSTD, un congruencial de libro, o PCG64 de NumPy) y la estrategia: la misma semilla en todo, semilla más índice
  (np.random.seed(seed + worker_id)) o SeedSequence.spawn. Cada fila muestra la huella de su flujo (12 números) y,
  en los trabajadores, las tres primeras aumentaciones. Los flujos repetidos se agrupan con una etiqueta de color.
  Abajo, la diferencia entre dos flujos, (u'ₙ − uₙ) mod 1, con la semilla raíz actual y con otra: en un congruencial
  multiplicativo con semillas que difieren en d es aⁿ·d mod m, idéntica para cualquier raíz.
  Los números de PCG64 y SeedSequence son exactamente los de NumPy (lo comprueba una celda de la lección).
*/

const GROUP_COLORS = ['var(--viz-2)', 'var(--viz-5)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-8)', 'var(--viz-6)'];
const LETTERS = 'ABCDEF';
const N_STREAM = 12;
const N_DIFF = 40;
const OTHER_ROOT = 17;

const key = (c: Component) => c.stream.map((v) => v.toPrecision(15)).join(',');

/** color de la huella: interpolación continua en la escala secuencial del tema */
const cellColor = (u: number) => `color-mix(in oklab, var(--seq-700) ${Math.round(u * 100)}%, var(--seq-100))`;

/** glifo asimétrico (una «F» con pie) para ver giros y volteos */
const GLYPH = 'M -5 -8 L 5 -8 L 5 -4.5 L -1.5 -4.5 L -1.5 -1.5 L 3.5 -1.5 L 3.5 1.8 L -1.5 1.8 L -1.5 5 L 2 5 L 2 8 L -5 8 Z';

function Thumb({ angle, flip, size = 26 }: { angle: number; flip: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-13 -13 26 26" aria-hidden="true" style={{ display: 'block' }}>
      <rect x={-12.5} y={-12.5} width={25} height={25} rx={4} fill="var(--surface-2)" stroke="var(--line)" />
      <g transform={`rotate(${r2(angle)}) scale(${flip ? -1 : 1} 1)`}>
        <path d={GLYPH} fill="var(--ink-2)" />
      </g>
    </svg>
  );
}

function Strip({ stream, cell = 10 }: { stream: number[]; cell?: number }) {
  return (
    <div style={{ display: 'flex', gap: 1, flexShrink: 0 }} aria-hidden="true">
      {stream.map((u, i) => (
        <div key={i} title={u.toFixed(6)} style={{ width: cell, height: 18, borderRadius: 2, background: cellColor(u) }} />
      ))}
    </div>
  );
}

function Row({ c, group, near, compact, english }: { c: Component; group: number | null; near: boolean; compact: boolean; english: boolean }) {
  const isMain = c.index === 0;
  const perm = isMain
    ? c.stream
        .slice(0, 6)
        .map((u, i) => [u, i] as const)
        .sort((a, b) => a[0] - b[0])
        .map((p) => p[1])
    : [];
  const gcol = group === null ? 'transparent' : GROUP_COLORS[group % GROUP_COLORS.length];
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) auto auto',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.28rem 0.4rem 0.28rem 0.55rem',
        borderLeft: `4px solid ${gcol}`,
        borderRadius: 4,
        background: group === null ? 'transparent' : `color-mix(in srgb, ${gcol} 9%, transparent)`,
        minWidth: 0,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.8rem/1.2 var(--font-sans)', color: 'var(--ink)', display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{english ? c.label.replace('principal', 'main').replace('trabajador', 'worker') : c.label}</span>
          {group !== null && (
            <span style={{ font: '700 0.68rem/1 var(--font-sans)', color: 'var(--ink)', background: `color-mix(in srgb, ${gcol} 30%, transparent)`, borderRadius: 999, padding: '0.12rem 0.4rem' }}>
              {compact ? '=' : english ? '= stream' : '= flujo'} {LETTERS[group % LETTERS.length]}
            </span>
          )}
          {near && group === null && (
            <span style={{ font: '600 0.68rem/1 var(--font-sans)', color: 'var(--ink-2)', border: '1px solid var(--line-strong)', borderRadius: 999, padding: '0.1rem 0.35rem' }}>{compact ? 'u₁ ≈' : english ? 'u₁ nearly equal' : 'u₁ casi igual'}</span>
          )}
        </div>
        <div style={{ font: '400 0.7rem/1.3 var(--font-mono)', color: 'var(--ink-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{english ? c.seedText.replace('semilla', 'seed') : c.seedText}</div>
      </div>
      <Strip stream={c.stream} cell={compact ? 6 : 10} />
      <div style={{ display: 'flex', gap: compact ? 2 : 3, minWidth: compact ? 64 : 84, justifyContent: 'flex-end' }}>
        {isMain ? (
          <span title={english ? 'order of the first 6 samples' : 'orden de las 6 primeras muestras'} style={{ font: `500 ${compact ? 0.64 : 0.72}rem/1 var(--font-mono)`, color: 'var(--ink-2)', whiteSpace: 'nowrap' }}>
            {perm.join(' ')}
          </span>
        ) : (
          [0, 1, 2].map((j) => <Thumb key={j} size={compact ? 20 : 26} angle={(c.stream[2 * j] - 0.5) * 120} flip={c.stream[2 * j + 1] < 0.5} />)
        )}
      </div>
    </div>
  );
}

const PAIRS = [
  { value: 'w0w1', label: 'trabajadores 0 y 1 (réplica 0)', a: 1, b: 2 },
  { value: 'mw0', label: 'principal y trabajador 0 (réplica 0)', a: 0, b: 1 },
  { value: 'w3w0', label: 'trabajador 3 (réplica 0) y trabajador 0 (réplica 1)', a: 4, b: 6 },
] as const;
type PairKey = (typeof PAIRS)[number]['value'];

function DiffPlot({ cur, other, english }: { cur: number[]; other: number[]; english: boolean }) {
  const [ref, w] = useWidth<HTMLDivElement>(560);
  const h = 150;
  const m = { l: 34, r: 10, t: 8, b: 26 };
  const sx = (n: number) => r2(m.l + ((n - 0.5) / N_DIFF) * (w - m.l - m.r));
  const sy = (v: number) => r2(m.t + (1 - v) * (h - m.t - m.b));
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width={w} height={h} role="img" aria-label={english ? 'Difference modulo 1 between the two selected streams' : 'Diferencia módulo 1 entre los dos flujos elegidos'} style={{ display: 'block' }}>
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <line x1={m.l} x2={w - m.r} y1={sy(v)} y2={sy(v)} stroke="var(--viz-grid)" />
            <text x={m.l - 6} y={sy(v) + 4} textAnchor="end" style={{ font: '400 11px var(--font-sans)', fill: 'var(--viz-text)' }}>
              {v}
            </text>
          </g>
        ))}
        {[1, 10, 20, 30, 40].map((n) => (
          <text key={n} x={sx(n)} y={h - 8} textAnchor="middle" style={{ font: '400 11px var(--font-sans)', fill: 'var(--viz-text)' }}>
            {n}
          </text>
        ))}
        {other.map((v, i) => (
          <circle key={`o${i}`} cx={sx(i + 1)} cy={sy(v)} r={5.5} fill="none" stroke="var(--viz-2)" strokeWidth={1.6} />
        ))}
        {cur.map((v, i) => (
          <circle key={`c${i}`} cx={sx(i + 1)} cy={sy(v)} r={3} fill="var(--viz-1)" />
        ))}
      </svg>
    </div>
  );
}

export default function SeedTree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const pairNames = ['workers 0 and 1 (replica 0)', 'main and worker 0 (replica 0)', 'worker 3 (replica 0) and worker 0 (replica 1)'];
  const [gen, setGen] = useState<GenKind>('minstd');
  const [strategy, setStrategy] = useState<Strategy>('plus');
  const [root, setRoot] = useState(0);
  const [pair, setPair] = useState<PairKey>('w0w1');
  const narrow = useNarrow('(max-width: 700px)');
  const compactRows = useNarrow('(max-width: 480px)');

  const comps = useMemo(() => buildComponents(gen, strategy, root, Math.max(N_STREAM, N_DIFF)), [gen, strategy, root]);
  const others = useMemo(() => buildComponents(gen, strategy, root + OTHER_ROOT, N_DIFF), [gen, strategy, root]);

  const analysis = useMemo(() => {
    const keys = comps.map((c) => key({ ...c, stream: c.stream.slice(0, N_STREAM) }));
    const counts = new Map<string, number>();
    keys.forEach((k) => counts.set(k, (counts.get(k) ?? 0) + 1));
    const groupOf = new Map<string, number>();
    let g = 0;
    keys.forEach((k) => {
      if ((counts.get(k) ?? 0) > 1 && !groupOf.has(k)) groupOf.set(k, g++);
    });
    let samePairs = 0;
    let nearPairs = 0;
    const near = comps.map(() => false);
    for (let i = 0; i < comps.length; i++)
      for (let j = i + 1; j < comps.length; j++) {
        if (keys[i] === keys[j]) samePairs++;
        else if (Math.abs(comps[i].stream[0] - comps[j].stream[0]) < 1e-4) {
          nearPairs++;
          near[i] = near[j] = true;
        }
      }
    const keys0 = new Set(keys.filter((_, i) => comps[i].replica === 0));
    const reused = keys.filter((k, i) => comps[i].replica === 1 && keys0.has(k)).length;
    return { groups: keys.map((k) => (groupOf.has(k) ? groupOf.get(k)! : null)), distinct: counts.size, samePairs, nearPairs, near, reused };
  }, [comps]);

  const p = PAIRS.find((q) => q.value === pair)!;
  const diff = (cs: Component[]) => cs[p.b].stream.slice(0, N_DIFF).map((v, i) => (((v - cs[p.a].stream[i]) % 1) + 1) % 1);
  const dCur = diff(comps);
  const dOther = diff(others);
  const invariant = dCur.every((v, i) => Math.abs(v - dOther[i]) < 1e-9);
  const allZero = dCur.every((v) => v < 1e-12 || v > 1 - 1e-12);

  const status = (() => {
    if (english) {
      if (analysis.samePairs > 0 && strategy === 'same') return { tone: 'warn' as const, text: 'With the same seed everywhere, all four workers in each replica apply **the same augmentations** and repeat the main process stream.' };
      if (analysis.samePairs > 0) return { tone: 'warn' as const, text: `Seed plus index: worker 0 repeats the main stream, and in replica 1, ${analysis.reused} of its 5 components repeat a stream from replica 0, shifted one position.` };
      if (analysis.nearPairs > 0 && strategy !== 'spawn') return { tone: 'warn' as const, text: 'No repeated streams, but first outputs are nearly equal: the congruential generator maps consecutive seeds to consecutive numbers.' };
      return { tone: 'good' as const, text: 'Ten distinct streams, with no visible relationship: each component has its own key in the tree.' };
    }
    if (analysis.samePairs > 0 && strategy === 'same')
      return { tone: 'warn' as const, text: 'Con la misma semilla en todo, los cuatro trabajadores de cada réplica aplican **las mismas aumentaciones** y repiten el flujo del principal.' };
    if (analysis.samePairs > 0)
      return { tone: 'warn' as const, text: `Semilla más índice: el trabajador 0 repite el flujo del principal, y en la réplica 1, ${analysis.reused} de sus 5 componentes repiten un flujo de la réplica 0, desplazado una posición.` };
    if (analysis.nearPairs > 0 && strategy !== 'spawn') return { tone: 'warn' as const, text: 'Sin flujos repetidos, pero con primeras salidas casi iguales: el congruencial convierte semillas consecutivas en números consecutivos.' };
    return { tone: 'good' as const, text: 'Diez flujos distintos, sin relación visible entre ellos: cada componente tiene su propia clave en el árbol.' };
  })();

  const reset = () => {
    setGen('minstd');
    setStrategy('plus');
    setRoot(0);
    setPair('w0w1');
  };

  const replicaTitle = (r: number) => (strategy === 'spawn' ? `${english ? 'replica' : 'réplica'} ${r}: SeedSequence(${root}).spawn(2)[${r}]` : `${english ? 'replica' : 'réplica'} ${r}: ${english ? 'seed' : 'semilla'} ${root + r}`);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={english ? 'Change the strategy and generator. Rows with the same colored label have exactly the same stream.' : 'Cambia la estrategia y el generador. Las filas con la misma etiqueta de color tienen exactamente el mismo flujo.'}
      controls={
        <>
          <Segmented
            label={english ? 'Seeding strategy' : 'Estrategia de siembra'}
            value={strategy}
            options={[
              { value: 'same', label: english ? 'Same seed' : 'Misma semilla' },
              { value: 'plus', label: english ? 'Seed + index' : 'Semilla + índice' },
              { value: 'spawn', label: 'SeedSequence.spawn' },
            ]}
            onChange={setStrategy}
          />
          <Segmented
            label={english ? 'Generator' : 'Generador'}
            value={gen}
            options={[
              { value: 'minstd', label: english ? 'MINSTD (congruential)' : 'MINSTD (congruencial)' },
              { value: 'pcg64', label: 'PCG64 (NumPy)' },
            ]}
            onChange={setGen}
          />
          <Slider label={english ? 'Root seed' : 'Semilla raíz'} value={root} min={0} max={99} step={1} onChange={(v) => setRoot(Math.round(v))} format={(v) => String(Math.round(v))} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Distinct streams' : 'Flujos distintos'} value={`${analysis.distinct} ${english ? 'of' : 'de'} ${comps.length}`} emphasis={analysis.distinct < comps.length} />
          <Readout label={english ? 'Pairs with the same stream' : 'Pares con el mismo flujo'} value={String(analysis.samePairs)} />
          <Readout label={english ? String.raw`Pairs with nearly equal $u_1$ ($|\Delta| < 10^{-4}$)` : String.raw`Pares con $u_1$ casi igual ($|\Delta| < 10^{-4}$)`} value={String(analysis.nearPairs)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        {[0, 1].map((r) => (
          <div key={r} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '0.45rem 0.4rem 0.4rem', minWidth: 0 }}>
            <div style={{ font: '600 0.76rem/1.3 var(--font-mono)', color: 'var(--ink-2)', margin: '0 0 0.3rem 0.3rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{replicaTitle(r)}</div>
            <div style={{ display: 'grid', gap: 3, marginLeft: '0.55rem', paddingLeft: '0.4rem', borderLeft: '1px dashed var(--line-strong)' }}>
              {comps
                .map((c, i) => ({ c, i }))
                .filter(({ c }) => c.replica === r)
                .map(({ c, i }) => (
                  <Row key={i} c={{ ...c, stream: c.stream.slice(0, N_STREAM) }} group={analysis.groups[i]} near={analysis.near[i]} compact={compactRows} english={english} />
                ))}
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 1rem', alignItems: 'center', margin: '0.45rem 0 0.1rem', font: '400 0.75rem/1.3 var(--font-sans)', color: 'var(--ink-3)' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {english ? 'fingerprint: first 12 numbers, from 0' : 'huella: 12 primeros números, de 0'} <Strip stream={[0, 0.25, 0.5, 0.75, 1]} /> {english ? 'to 1' : 'a 1'}
        </span>
        <span>{english ? 'main: order of first 6 samples · workers: three augmentations (rotation and flip)' : 'principal: orden de las 6 primeras muestras · trabajadores: tres aumentaciones (giro y volteo)'}</span>
      </div>
      <div style={{ marginTop: '0.6rem', borderTop: '1px solid var(--line)', paddingTop: '0.5rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <div style={{ font: '600 0.8rem/1.3 var(--font-sans)', color: 'var(--ink-2)', minWidth: 0 }}>
            <RichText text={english ? String.raw`Difference between two streams, $(u'_n - u_n) \bmod 1$` : String.raw`Diferencia entre dos flujos, $(u'_n - u_n) \bmod 1$`} />
          </div>
          <div style={{ minWidth: 0, maxWidth: '100%' }}>
            <Select label={english ? 'Pair' : 'Pareja'} value={pair} options={PAIRS.map((q, i) => ({ value: q.value, label: english ? pairNames[i] : q.label }))} onChange={setPair} />
          </div>
        </div>
        <DiffPlot cur={dCur} other={dOther} english={english} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1.2rem', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 1rem', font: '400 0.78rem/1.3 var(--font-sans)', color: 'var(--ink-2)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <svg width={12} height={12} aria-hidden="true">
                <circle cx={6} cy={6} r={3} fill="var(--viz-1)" />
              </svg>
              {`${english ? 'root seed' : 'semilla raíz'} ${root}`}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <svg width={14} height={14} aria-hidden="true">
                <circle cx={7} cy={7} r={5.2} fill="none" stroke="var(--viz-2)" strokeWidth={1.6} />
              </svg>
              {`${english ? 'root seed' : 'semilla raíz'} ${root + OTHER_ROOT}`}
            </span>
          </div>
          <span style={{ font: '500 0.78rem/1.3 var(--font-sans)', color: 'var(--ink-2)' }}>
            {english ? (allZero ? 'Zero difference: this is the same stream.' : invariant ? 'The difference does not depend on the root: the streams are tied.' : `The difference changes with the root (first term: ${num(dCur[0], 3)} versus ${num(dOther[0], 3)}).`) : (allZero ? 'Diferencia nula: es el mismo flujo.' : invariant ? 'La diferencia no depende de la raíz: los dos flujos van «atados».' : `La diferencia cambia con la raíz (primer término: ${num(dCur[0], 3)} frente a ${num(dOther[0], 3)}).`)}
          </span>
        </div>
      </div>
    </Widget>
  );
}
