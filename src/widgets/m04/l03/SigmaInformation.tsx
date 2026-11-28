import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, useNarrow } from '@/widgets/kit';

/*
  Interactivo 2 de m04-l03: la σ-álgebra como información.
  Ω = resultados de tres lanzamientos (C = cara, X = cruz). El usuario elige qué se observa; la observación parte Ω en
  átomos (celdas del mismo color). La σ-álgebra generada son las uniones de átomos: 2^(átomos) sucesos. Un suceso está
  «decidido» si es unión de átomos, es decir, si lo observado basta para saber si ha ocurrido. Las observaciones
  «primeros t lanzamientos» forman una filtración: σ-álgebras anidadas que crecen con la información.
*/

const OUTCOMES = ['CCC', 'CCX', 'CXC', 'CXX', 'XCC', 'XCX', 'XXC', 'XXX'];
const heads = (w: string) => [...w].filter((c) => c === 'C').length;

interface Obs {
  id: string;
  label: string;
  tex: string;
  key: (w: string) => string;
}

const OBS: Obs[] = [
  { id: 'none', label: 'nada', tex: '\\{\\emptyset, \\Omega\\}', key: () => '·' },
  { id: 'x1', label: 'el 1.º', tex: '\\sigma(X_1)', key: (w) => w[0] },
  { id: 'x12', label: 'los 2 primeros', tex: '\\sigma(X_1, X_2)', key: (w) => w.slice(0, 2) },
  { id: 'x123', label: 'los 3', tex: '\\sigma(X_1, X_2, X_3)', key: (w) => w },
  { id: 'sum', label: 'nº de caras', tex: '\\sigma(S)', key: (w) => String(heads(w)) },
  { id: 'par', label: 'paridad de caras', tex: '\\sigma(S \\bmod 2)', key: (w) => String(heads(w) % 2) },
  { id: 'x3', label: 'solo el 3.º', tex: '\\sigma(X_3)', key: (w) => w[2] },
];

const EVENTS: { label: string; f: (w: string) => boolean }[] = [
  { label: 'el 1.º es cara', f: (w) => w[0] === 'C' },
  { label: 'el 2.º es cara', f: (w) => w[1] === 'C' },
  { label: 'el 3.º es cara', f: (w) => w[2] === 'C' },
  { label: 'los 2 primeros coinciden', f: (w) => w[0] === w[1] },
  { label: 'el 1.º y el 3.º coinciden', f: (w) => w[0] === w[2] },
  { label: 'al menos 2 caras', f: (w) => heads(w) >= 2 },
  { label: 'exactamente 1 cara', f: (w) => heads(w) === 1 },
  { label: 'número par de caras', f: (w) => heads(w) % 2 === 0 },
  { label: 'ninguna cara', f: (w) => heads(w) === 0 },
  { label: 'los tres iguales', f: (w) => w[0] === w[1] && w[1] === w[2] },
];

const CHAIN = [
  { id: 'none', t: '\\mathcal{F}_0' },
  { id: 'x1', t: '\\mathcal{F}_1' },
  { id: 'x12', t: '\\mathcal{F}_2' },
  { id: 'x123', t: '\\mathcal{F}_3' },
];

function atomsOf(obs: Obs): number[] {
  const seen = new Map<string, number>();
  return OUTCOMES.map((w) => {
    const k = obs.key(w);
    if (!seen.has(k)) seen.set(k, seen.size);
    return seen.get(k)!;
  });
}

/** la partición B refina a la A si cada átomo de B cabe en uno de A */
function refines(b: number[], a: number[]): boolean {
  const map = new Map<number, number>();
  for (let i = 0; i < b.length; i++) {
    if (map.has(b[i]) && map.get(b[i]) !== a[i]) return false;
    map.set(b[i], a[i]);
  }
  return true;
}

const atomColor = (i: number) => `var(--viz-${(i % 8) + 1})`;

