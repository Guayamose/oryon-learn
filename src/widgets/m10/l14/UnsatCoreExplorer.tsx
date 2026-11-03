import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Player, useStepper, Readout, Callout, Segmented, Legend, useNarrow, VIZ } from '@/widgets/kit';
import { RULES, rulesModel, deletionTrace, allMUS, minRepairs, pkgValue } from './lib';

/*
  Interactivo 1 de m10-l14: explorador de núcleos insatisfacibles.
  Pregunta: ¿cómo se explica y se repara un conjunto de reglas contradictorio?
  Diez reglas de dependencias de paquetes sobre cinco variables booleanas (lib.ts, RULES). Todo se calcula en vivo por
  fuerza bruta sobre las 32 asignaciones: satisfacibilidad, la traza de la minimización por eliminación en el orden
  elegido, todos los MUS de las reglas activas y las reparaciones mínimas (los conjuntos de corrección más pequeños).
*/

type Order = 'asc' | 'desc';
const CORE = VIZ(8);
const TEST = VIZ(2);

export default function UnsatCoreExplorer() {
  const narrow = useNarrow();
  const [on, setOn] = useState<boolean[]>(() => RULES.map(() => true));
  const [order, setOrder] = useState<Order>('asc');

  const active = useMemo(() => RULES.map((_, i) => i).filter((i) => on[i]), [on]);
  const model = useMemo(() => rulesModel(active), [active]);
  const sat = model !== null;
  const seq = useMemo(() => (order === 'asc' ? active : [...active].reverse()), [active, order]);
  const trace = useMemo(() => (sat ? [] : deletionTrace(seq)), [seq, sat]);
  const muses = useMemo(() => (sat ? [] : allMUS(active)), [active, sat]);
  const repairs = useMemo(() => (sat ? [] : minRepairs(active)), [active, sat]);
  const stepper = useStepper(trace.length + 1, { interval: 750 });
  const step = Math.min(stepper.step, trace.length);
  const cur = step === 0 ? active : trace[step - 1].core;
  const last = step > 0 ? trace[step - 1] : null;
  const done = !sat && step === trace.length;

  const toggle = (i: number) => {
    setOn((o) => o.map((v, k) => (k === i ? !v : v)));
    stepper.reset();
  };
  const reset = () => {
    setOn(RULES.map(() => true));
    setOrder('asc');
    stepper.reset();
  };
  const ids = (xs: number[]) => xs.map((i) => RULES[i].id).join(', ');

  const row = (i: number): CSSProperties => {
    const inCore = !sat && on[i] && cur.includes(i);
    const testing = last !== null && last.test === i;
    return {
      display: 'grid',
      gridTemplateColumns: narrow ? '30px 40px minmax(0, 1fr)' : '30px 40px minmax(0, 1fr) minmax(0, 0.7fr)',
      alignItems: 'center',
      gap: 6,
      padding: '4px 6px',
      borderRadius: 6,
      border: `${testing ? 2 : 1}px solid ${testing ? TEST : inCore ? CORE : 'var(--viz-grid)'}`,
      background: inCore ? `color-mix(in srgb, ${CORE} 12%, var(--viz-surface))` : 'var(--viz-surface)',
      opacity: on[i] ? 1 : 0.5,
      minWidth: 0,
    };
  };

  let status = '';
  let tone: 'info' | 'good' | 'warn' = 'info';
  if (sat) {
    tone = 'good';
    status = `Satisfacible con ${active.length} reglas activas. Una instalación posible: ${model!.map((v, k) => pkgValue(k + 1, v)).join(', ')}.`;
  } else if (step === 0) {
    tone = 'warn';
    status = `Insatisfacible. El punto de partida es el núcleo trivial: las ${active.length} reglas activas. Reproduce la minimización por eliminación: cada paso quita una regla y pregunta al solver si el resto sigue siendo insatisfacible.`;
  } else {
    const r = RULES[last!.test].id;
    tone = last!.withoutSat ? 'info' : 'warn';
    status = last!.withoutSat
      ? `Paso ${step}: sin ${r} el resto es satisfacible, así que ${r} es imprescindible y se queda.`
      : `Paso ${step}: sin ${r} el resto sigue siendo insatisfacible, así que ${r} sobra y sale del núcleo.`;
    if (done) status += ` Fin: {${ids(cur)}} es un núcleo mínimo (MUS) tras ${trace.length} llamadas, una por regla.`;
  }

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Activa o desactiva reglas pulsándolas. Reproduce la minimización y cambia el orden: ¿sale el mismo núcleo?"
      controls={
        <>
          <Player stepper={stepper} label={(s) => `${Math.min(s, trace.length)} / ${trace.length}`} />
          <Segmented
            label="Orden de la eliminación"
            value={order}
            options={[
              { value: 'asc', label: 'de R1 a R10' },
              { value: 'desc', label: 'de R10 a R1' },
            ]}
            onChange={(v) => {
              setOrder(v);
              stepper.reset();
            }}
          />
        </>
      }
      readouts={
        <>
          <Readout label="Llamadas al solver" value={sat ? '1' : `${step} de ${trace.length}`} emphasis />
          <Readout label="Tamaño del núcleo" value={sat ? 'sin núcleo' : `${cur.length}`} color={CORE} />
          <Readout label="Núcleos mínimos distintos" value={sat ? '0' : `${muses.length}`} />
          <Readout label="Reparación mínima" value={sat ? 'nada que quitar' : `quitar ${repairs[0].length} regla${repairs[0].length > 1 ? 's' : ''}`} color={VIZ(3)} />
        </>
      }
    >
      <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <Callout tone={tone}>{status}</Callout>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.5fr) minmax(0, 1fr)', gap: 12, minWidth: 0 }}>
          <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
            {RULES.map((r, i) => (
              <button
                key={r.id}
                type="button"
                onClick={() => toggle(i)}
                aria-pressed={on[i]}
                style={{ ...row(i), cursor: 'pointer', textAlign: 'left', color: 'var(--ink)', font: '13px var(--font-sans)' }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: 4,
                    border: '1.5px solid var(--ink-3)',
                    background: on[i] ? 'var(--ink-2)' : 'transparent',
                    display: 'inline-block',
                  }}
                />
                <span style={{ fontWeight: 700, color: !sat && on[i] && cur.includes(i) ? CORE : 'var(--ink-2)' }}>{r.id}</span>
                <span style={{ minWidth: 0, textDecoration: on[i] ? 'none' : 'line-through' }}>
                  {r.text}
                  {narrow && <span style={{ display: 'block', font: '11.5px var(--font-mono)', color: 'var(--ink-3)' }}>{r.formula}</span>}
                </span>
                {!narrow && <span style={{ font: '12px var(--font-mono)', color: 'var(--ink-3)', minWidth: 0, overflowWrap: 'anywhere' }}>{r.formula}</span>}
              </button>
            ))}
          </div>
          <div style={{ minWidth: 0, display: 'grid', gap: 8, alignContent: 'start', font: '13px var(--font-sans)', color: 'var(--ink-2)' }}>
            {!sat && (
              <>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--ink)', marginBottom: 3 }}>Todos los núcleos mínimos ({muses.length})</div>
                  <div style={{ display: 'grid', gap: 2 }}>
                    {muses.map((m, k) => {
                      const shown = done && m.length === cur.length && m.every((x) => cur.includes(x));
                      return (
                        <div key={k} style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, color: shown ? CORE : 'var(--ink-2)', fontWeight: shown ? 700 : 400 }}>
                          {'{'}
                          {ids(m)}
                          {'}'}
                          {shown ? '  ← el hallado' : ''}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--ink)', marginBottom: 3 }}>Reparaciones mínimas</div>
                  {repairs.map((rp, k) => (
                    <div key={k} style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, color: VIZ(3) }}>
                      quitar {'{'}
                      {ids(rp)}
                      {'}'}
                    </div>
                  ))}
                  <div style={{ fontSize: 12, color: 'var(--ink-3)', marginTop: 4 }}>Cada reparación toca todos los núcleos mínimos: quitar una regla del núcleo hallado no basta si hay otros.</div>
                </div>
              </>
            )}
            {sat && <div style={{ color: 'var(--ink-3)' }}>Sin conflicto: no hay núcleo. Vuelve a activar reglas para provocarlo.</div>}
            <Legend
              items={[
                { label: 'en el núcleo actual', color: CORE, kind: 'area' },
                { label: 'regla que se prueba a quitar', color: TEST, kind: 'area' },
                { label: 'reparación mínima', color: VIZ(3), kind: 'area' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
