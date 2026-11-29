import { useEffect, useMemo, useState } from 'react';
import { Widget, Select, Slider, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, LineChart } from '@/widgets/kit';
import { bitsOf, nthFromEndNFA, subsetSteps, type Auto, type Edge, type Sym } from './lib';
import { StateDiagram, groupEdges } from './diagram';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 2 de m01-l20: construcción de subconjuntos y su explosión.
  Pregunta: ¿cuánto cuesta quitar el no determinismo?
  La animación procesa los subconjuntos en orden de anchura: para cada S calcula ε-clausura(mover(S, 0)) y
  ε-clausura(mover(S, 1)) y añade los que son nuevos. Con la familia «el n-ésimo símbolo desde el final es 1» el NFA
  de n + 1 estados produce 2^n subconjuntos alcanzables, y cada uno resulta ser «los últimos n símbolos leídos».
  El segundo ejemplo tiene transiciones ε: la clausura es la que hace funcionar la unión.
*/

type Fam = 'nth' | 'union';

const W = 520;
const ZERO = 'var(--viz-2)';
const ONE = 'var(--viz-3)';
const CUR = 'var(--viz-1)';

const E = (from: number, to: number, sym: Sym): Edge => ({ from, to, sym });
const UNION: Auto = {
  pos: [[55, 150], [175, 65], [335, 65], [175, 238], [335, 238], [465, 150]],
  names: ['s', 'a₀', 'a₁', 'b₀', 'b₁', 'b₂'],
  start: 0,
  accept: [false, true, false, true, false, false],
  edges: [E(0, 1, 'ε'), E(0, 3, 'ε'), E(1, 2, '0'), E(2, 1, '0'), E(1, 1, '1'), E(2, 2, '1'), E(3, 4, '1'), E(4, 5, '1'), E(5, 3, '1'), E(3, 3, '0'), E(4, 4, '0'), E(5, 5, '0')],
};

