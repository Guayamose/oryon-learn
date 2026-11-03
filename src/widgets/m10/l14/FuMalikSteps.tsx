import { useEffect, useMemo, useState } from 'react';
import { Widget, Player, useStepper, Readout, Callout, Toggle, useNarrow, VIZ } from '@/widgets/kit';
import { PREFS, PEOPLE, SHIFTS, SHIFT_NAME, prefText, fuMalikTrace, bruteOpt, xv } from './lib';

/*
  Interactivo 2 de m10-l14: Fu-Malik paso a paso.
  Pregunta: ¿por qué cada núcleo sube la cota inferior en uno y por qué el primer sat da el óptimo?
  lib.ts (fuMalikTrace) ejecuta Fu-Malik sobre el DPLL con suposiciones y núcleos (el mismo de la celda de la lección):
  tres personas, cuatro turnos, restricciones duras (cada turno, una persona; nadie dobla en un día; todos trabajan) y
  ocho preferencias blandas de peso 1. El óptimo de referencia sale de recorrer las 4096 asignaciones.
*/

const CORE_COLORS = [8, 2, 7, 4, 6, 1, 5, 3].map(VIZ);
const coreColor = (k: number) => CORE_COLORS[k % CORE_COLORS.length];

export default function FuMalikSteps() {
  const narrow = useNarrow();
  const [on, setOn] = useState<boolean[]>(() => PREFS.map(() => true));
  const [minimize, setMinimize] = useState(false);
  const active = useMemo(() => PREFS.map((_, i) => i).filter((i) => on[i]), [on]);
  const trace = useMemo(() => fuMalikTrace(active, minimize), [active, minimize]);
  const opt = useMemo(() => bruteOpt(active), [active]);
  const stepper = useStepper(trace.length + 1, { interval: 1100 });
  // Estado inicial: la primera llamada insatisfacible ya hecha, con su núcleo, sus variables de relajación y su «exactamente una».
  useEffect(() => stepper.setStep(1), []); // eslint-disable-line react-hooks/exhaustive-deps
  const step = Math.min(stepper.step, trace.length);
  const st = step > 0 ? trace[step - 1] : null;
  const final = trace[trace.length - 1];

  // ¿a qué núcleo pertenece cada variable de relajación? (para colorearla)
  const bCore = new Map<number, number>();
  (st?.eo ?? []).forEach((e, k) => e.forEach((b) => bCore.set(b, k)));

  const reset = () => {
    setOn(PREFS.map(() => true));
    setMinimize(false);
    stepper.reset();
  };

  let text = '';
  let tone: 'info' | 'good' | 'warn' = 'info';
  if (!st) {
    text = `Cada preferencia activa lleva un selector y se comprueba con todos los selectores como suposiciones. Cota inferior: 0. El óptimo por fuerza bruta es ${opt ?? 'inexistente'}.`;
  } else if (st.kind === 'unsat') {
    tone = 'warn';
    const k = st.lb;
    text =
      `Llamada insatisfacible. Núcleo ${k}: ${st.core.map((i) => prefText(PREFS[i])).join('; ')}. ` +
      (minimize && st.rawCore.length !== st.core.length ? `El solver devolvió ${st.rawCore.length} preferencias y la minimización deja ${st.core.length}. ` : '') +
      `A cada una se le añade una variable de relajación nueva y, sobre ellas, «exactamente una». Cota inferior: ${k}.`;
  } else if (st.kind === 'sat') {
    tone = 'good';
    text = `Llamada satisfacible tras ${st.lb} núcleos: el coste es ${st.lb}, igual al óptimo por fuerza bruta (${opt}). El modelo final viola exactamente ${st.lb} preferencias: cada grupo «exactamente una» deja pasar una sola.`;
  } else {
    tone = 'warn';
    text = 'El núcleo no contiene ninguna preferencia: las restricciones duras ya son insatisfacibles.';
  }

  const model = st?.kind === 'sat' ? st.model : null;
  const satisfied = (i: number) => {
    if (!model) return null;
    const s = PREFS[i];
    return model[xv(s.p, s.t) - 1] === s.want;
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Reproduce paso a paso. Pulsa una preferencia para quitarla o añadirla; activa la minimización de núcleos y compara."
      controls={
        <>
          <Player stepper={stepper} label={(s) => `${Math.min(s, trace.length)} / ${trace.length}`} />
          <Toggle
            label="Minimizar cada núcleo por eliminación"
            checked={minimize}
            onChange={(b) => {
              setMinimize(b);
              stepper.reset();
            }}
          />
        </>
      }
      readouts={
        <>
          <Readout label="Cota inferior (núcleos)" value={`${st ? st.lb : 0}`} emphasis color={VIZ(8)} />
          <Readout label="Óptimo por fuerza bruta" value={opt === null ? 'sin solución' : `${opt}`} color="var(--ink-2)" />
          <Readout label="Llamadas al solver" value={`${st ? st.calls : 0} (en total ${final.calls})`} />
          <Readout label="Variables de relajación" value={`${st ? st.eo.reduce((a, e) => a + e.length, 0) : 0}`} />
        </>
      }
    >
      <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <Callout tone={tone}>{text}</Callout>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.6fr) minmax(0, 1fr)', gap: 12, minWidth: 0 }}>
          <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
            <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)' }}>Cláusulas blandas (peso 1) con sus variables de relajación</div>
            {PREFS.map((p, i) => {
              const inCore = st?.kind === 'unsat' && st.core.includes(i);
              const col = inCore ? coreColor(st!.lb - 1) : 'var(--viz-grid)';
              const sat = satisfied(i);
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={on[i]}
                  onClick={() => {
                    setOn((o) => o.map((v, k) => (k === i ? !v : v)));
                    stepper.reset();
                  }}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '3px 6px',
                    padding: '4px 7px',
                    borderRadius: 6,
                    border: `${inCore ? 2 : 1}px solid ${col}`,
                    background: inCore ? `color-mix(in srgb, ${col} 13%, var(--viz-surface))` : 'var(--viz-surface)',
                    opacity: on[i] ? 1 : 0.45,
                    textAlign: 'left',
                    cursor: 'pointer',
                    color: 'var(--ink)',
                    font: '13px var(--font-sans)',
                    minWidth: 0,
                  }}
                >
                  <span style={{ fontWeight: 700, color: 'var(--ink-2)', width: 22 }}>s{i + 1}</span>
                  <span style={{ textDecoration: on[i] ? 'none' : 'line-through' }}>{prefText(p)}</span>
                  {(st?.relax[i] ?? []).map((b) => (
                    <span
                      key={b}
                      style={{
                        font: '600 11.5px var(--font-mono)',
                        padding: '0 5px',
                        borderRadius: 4,
                        color: 'var(--ink)',
                        background: `color-mix(in srgb, ${coreColor(bCore.get(b) ?? 0)} 24%, var(--viz-surface))`,
                        border: `1px solid ${coreColor(bCore.get(b) ?? 0)}`,
                      }}
                    >
                      ∨ b{b}
                    </span>
                  ))}
                  {sat !== null && (
                    <span style={{ marginLeft: 'auto', font: '600 12px var(--font-sans)', color: sat ? VIZ(3) : VIZ(8) }}>{sat ? 'cumplida' : 'violada'}</span>
                  )}
                </button>
              );
            })}
          </div>
          <div style={{ minWidth: 0, display: 'grid', gap: 10, alignContent: 'start' }}>
            <div>
              <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 3 }}>Restricciones duras añadidas</div>
              {(st?.eo ?? []).length === 0 && <div style={{ font: '12.5px var(--font-sans)', color: 'var(--ink-3)' }}>ninguna todavía</div>}
              {(st?.eo ?? []).map((e, k) => (
                <div key={k} style={{ font: '12.5px var(--font-mono)', color: coreColor(k), fontWeight: 600 }}>
                  exactamente una de {'{'}
                  {e.map((b) => `b${b}`).join(', ')}
                  {'}'}
                </div>
              ))}
            </div>
            <div>
              <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 3 }}>Cuadrante {model ? 'del modelo final' : '(al terminar)'}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 3 }}>
                {SHIFTS.map((t, ti) => {
                  const who = model ? PEOPLE.findIndex((_, p) => model[xv(p, ti) - 1]) : -1;
                  return (
                    <div key={t} style={{ border: '1px solid var(--viz-grid)', borderRadius: 5, padding: '3px 4px', textAlign: 'center', minWidth: 0 }}>
                      <div style={{ font: '10.5px var(--font-sans)', color: 'var(--ink-3)' }}>{SHIFT_NAME[t]}</div>
                      <div style={{ font: '600 13px var(--font-sans)', color: who >= 0 ? 'var(--ink)' : 'var(--ink-3)' }}>{who >= 0 ? PEOPLE[who] : '?'}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Widget>
  );
}
