import { useEffect, useMemo, useState } from 'react';
import { Widget, Select, Readout, Callout, RichText, Legend, Player, useStepper, useWidth } from '@/widgets/kit';
import { r2, reachable, tableFill, type DFA, type Pt } from './lib';
import { StateDiagram, groupEdges, type DiagEdge } from './diagram';

/*
  Interactivo 4 de m01-l20: tabla de estados distinguibles.
  Pregunta: ¿qué estados de un DFA son redundantes y cómo se demuestra?
  Ronda 0: se marcan los pares (aceptación, no aceptación), distinguidos por ε. Ronda r: se marca {p, q} si con algún
  símbolo a el par {δ(p, a), δ(q, a)} ya estaba marcado; el sufijo que los distingue es a seguido del de ese par.
  Cuando una ronda no marca nada, los pares sin marcar son equivalentes y se fusionan. Pulsando una casilla se ve el
  sufijo y las dos ejecuciones que lo atestiguan.
*/

type PKey = 'ah' | 'mod6' | 'end01';
const circle = (k: number, cx: number, cy: number, rx: number, ry: number, a0 = -Math.PI / 2): Pt[] =>
  Array.from({ length: k }, (_, i) => [r2(cx + rx * Math.cos(a0 + (2 * Math.PI * i) / k)), r2(cy + ry * Math.sin(a0 + (2 * Math.PI * i) / k))]);

const PRESETS: Record<PKey, { label: string; dfa: DFA & { names: string[] }; pos: Pt[] }> = {
  ah: {
    label: 'Ocho estados, A a H',
    dfa: {
      n: 8,
      names: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
      // A:0→B,1→F  B:0→G,1→C  C:0→A,1→C  D:0→C,1→G  E:0→H,1→F  F:0→C,1→G  G:0→G,1→E  H:0→G,1→C
      delta: [[1, 5], [6, 2], [0, 2], [2, 6], [7, 5], [2, 6], [6, 4], [6, 2]],
      start: 0,
      accept: [false, false, true, false, false, false, false, false],
    },
    // disposición elegida para minimizar cruces y solapes de etiquetas (3 cruces inevitables con aristas rectas aquí)
    pos: [[62, 230], [255, 255], [430, 180], [455, 80], [165, 45], [75, 140], [250, 118], [360, 32]],
  },
  mod6: {
    label: 'Restos módulo 6; acepta múltiplos de 3',
    dfa: {
      n: 6,
      names: ['r0', 'r1', 'r2', 'r3', 'r4', 'r5'],
      delta: Array.from({ length: 6 }, (_, r) => [(2 * r) % 6, (2 * r + 1) % 6]),
      start: 0,
      accept: [true, false, false, true, false, false],
    },
    pos: circle(6, 250, 145, 165, 105, Math.PI),
  },
  end01: {
    label: 'Termina en 01, recordando dos símbolos',
    dfa: (() => {
      const names = ['ε', '0', '1', '00', '01', '10', '11'];
      const go = (s: string, b: string) => ((s === 'ε' ? '' : s) + b).slice(-2);
      return { n: 7, names, delta: names.map((s) => ['0', '1'].map((b) => names.indexOf(go(s, b)))), start: 0, accept: names.map((s) => s === '01') };
    })(),
    pos: [[70, 145], [185, 70], [185, 220], [315, 35], [315, 135], [440, 85], [380, 245]],
  },
};

const CLASS_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)', 'var(--viz-6)', 'var(--viz-8)'];
const ROUND_COLORS = ['var(--viz-8)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)'];

const runPath = (d: DFA, q: number, z: string) => {
  const path = [q];
  for (const c of z === 'ε' ? '' : z) path.push(d.delta[path[path.length - 1]][Number(c)]);
  return path;
};

