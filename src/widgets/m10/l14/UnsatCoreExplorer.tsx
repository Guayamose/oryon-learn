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
const RULES_EN = ['The application requires web 2', 'requirements.txt pins orm 1', 'web 2 depends on orm 2', 'web 2 requires Python 3.12', 'The server only has Python 3.8', 'The payments module must be installed', 'The payments module only works with ssl 1', 'Python 3.12 is compiled with ssl 3', 'Security requires ssl 3', 'orm 2 requires Python 3.12'];

export default function UnsatCoreExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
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
    status = en ? `Satisfiable with ${active.length} active rules. One possible installation: ${model!.map((v, k) => k === 4 ? (v ? 'with payments' : 'without payments') : pkgValue(k + 1, v)).join(', ')}.` : `Satisfacible con ${active.length} reglas activas. Una instalación posible: ${model!.map((v, k) => pkgValue(k + 1, v)).join(', ')}.`;
  } else if (step === 0) {
    tone = 'warn';
    status = en ? `Unsatisfiable. Start with the trivial core: all ${active.length} active rules. Replay deletion-based minimization: each step removes a rule and asks whether the rest remains unsatisfiable.` : `Insatisfacible. El punto de partida es el núcleo trivial: las ${active.length} reglas activas. Reproduce la minimización por eliminación: cada paso quita una regla y pregunta al solver si el resto sigue siendo insatisfacible.`;
  } else {
    const r = RULES[last!.test].id;
    tone = last!.withoutSat ? 'info' : 'warn';
    status = last!.withoutSat
      ? (en ? `Step ${step}: without ${r} the rest is satisfiable, so ${r} is essential and stays.` : `Paso ${step}: sin ${r} el resto es satisfacible, así que ${r} es imprescindible y se queda.`)
      : (en ? `Step ${step}: without ${r} the rest remains unsatisfiable, so ${r} is removed from the core.` : `Paso ${step}: sin ${r} el resto sigue siendo insatisfacible, así que ${r} sobra y sale del núcleo.`);
    if (done) status += en ? ` Finished: {${ids(cur)}} is a minimal core (MUS) after ${trace.length} calls, one per rule.` : ` Fin: {${ids(cur)}} es un núcleo mínimo (MUS) tras ${trace.length} llamadas, una por regla.`;
  }

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Toggle rules by pressing them. Replay minimization and change the order: do you get the same core?' : 'Activa o desactiva reglas pulsándolas. Reproduce la minimización y cambia el orden: ¿sale el mismo núcleo?'}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(s) => `${Math.min(s, trace.length)} / ${trace.length}`} />
          <Segmented
            label={en ? 'Deletion order' : 'Orden de la eliminación'}
            value={order}
            options={[
              { value: 'asc', label: en ? 'R1 to R10' : 'de R1 a R10' },
              { value: 'desc', label: en ? 'R10 to R1' : 'de R10 a R1' },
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
          <Readout label={en ? 'Solver calls' : 'Llamadas al solver'} value={sat ? '1' : `${step} ${en ? 'of' : 'de'} ${trace.length}`} emphasis />
          <Readout label={en ? 'Core size' : 'Tamaño del núcleo'} value={sat ? (en ? 'no core' : 'sin núcleo') : `${cur.length}`} color={CORE} />
          <Readout label={en ? 'Distinct minimal cores' : 'Núcleos mínimos distintos'} value={sat ? '0' : `${muses.length}`} />
          <Readout label={en ? 'Minimal repair' : 'Reparación mínima'} value={sat ? (en ? 'nothing to remove' : 'nada que quitar') : `${en ? 'remove' : 'quitar'} ${repairs[0].length} ${en ? 'rule' : 'regla'}${repairs[0].length > 1 ? 's' : ''}`} color={VIZ(3)} />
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
                  {en ? RULES_EN[i] : r.text}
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
                  <div style={{ fontWeight: 600, color: 'var(--ink)', marginBottom: 3 }}>{en ? 'All minimal cores' : 'Todos los núcleos mínimos'} ({muses.length})</div>
                  <div style={{ display: 'grid', gap: 2 }}>
                    {muses.map((m, k) => {
                      const shown = done && m.length === cur.length && m.every((x) => cur.includes(x));
                      return (
                        <div key={k} style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, color: shown ? CORE : 'var(--ink-2)', fontWeight: shown ? 700 : 400 }}>
                          {'{'}
                          {ids(m)}
                          {'}'}
                          {shown ? (en ? '  ← found' : '  ← el hallado') : ''}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--ink)', marginBottom: 3 }}>{en ? 'Minimal repairs' : 'Reparaciones mínimas'}</div>
                  {repairs.map((rp, k) => (
                    <div key={k} style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, color: VIZ(3) }}>
                      {en ? 'remove' : 'quitar'} {'{'}
                      {ids(rp)}
                      {'}'}
                    </div>
                  ))}
                  <div style={{ fontSize: 12, color: 'var(--ink-3)', marginTop: 4 }}>{en ? 'Every repair hits every minimal core: removing one rule from the found core is not enough if others exist.' : 'Cada reparación toca todos los núcleos mínimos: quitar una regla del núcleo hallado no basta si hay otros.'}</div>
                </div>
              </>
            )}
            {sat && <div style={{ color: 'var(--ink-3)' }}>{en ? 'No conflict: there is no core. Re-enable rules to produce one.' : 'Sin conflicto: no hay núcleo. Vuelve a activar reglas para provocarlo.'}</div>}
            <Legend
              items={[
                { label: en ? 'in current core' : 'en el núcleo actual', color: CORE, kind: 'area' },
                { label: en ? 'rule being tested for removal' : 'regla que se prueba a quitar', color: TEST, kind: 'area' },
                { label: en ? 'minimal repair' : 'reparación mínima', color: VIZ(3), kind: 'area' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