export default function SubsetConstruction({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [fam, setFam] = useState<Fam>('nth');
  const [n, setN] = useState(3);
  const [wrapRef, width] = useWidth<HTMLDivElement>(560);
  const narrow = width < 470;

  const nfa: Auto = useMemo(() => {
    if (fam === 'union') return UNION;
    const a = nthFromEndNFA(n, W, 62);
    return { ...a, names: a.pos.map((_, i) => `q${i}`) };
  }, [fam, n]);
  const names = nfa.names!;
  const steps = useMemo(() => subsetSteps(nfa), [nfa]);
  const stepper = useStepper(steps.length, { interval: fam === 'nth' && n >= 5 ? 260 : 650, startAtEnd: true });
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(steps.length - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps]);
  const st = steps[Math.min(stepper.step, steps.length - 1)];
  const curS = st.current >= 0 ? st.found[st.current] : -1;
  const processed = st.current + 1;
  const total = steps[steps.length - 1].found.length;
  const done = processed === total;

  const setTex = (m: number) => (m === 0 ? '∅' : `{${bitsOf(m).map((i) => names[i]).join(',')}}`);
  /** en la familia n-ésimo: los últimos n símbolos que codifica el subconjunto (q_i ∈ S ⟺ el i-ésimo desde el final es 1) */
  const lastBits = (m: number) => {
    let s = '';
    for (let i = n; i >= 1; i--) s += (m >> i) & 1 ? '1' : '0';
    return s;
  };

  const nodeStyle = (i: number) => {
    const inCur = curS >= 0 && (curS >> i) & 1;
    const in0 = st.succ && (st.succ[0] >> i) & 1;
    const in1 = st.succ && (st.succ[1] >> i) & 1;
    const initial = st.current < 0 && (st.found[0] >> i) & 1;
    return {
      fill: inCur || initial ? CUR : undefined,
      fillOpacity: inCur || initial ? 0.25 : undefined,
      stroke: inCur || initial ? CUR : undefined,
      strokeWidth: inCur || initial ? 2.6 : undefined,
      ring: in0 && in1 ? 'var(--ink-2)' : in0 ? ZERO : in1 ? ONE : undefined,
      ringDash: !!(in0 && in1),
    };
  };

  const H = fam === 'nth' ? 112 : 300;
  const R = narrow ? (fam === 'nth' && n >= 5 ? 19 : 23) : fam === 'nth' && n >= 5 ? 16 : 18;
  const fs = narrow ? 1.25 : 1;

  /* ---------- fichas del DFA ---------- */
  const k = names.length;
  const cell = narrow ? (k > 6 ? 7 : 9) : k > 6 ? 8 : 10;
  const chips = st.found.map((S, idx) => {
    const isCur = idx === st.current;
    const isSucc0 = st.succ && S === st.succ[0];
    const isSucc1 = st.succ && S === st.succ[1];
    const pending = idx > st.current;
    const isNew = (isSucc0 && st.fresh[0]) || (isSucc1 && st.fresh[1]);
    const border = isCur ? `2.5px solid ${CUR}` : isSucc0 && isSucc1 ? '2.5px dashed var(--ink-2)' : isSucc0 ? `2.5px solid ${ZERO}` : isSucc1 ? `2.5px solid ${ONE}` : pending ? '1.5px dashed var(--ink-3)' : '1px solid var(--line)';
    const acc = nfa.accept.some((f, i) => f && (S >> i) & 1);
    return (
      <div
        key={S}
        title={setTex(S)}
        style={{
          border,
          borderRadius: 7,
          padding: '4px 5px 3px',
          background: acc ? 'var(--accent-soft)' : 'var(--viz-surface)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 2,
          minWidth: 0,
          position: 'relative',
        }}
      >
        <div style={{ display: 'flex', gap: 1 }}>
          {names.map((_, i) => (
            <span key={i} style={{ width: cell, height: cell, borderRadius: 2, background: (S >> i) & 1 ? CUR : 'transparent', border: '1px solid var(--ink-3)', opacity: (S >> i) & 1 ? 0.85 : 0.5 }} />
          ))}
        </div>
        <span style={{ font: `600 ${narrow ? 10 : 10.5}px var(--font-mono)`, color: 'var(--ink-2)', whiteSpace: 'nowrap' }}>{fam === 'nth' ? `…${lastBits(S)}` : setTex(S)}</span>
        {isNew && (
          <span style={{ position: 'absolute', top: -8, right: -6, font: '700 9px var(--font-sans)', background: 'var(--ink)', color: 'var(--bg)', borderRadius: 6, padding: '1px 4px' }}>{en ? 'new' : 'nuevo'}</span>
        )}
      </div>
    );
  });

  const rows = st.rows.slice(-6);
  const tableEl = (
    <div style={{ minWidth: 0, overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', font: `${narrow ? 11 : 12}px var(--font-mono)`, color: 'var(--ink)', width: '100%' }}>
        <thead>
          <tr style={{ color: 'var(--ink-3)', font: '600 11px var(--font-sans)' }}>
            <th style={{ textAlign: 'left', padding: '2px 6px' }}>{en ? 'DFA state (subset)' : 'estado del DFA (subconjunto)'}</th>
            <th style={{ textAlign: 'left', padding: '2px 6px', color: ZERO }}>{en ? 'on 0' : 'con 0'}</th>
            <th style={{ textAlign: 'left', padding: '2px 6px', color: ONE }}>{en ? 'on 1' : 'con 1'}</th>
          </tr>
        </thead>
        <tbody>
          {st.rows.length > rows.length && (
            <tr>
              <td colSpan={3} style={{ padding: '1px 6px', color: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>
                … {st.rows.length - rows.length} {en ? 'earlier rows' : 'filas anteriores'}
              </td>
            </tr>
          )}
          {rows.map(([S, a, b], i) => (
            <tr key={S} style={{ background: i === rows.length - 1 && st.current >= 0 ? 'var(--accent-soft)' : undefined }}>
              <td style={{ padding: '1px 6px', whiteSpace: 'nowrap' }}>{setTex(S)}</td>
              <td style={{ padding: '1px 6px', whiteSpace: 'nowrap' }}>{setTex(a)}</td>
              <td style={{ padding: '1px 6px', whiteSpace: 'nowrap' }}>{setTex(b)}</td>
            </tr>
          ))}
          {st.rows.length === 0 && (
            <tr>
              <td colSpan={3} style={{ padding: '2px 6px', color: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>
                {en ? 'Initial state: the ε-closure of ' : 'Estado inicial: la ε-clausura de '}{names[nfa.start]}, {setTex(st.found[0])}.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );

  const growthChart =
    fam === 'nth' ? (
      <div style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.2rem 0 0.1rem' }}>{en ? 'States versus n (logarithmic scale)' : 'Estados frente a n (escala logarítmica)'}</div>
        <LineChart
          height={170}
          series={[
            { name: 'NFA: n + 1', points: Array.from({ length: 12 }, (_, i) => [i + 1, i + 2] as [number, number]), color: 'var(--ink-2)' },
            { name: en ? 'Minimal DFA: 2ⁿ' : 'DFA mínimo: 2ⁿ', points: Array.from({ length: 12 }, (_, i) => [i + 1, 2 ** (i + 1)] as [number, number]), color: CUR },
          ]}
          x={{ label: 'n', domain: [1, 12] }}
          y={{ log: true, domain: [1, 5000] }}
          marker={n}
          endDots={false}
        />
      </div>
    ) : null;

  const curLabel =
    st.current < 0
      ? (en ? 'start: only the ε-closure of the initial state is known' : 'inicio: solo se conoce la ε-clausura del estado inicial')
      : (en ? `${setTex(curS)}: on 0 → ${setTex(st.succ![0])}; on 1 → ${setTex(st.succ![1])}` : `${setTex(curS)}: con 0 → ${setTex(st.succ![0])}; con 1 → ${setTex(st.succ![1])}`);
  const sup = (k: number) => String(k).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setFam('nth');
        setN(3);
      }}
      hint={en ? 'Play the animation. Each step takes a pending subset (blue) and computes its successors on 0 (orange) and 1 (aqua).' : 'Reproduce la animación: en cada paso se toma un subconjunto pendiente (azul) y se calculan sus sucesores con 0 (naranja) y con 1 (aguamarina).'}
      controls={
        <>
          <Select
            label="NFA"
            value={fam}
            options={[
              { value: 'nth', label: en ? 'The nth symbol from the end is 1' : 'El n-ésimo desde el final es 1' },
              { value: 'union', label: en ? 'Union with ε: even zeros or a multiple of 3 ones' : 'Unión con ε: ceros pares o unos múltiplo de 3' },
            ]}
            onChange={setFam}
          />
          {fam === 'nth' && <Slider label="$n$" value={n} min={1} max={6} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(v)} />}
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'NFA states' : 'Estados del NFA'} value={String(names.length)} />
          <Readout label={en ? 'Subsets discovered' : 'Subconjuntos descubiertos'} value={`${st.found.length}`} emphasis />
          <Readout label={en ? 'Processed · pending' : 'Procesados · pendientes'} value={`${processed} · ${st.found.length - processed}`} />
          {fam === 'nth' && <Readout label={en ? 'Total when complete' : 'Total al terminar'} value={`${total} = 2${sup(n)}`} />}
          {fam === 'union' && <Readout label={en ? 'Total when complete' : 'Total al terminar'} value={en ? `${total} of 2${sup(names.length)} = ${2 ** names.length}` : `${total} de 2${sup(names.length)} = ${2 ** names.length}`} />}
          <div style={{ minWidth: 0, font: '0.8rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }}>
            <div style={{ color: 'var(--ink-3)', marginBottom: '0.15rem' }}>{en ? 'Current step' : 'Paso actual'}</div>
            <div style={{ font: '0.8rem/1.45 var(--font-mono)', color: 'var(--ink)', overflowWrap: 'anywhere' }}>{curLabel}</div>
          </div>
          {done && fam === 'nth' && (
            <Callout tone="info">
              <RichText text={en ? `Each DFA state contains $q_0$ and every $q_i$ for which the $i$th symbol from the end is 1. The DFA remembers the last ${n} symbols, and cannot forget any of them.` : `Cada estado del DFA contiene $q_0$ y cada $q_i$ tal que el símbolo en la posición $i$ contando desde el final es 1: el DFA recuerda los últimos ${n} símbolos, y no puede olvidar ninguno.`} />
            </Callout>
          )}
          {done && fam === 'union' && (
            <Callout tone="info">
              <RichText text={en ? 'Except for the initial subset, which also contains $s$, every reachable subset contains exactly one $a_i$ and one $b_j$. The DFA is the product of the two automata, with 6 states plus the initial one.' : 'Salvo el inicial, que además contiene a $s$, cada subconjunto alcanzable tiene exactamente un $a_i$ y un $b_j$: el DFA es el producto de los dos autómatas, con 6 estados más el inicial.'} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.55rem' }}>
        <StateDiagram W={W} H={H} pos={nfa.pos} names={names} start={nfa.start} accept={nfa.accept} edges={groupEdges(nfa.edges)} R={R} fs={fs} nodeStyle={nodeStyle} ariaLabel={en ? 'NFA with the current subset of states highlighted' : 'NFA con los estados del subconjunto actual resaltados'} />
        <Player locale={locale} stepper={stepper} label={(s) => (s === 0 ? (en ? 'start' : 'inicio') : `${en ? 'step' : 'paso'} ${s} / ${steps.length - 1}`)} />
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
          <RichText text={fam === 'nth' ? (en ? 'DFA states discovered (each square is an NFA state; below are the last $n$ symbols represented)' : 'Estados del DFA descubiertos (cada casilla es un estado del NFA; debajo, los últimos $n$ símbolos que representa)') : (en ? 'DFA states discovered (each square is an NFA state)' : 'Estados del DFA descubiertos (cada casilla es un estado del NFA)')} />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: narrow ? 5 : 6, minWidth: 0, paddingTop: 4 }}>{chips}</div>
        {tableEl}
        {growthChart}
        <Legend
          items={[
            { label: en ? 'subset being processed' : 'subconjunto que se procesa', color: CUR, kind: 'dot' },
            { label: en ? 'its successor on 0' : 'su sucesor con 0', color: ZERO, kind: 'line' },
            { label: en ? 'its successor on 1' : 'su sucesor con 1', color: ONE, kind: 'line' },
            { label: en ? 'dashed ring: in both successors' : 'anillo discontinuo: en los dos sucesores', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'tinted background: accepting DFA state' : 'fondo tintado: estado de aceptación del DFA', color: 'var(--accent)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