export default function MyhillNerodeTable({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<PKey>('ah');
  const P = PRESETS[key];
  const d = P.dfa;
  const names = d.names;
  const fill = useMemo(() => tableFill(d), [d]);
  const reach = useMemo(() => reachable(d), [d]);
  const total = fill.rounds + 3; // vacío, rondas 0..R, fusión
  const stepper = useStepper(total, { interval: 1100, startAtEnd: true });
  const [sel, setSel] = useState<[number, number] | null>(null);
  const [wrapRef, width] = useWidth<HTMLDivElement>(560);
  const narrow = width < 520;

  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(total - 1);
    // casilla inicial: un par marcado en la última ronda (el más interesante)
    let best: [number, number] | null = null;
    for (let i = 0; i < d.n; i++) for (let j = 0; j < i; j++) if (fill.round[i][j] === fill.rounds) best = best ?? [i, j];
    setSel(best);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const s = Math.min(stepper.step, total - 1);
  const merged = s === total - 1;
  const shownRound = s - 1; // se muestran las marcas de rondas ≤ shownRound
  const isMarked = (i: number, j: number) => fill.round[i][j] >= 0 && fill.round[i][j] <= shownRound;
  const nPairs = (d.n * (d.n - 1)) / 2;
  let nMarked = 0;
  for (let i = 0; i < d.n; i++) for (let j = 0; j < i; j++) if (isMarked(i, j)) nMarked++;
  const newThisRound = shownRound >= 0 ? fill.round.flat().filter((r) => r === shownRound).length : 0;

  // clases (solo estados alcanzables cuentan para el DFA mínimo)
  const reps = [...new Set(fill.cls)];
  const classIdx = (q: number) => reps.indexOf(fill.cls[q]);
  const reachReps = reps.filter((r) => names.some((_, q) => reach[q] && fill.cls[q] === r));

  const selPair = sel && sel[0] < d.n ? sel : null;
  const selRound = selPair ? fill.round[selPair[0]][selPair[1]] : -1;
  const selShown = selPair ? isMarked(selPair[0], selPair[1]) : false;
  const z = selPair ? fill.suffix[selPair[0]][selPair[1]] : '';

  const nodeStyle = (q: number) => {
    const inSel = selPair && (selPair[0] === q || selPair[1] === q);
    const c = merged ? CLASS_COLORS[classIdx(q) % CLASS_COLORS.length] : undefined;
    return {
      fill: c,
      fillOpacity: c ? (reach[q] ? 0.28 : 0.08) : undefined,
      stroke: c ?? (reach[q] ? undefined : 'var(--ink-3)'),
      strokeWidth: c ? 2.4 : undefined,
      ring: inSel ? 'var(--accent)' : !reach[q] ? 'var(--ink-3)' : undefined,
      ringDash: !inSel && !reach[q],
    };
  };

  // aristas del DFA original; si hay un par seleccionado y marcado, se resaltan las dos ejecuciones del sufijo
  const hot = new Map<string, string>();
  if (selPair && selShown) {
    const [p, q] = selPair;
    const pa = runPath(d, p, z);
    const pb = runPath(d, q, z);
    for (let t = 1; t < pa.length; t++) hot.set(`${pa[t - 1]}>${pa[t]}`, 'var(--viz-2)');
    for (let t = 1; t < pb.length; t++) hot.set(`${pb[t - 1]}>${pb[t]}`, hot.has(`${pb[t - 1]}>${pb[t]}`) ? 'var(--ink-2)' : 'var(--viz-3)');
  }
  const baseEdges = groupEdges(d.delta.flatMap((row, q) => row.map((t, b) => ({ from: q, to: t, sym: String(b) }))));
  const edges: DiagEdge[] = baseEdges.map((e) => {
    const h = hot.get(`${e.from}>${e.to}`);
    return h ? { ...e, color: h, width: 3 } : e;
  });

  // DFA mínimo: una clase por representante alcanzable
  const minNames = reachReps.map((r) => names.filter((_, q) => fill.cls[q] === r && reach[q]).join(','));
  const minPos = circle(reachReps.length, 250, 112, reachReps.length > 3 ? 170 : 150, 72, Math.PI);
  const minEdges = groupEdges(
    reachReps.flatMap((r, i) => [0, 1].map((b) => ({ from: i, to: reachReps.indexOf(fill.cls[d.delta[r][b]]), sym: String(b) }))),
  );
  const minStart = reachReps.indexOf(fill.cls[d.start]);
  const minAccept = reachReps.map((r) => d.accept[r]);

  const cellW = narrow ? 30 : 34;
  const table = (
    <div style={{ minWidth: 0, overflowX: 'auto' }}>
      <div
        role="grid"
        aria-label={en ? 'Table of state pairs' : 'Tabla de pares de estados'}
        style={{ display: 'grid', gridTemplateColumns: `26px repeat(${d.n - 1}, ${cellW}px)`, gap: 2, width: 'max-content', margin: '0 auto' }}
      >
        {Array.from({ length: d.n - 1 }, (_, ii) => {
          const i = ii + 1;
          return [
            <span key={`h${i}`} style={{ font: '650 12px var(--font-sans)', color: 'var(--ink-2)', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', paddingRight: 4 }}>
              {names[i]}
            </span>,
            ...Array.from({ length: d.n - 1 }, (_, j) => {
              if (j >= i) return <span key={`c${i}-${j}`} />;
              const m = isMarked(i, j);
              const r = fill.round[i][j];
              const on = selPair && selPair[0] === i && selPair[1] === j;
              const fresh = m && r === shownRound;
              const eq = merged && r < 0;
              return (
                <button
                  key={`c${i}-${j}`}
                  type="button"
                  onClick={() => setSel([i, j])}
                  aria-label={en ? `pair ${names[i]}, ${names[j]}: ${m ? `distinguished by ${fill.suffix[i][j]}` : eq ? 'equivalent' : 'unmarked'}` : `par ${names[i]}, ${names[j]}: ${m ? `distinguidos por ${fill.suffix[i][j]}` : eq ? 'equivalentes' : 'sin marcar'}`}
                  style={{
                    height: 30,
                    padding: 0,
                    borderRadius: 4,
                    cursor: 'pointer',
                    border: on ? '2px solid var(--accent)' : fresh ? `2px solid ${ROUND_COLORS[r % ROUND_COLORS.length]}` : '1px solid var(--line)',
                    background: m ? `color-mix(in srgb, ${ROUND_COLORS[r % ROUND_COLORS.length]} 24%, var(--viz-surface))` : eq ? 'var(--accent-soft)' : 'var(--viz-surface)',
                    color: 'var(--ink)',
                    font: `650 ${m && fill.suffix[i][j].length > 2 ? 10 : 12}px var(--font-mono)`,
                  }}
                >
                  {m ? fill.suffix[i][j] : eq ? '≡' : ''}
                </button>
              );
            }),
          ];
        })}
        <span />
        {Array.from({ length: d.n - 1 }, (_, j) => (
          <span key={`f${j}`} style={{ font: '650 12px var(--font-sans)', color: 'var(--ink-2)', textAlign: 'center' }}>
            {names[j]}
          </span>
        ))}
      </div>
    </div>
  );

  const stepLabel = (k: number) => (k === 0 ? (en ? 'empty table' : 'tabla vacía') : k === total - 1 ? (en ? 'merge' : 'fusión') : en ? `round ${k - 1}` : `ronda ${k - 1}`);

  const pairText = (() => {
    if (!selPair) return null;
    const [p, q] = selPair;
    if (selRound < 0) {
      if (!merged) return en ? `${names[p]} and ${names[q]}: unmarked so far.` : `${names[p]} y ${names[q]}: sin marcar por ahora.`;
      return en ? `${names[p]} ≡ ${names[q]}: no round separated them, so no suffix distinguishes them. They merge.` : `${names[p]} ≡ ${names[q]}: ninguna ronda los ha separado, así que ningún sufijo los distingue. Se fusionan.`;
    }
    if (!selShown) return en ? `${names[p]} and ${names[q]} will be marked in round ${selRound}.` : `${names[p]} y ${names[q]}: se marcarán en la ronda ${selRound}.`;
    const pa = runPath(d, p, z);
    const pb = runPath(d, q, z);
    const path = (xs: number[]) => xs.map((x) => names[x]).join(' → ');
    return en ? `Suffix $z = ${z === 'ε' ? '\\varepsilon' : z}$ (round ${selRound}). From ${names[p]}: ${path(pa)}, ${d.accept[pa[pa.length - 1]] ? 'accepts' : 'rejects'}. From ${names[q]}: ${path(pb)}, ${d.accept[pb[pb.length - 1]] ? 'accepts' : 'rejects'}.` : `Sufijo $z = ${z === 'ε' ? '\\varepsilon' : z}$ (ronda ${selRound}). Desde ${names[p]}: ${path(pa)}, ${d.accept[pa[pa.length - 1]] ? 'acepta' : 'rechaza'}. Desde ${names[q]}: ${path(pb)}, ${d.accept[pb[pb.length - 1]] ? 'acepta' : 'rechaza'}.`;
  })();

  const unreachable = names.filter((_, q) => !reach[q]);

  return (
    <Widget
      locale={locale}
      onReset={() => setKey('ah')}
      hint={en ? 'Play through the rounds. Select a cell to see the distinguishing suffix and the two runs that prove it.' : 'Reproduce las rondas. Pulsa una casilla para ver el sufijo que distingue el par y las dos ejecuciones que lo prueban.'}
      controls={
        <Select
          label="DFA"
          value={key}
          options={(Object.keys(PRESETS) as PKey[]).map((k) => ({ value: k, label: en ? ({ ah: 'Eight states, A to H', mod6: 'Remainders modulo 6; accepts multiples of 3', end01: 'Ends in 01, remembering two symbols' } satisfies Record<PKey, string>)[k] : PRESETS[k].label }))}
          onChange={setKey}
        />
      }
      readouts={
        <>
          <Readout label={en ? 'Step' : 'Paso'} value={stepLabel(s)} emphasis />
          <Readout label={en ? 'Marked pairs' : 'Pares marcados'} value={en ? `${nMarked} of ${nPairs}` : `${nMarked} de ${nPairs}`} />
          {shownRound >= 0 && !merged && <Readout label={en ? 'Marked in this round' : 'Marcados en esta ronda'} value={String(newThisRound)} />}
          <Readout label={en ? 'Unreachable from the start state' : 'Inalcanzables desde el inicial'} value={unreachable.length ? unreachable.join(', ') : (en ? 'none' : 'ninguno')} />
          {merged && <Readout label={en ? 'States in the minimal DFA' : 'Estados del DFA mínimo'} value={en ? `${reachReps.length} (of ${d.n})` : `${reachReps.length} (de ${d.n})`} emphasis />}
          {pairText && (
            <Callout tone={selRound >= 0 && selShown ? 'info' : merged ? 'good' : 'info'}>
              <RichText text={pairText} />
            </Callout>
          )}
          {s === total - 2 && (
            <Callout tone="info">
              <RichText text={newThisRound === 0 ? (en ? 'This round marked no pairs, so the algorithm terminates.' : 'Esta ronda no ha marcado nada: el algoritmo termina.') : (en ? 'The next round marks no new pairs, so the algorithm terminates there.' : 'La ronda siguiente no marcará ningún par nuevo: el algoritmo termina ahí.')} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0, display: 'grid', gap: '0.6rem', gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <div style={{ display: 'grid', gap: '0.6rem', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', alignItems: 'center' }}>
          <StateDiagram W={500} H={290} pos={P.pos} names={names} start={d.start} accept={d.accept} edges={edges} R={narrow ? 22 : 19} fs={narrow ? 1.2 : 1} nodeStyle={nodeStyle} ariaLabel="DFA original" />
          {table}
        </div>
        <Player locale={locale} stepper={stepper} label={stepLabel} />
        {merged && (
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.2rem' }}>
              {en ? 'Minimal DFA: one class per group of reachable equivalent states (same color above)' : 'DFA mínimo: una clase por grupo de estados equivalentes alcanzables (mismo color arriba)'}
            </div>
            <StateDiagram
              W={500}
              H={225}
              pos={minPos}
              names={minNames}
              start={minStart}
              accept={minAccept}
              edges={minEdges}
              R={minNames.some((x) => x.length > 3) ? 27 : 22}
              fs={narrow ? 1.2 : 1}
              nodeStyle={(i) => ({ fill: CLASS_COLORS[reps.indexOf(reachReps[i]) % CLASS_COLORS.length], fillOpacity: 0.28, stroke: CLASS_COLORS[reps.indexOf(reachReps[i]) % CLASS_COLORS.length], strokeWidth: 2.4 })}
              ariaLabel={en ? 'Minimal DFA' : 'DFA mínimo'}
            />
          </div>
        )}
        <Legend
          items={[
            { label: en ? 'cell: distinguishing suffix (color: marking round)' : 'casilla: sufijo que distingue el par (color: ronda en que se marca)', color: ROUND_COLORS[0], kind: 'area' },
            { label: en ? 'suffix run from the row state' : 'ejecución del sufijo desde el estado de la fila', color: 'var(--viz-2)', kind: 'line' },
            { label: en ? 'run from the column state' : 'desde el de la columna', color: 'var(--viz-3)', kind: 'line' },
            { label: en ? 'dashed ring: unreachable' : 'anillo discontinuo: inalcanzable', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