export default function SigmaInformation({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const obsLabel = (id: string) => en ? ({none:'nothing',x1:'first',x12:'first 2',x123:'all 3',sum:'number of heads',par:'heads parity',x3:'third only'} as Record<string,string>)[id] : OBS.find(o=>o.id===id)!.label;
  const eventsEn = ['first is heads','second is heads','third is heads','first 2 match','first and third match','at least 2 heads','exactly 1 heads','even number of heads','no heads','all three equal'];
  const [obsId, setObsId] = useState('x12');
  const [cmpId, setCmpId] = useState('x1');
  const [omega, setOmega] = useState(5);
  const narrow = useNarrow();

  const obs = OBS.find((o) => o.id === obsId)!;
  const cmp = OBS.find((o) => o.id === cmpId);
  const atoms = useMemo(() => atomsOf(obs), [obs]);
  const k = Math.max(...atoms) + 1;
  const size = 2 ** k;
  const myAtom = atoms[omega];
  const compatible = OUTCOMES.filter((_, i) => atoms[i] === myAtom);

  const decided = EVENTS.map((e) => {
    const perAtom = new Map<number, Set<boolean>>();
    OUTCOMES.forEach((w, i) => {
      if (!perAtom.has(atoms[i])) perAtom.set(atoms[i], new Set());
      perAtom.get(atoms[i])!.add(e.f(w));
    });
    return [...perAtom.values()].every((s) => s.size === 1);
  });
  const nDecided = decided.filter(Boolean).length;

  const cmpAtoms = cmp ? atomsOf(cmp) : null;
  const sub = cmpAtoms ? refines(cmpAtoms, atoms) : null; // σ(obs) ⊆ σ(cmp)
  const sup = cmpAtoms ? refines(atoms, cmpAtoms) : null;
  const kc = cmpAtoms ? Math.max(...cmpAtoms) + 1 : 0;

  const chainIdx = CHAIN.findIndex((c) => c.id === obsId);

  const cardStyle = (i: number): CSSProperties => ({
    border: `2px solid ${i === omega ? 'var(--ink)' : atomColor(atoms[i])}`,
    background: `color-mix(in srgb, ${atomColor(atoms[i])} ${atoms[i] === myAtom ? 30 : 14}%, var(--viz-surface))`,
    borderRadius: 8,
    padding: '0.35rem 0.2rem',
    textAlign: 'center',
    cursor: 'pointer',
    font: 'inherit',
    color: 'var(--ink)',
    boxShadow: i === omega ? '0 0 0 2px var(--viz-surface), 0 0 0 4px var(--ink)' : undefined,
    minWidth: 0,
  });

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      hint={en?'Choose what you observe and select an outcome as truth. Cells of the same color are indistinguishable to the observer; only events that are unions of cells are decided.':'Elige qué observas y pulsa un resultado como «verdad». Las celdas del mismo color son indistinguibles para el observador; solo los sucesos que son unión de celdas están decididos.'}
      onReset={() => {
        setObsId('x12');
        setCmpId('x1');
        setOmega(5);
      }}
      controls={
        <>
          <Segmented label={en?'What you observe':'Lo que observas'} value={obsId} onChange={setObsId} options={OBS.map((o) => ({ value: o.id, label: obsLabel(o.id) }))} />
          <Segmented
            label={en?'Compare with':'Comparar con'}
            value={cmpId}
            onChange={setCmpId}
            options={OBS.map((o) => ({ value: o.id, label: obsLabel(o.id) }))}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en?'partition atoms $k$':'átomos $k$ de la partición'} value={String(k)} emphasis />
          <Readout label={en?'events in $\\mathcal{F} = 2^k$':'sucesos de $\\mathcal{F} = 2^k$'} value={String(size)} emphasis />
          <Readout label={en?'outcomes still possible':'resultados que siguen posibles'} value={`${compatible.length} ${en?'of':'de'} 8: ${compatible.join(', ')}`} />
          <Readout label={en?'listed events decided':'sucesos de la lista decididos'} value={`${nDecided} ${en?'of':'de'} ${EVENTS.length}`} />
          {cmp && cmp.id !== obs.id && (
            <Callout tone={sub || sup ? 'good' : 'warn'}>
              <RichText
                text={
                  sub
                    ? en?`$\\sigma$ of “${obsLabel(obs.id)}” $\\subseteq$ $\\sigma$ of “${obsLabel(cmp.id)}”: observing “${obsLabel(cmp.id)}” reveals everything “${obsLabel(obs.id)}” revealed (${size} $\\le$ ${2 ** kc} events).`:`$\\sigma$ de «${obs.label}» $\\subseteq$ $\\sigma$ de «${cmp.label}»: observar «${cmp.label}» revela todo lo que revelaba «${obs.label}» (${size} $\\le$ ${2 ** kc} sucesos).`
                    : sup
                      ? en?`$\\sigma$ of “${obsLabel(cmp.id)}” $\\subseteq$ $\\sigma$ of “${obsLabel(obs.id)}”: the current observation is finer.`:`$\\sigma$ de «${cmp.label}» $\\subseteq$ $\\sigma$ de «${obs.label}»: lo observado ahora es más fino.`
                      : en?`Neither contains the other: “${obsLabel(obs.id)}” and “${obsLabel(cmp.id)}” reveal distinct, incomparable information. They do not form a filtration.`:`Ninguna contiene a la otra: «${obs.label}» y «${cmp.label}» revelan informaciones distintas, no comparables. No forman una filtración.`
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ minWidth: 0, display: 'grid', gap: '0.7rem' }}>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: '0.3rem' }}>
            <RichText text={en?'Sample space $\\Omega$ for three tosses (C = heads, X = tails). Each color is an atom of the σ-algebra generated by the observation.':'Espacio muestral $\\Omega$ de tres lanzamientos (C = cara, X = cruz). Cada color es un átomo de la σ-álgebra que genera lo observado.'} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${narrow ? 4 : 8}, minmax(0, 1fr))`, gap: '0.4rem' }}>
            {OUTCOMES.map((w, i) => (
              <button key={w} type="button" onClick={() => setOmega(i)} style={cardStyle(i)} aria-pressed={i === omega} aria-label={`${en?'Outcome':'Resultado'} ${w}, ${en?'atom':'átomo'} ${atoms[i] + 1}`}>
                <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 650, fontSize: '0.92rem', letterSpacing: '0.04em' }}>{w}</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--ink-2)', marginTop: 1 }}>A{atoms[i] + 1}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: '0.3rem' }}>
            <RichText text={en?`If the actual outcome is **${OUTCOMES[omega]}**, which events can you affirm or deny from the observation alone?`:`Si el resultado real es **${OUTCOMES[omega]}**, ¿qué sucesos puedes afirmar o negar viendo solo lo observado?`} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '0.35rem' }}>
            {EVENTS.map((e, i) => {
              const d = decided[i];
              const val = e.f(OUTCOMES[omega]);
              return (
                <div
                  key={e.label}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    border: `1px ${d ? 'solid' : 'dashed'} ${d ? 'var(--line-strong)' : 'var(--line)'}`,
                    borderRadius: 6,
                    padding: '0.25rem 0.5rem',
                    fontSize: 'var(--text-xs)',
                    background: d ? 'var(--viz-surface)' : 'transparent',
                    color: d ? 'var(--ink)' : 'var(--ink-3)',
                    minWidth: 0,
                  }}
                >
                  <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{en?eventsEn[i]:e.label}</span>
                  <span
                    style={{
                      flex: 'none',
                      fontWeight: 700,
                      padding: '0 0.4rem',
                      borderRadius: 4,
                      color: d ? (val ? 'var(--viz-3)' : 'var(--viz-8)') : 'var(--ink-3)',
                      border: `1px solid ${d ? (val ? 'var(--viz-3)' : 'var(--viz-8)') : 'var(--line)'}`,
                    }}
                  >
                    {d ? (val ? (en?'yes':'sí') : 'no') : '¿?'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: '0.3rem' }}>
            <RichText text={en?'The filtration “first $t$ tosses”: each σ-algebra contains the previous one.':'La filtración «primeros $t$ lanzamientos»: cada σ-álgebra contiene a la anterior.'} />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
            {CHAIN.map((c, j) => {
              const on = j === chainIdx;
              return (
                <span key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <button
                    type="button"
                    onClick={() => setObsId(c.id)}
                    style={{
                      font: 'inherit',
                      fontSize: 'var(--text-xs)',
                      border: `1.5px solid ${on ? 'var(--accent)' : 'var(--line-strong)'}`,
                      background: on ? 'color-mix(in srgb, var(--accent) 14%, var(--viz-surface))' : 'var(--viz-surface)',
                      color: 'var(--ink)',
                      borderRadius: 6,
                      padding: '0.2rem 0.5rem',
                      cursor: 'pointer',
                    }}
                  >
                    <RichText text={`$${c.t}$ · ${2 ** (2 ** j)} ${en?'events':'sucesos'}`} />
                  </button>
                  {j < CHAIN.length - 1 && <span style={{ color: 'var(--ink-3)' }} aria-hidden="true">⊂</span>}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </Widget>
  );
}
