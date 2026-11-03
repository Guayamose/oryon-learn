import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Widget, Player, useStepper, Readout, Callout, Toggle, Select, Legend, useNarrow, VIZ, rng } from '@/widgets/kit';
import { cdclReplay, php, litName, clauseText, type Clause, type ReplayEvent } from './lib';

/*
  Interactivo 2 de m10-l12: la vida de un CDCL.
  Pregunta: ¿qué hace un CDCL entre un conflicto y el siguiente, y qué cambian VSIDS y los reinicios?
  lib.ts (cdclReplay) ejecuta un CDCL completo (propagación, análisis 1-UIP, salto no cronológico, VSIDS con
  decaimiento 0.95, guardado de fase y reinicios de Luby) y guarda una foto tras cada paso. El reproductor recorre las
  fotos: trail por niveles, cláusula en conflicto o aprendida, actividades VSIDS y lista de aprendidas con su LBD.
*/

type InstKey = 'php43' | 'php54' | 'rand';
function randomInstance(): { n: number; F: Clause[] } {
  const r = rng(31);
  const n = 14;
  const F: Clause[] = [];
  for (let i = 0; i < 58; i++) {
    const vs: number[] = [];
    while (vs.length < 3) {
      const v = 1 + Math.floor(r.uniform() * n);
      if (!vs.includes(v)) vs.push(v);
    }
    F.push(vs.map((v) => (r.uniform() < 0.5 ? v : -v)));
  }
  return { n, F };
}
const INSTANCES: Record<InstKey, { label: string; make: () => { n: number; F: Clause[] } }> = {
  php43: { label: 'Palomar 4 en 3', make: () => php(4, 3) },
  php54: { label: 'Palomar 5 en 4', make: () => php(5, 4) },
  rand: { label: '3-SAT aleatoria (14 var.)', make: randomInstance },
};

const levelColor = (lvl: number) => (lvl === 0 ? 'var(--ink-3)' : VIZ([1, 3, 2, 7, 4, 6, 5][(lvl - 1) % 7]));

export default function CdclReplay() {
  const [inst, setInst] = useState<InstKey>('php43');
  const [vsids, setVsids] = useState(true);
  const [restarts, setRestarts] = useState(false);
  const narrow = useNarrow();

  const { n, F } = useMemo(() => INSTANCES[inst].make(), [inst]);
  const events = useMemo(() => cdclReplay(n, F, { vsids, restarts, lubyUnit: 2 }), [n, F, vsids, restarts]);
  const stepper = useStepper(events.length, { interval: 700 });
  // el estado inicial ya enseña algo: el primer aprendizaje, con su salto
  const firstLearn = Math.max(0, events.findIndex((e) => e.kind === 'learn'));
  const { setStep, setPlaying } = stepper;
  useEffect(() => {
    setPlaying(false);
    setStep(firstLearn);
  }, [events, firstLearn, setStep, setPlaying]);
  const ev: ReplayEvent = events[Math.min(stepper.step, events.length - 1)];
  const last = events[events.length - 1];

  const reset = () => {
    setInst('php43');
    setVsids(true);
    setRestarts(false);
    setPlaying(false);
    setStep(firstLearn);
  };

  // trail agrupado por niveles
  const levels: ReplayEvent['trail'][] = [];
  ev.trail.forEach((t) => {
    while (levels.length <= t.level) levels.push([]);
    levels[t.level].push(t);
  });
  const maxAct = Math.max(1e-9, ...ev.activity.slice(1));

  const chip = (lit: number, lvl: number, decision: boolean): CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    padding: '1px 5px',
    borderRadius: 5,
    font: `${decision ? 700 : 500} ${narrow ? 11.5 : 12.5}px var(--font-sans)`,
    border: `${decision ? 2.2 : 1}px solid ${levelColor(lvl)}`,
    background: `color-mix(in srgb, ${levelColor(lvl)} ${decision ? 26 : 12}%, var(--viz-surface))`,
    color: 'var(--ink)',
    whiteSpace: 'nowrap',
  });
  const tone = ev.kind === 'conflict' ? 'warn' : ev.kind === 'learn' || ev.kind === 'unsat' || ev.kind === 'sat' ? 'good' : 'info';
  const focusColor = ev.focusKind === 'conflict' ? VIZ(8) : VIZ(5);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Reproduce paso a paso. Cambia la instancia, quita VSIDS o activa los reinicios y compara los totales."
      controls={
        <>
          <Player stepper={stepper} label={(s) => `${s + 1} / ${events.length}`} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', alignItems: 'center' }}>
            <Select
              label="Instancia"
              value={inst}
              options={(Object.keys(INSTANCES) as InstKey[]).map((k) => ({ value: k, label: INSTANCES[k].label }))}
              onChange={(k) => {
                setInst(k);
              }}
            />
            <Toggle
              label="VSIDS (si no, orden fijo $x_1, x_2, \dots$)"
              checked={vsids}
              onChange={(b) => {
                setVsids(b);
              }}
            />
            <Toggle
              label="Reinicios de Luby (unidad: 2 conflictos)"
              checked={restarts}
              onChange={(b) => {
                setRestarts(b);
              }}
            />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="Conflictos · decisiones" value={`${ev.conflicts} · ${ev.decisions}`} emphasis />
          <Readout label="Propagaciones · reinicios" value={`${ev.props} · ${ev.restarts}`} />
          <Readout
            label="Al terminar"
            value={`${last.kind === 'unsat' ? 'insatisfacible' : last.kind === 'sat' ? 'modelo' : 'sin acabar'}: ${last.conflicts} conflictos, ${last.decisions} decisiones`}
            color={VIZ(1)}
          />
        </>
      }
    >
      <div style={{ minWidth: 0, display: 'grid', gap: 10 }}>
        <Callout tone={tone}>{ev.text}</Callout>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>Trail, por niveles de decisión</div>
            <div style={{ display: 'grid', gap: 4 }}>
              {levels.length === 0 && <div style={{ font: '12px var(--font-sans)', color: 'var(--ink-3)' }}>vacío</div>}
              {levels.map((row, lvl) => (
                <div key={lvl} style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', minWidth: 0 }}>
                  <span style={{ width: 52, font: '600 11.5px var(--font-sans)', color: levelColor(lvl) }}>nivel {lvl}</span>
                  {row.length === 0 && <span style={{ font: '11.5px var(--font-sans)', color: 'var(--ink-3)' }}>vacío</span>}
                  {row.map((t, i) => (
                    <span key={i} style={chip(t.lit, lvl, t.decision)} title={t.decision ? 'decisión' : 'propagado'}>
                      {litName(t.lit)}
                    </span>
                  ))}
                </div>
              ))}
            </div>
            {ev.focus && (
              <div style={{ marginTop: 8, font: '12.5px var(--font-sans)', color: 'var(--ink-2)' }}>
                <span style={{ fontWeight: 600, color: focusColor }}>{ev.focusKind === 'conflict' ? 'En conflicto: ' : 'Aprendida: '}</span>
                <span style={{ fontFamily: 'var(--font-mono)' }}>({clauseText(ev.focus)})</span>
              </div>
            )}
            <div style={{ marginTop: 8 }}>
              <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 3 }}>Cláusulas aprendidas ({ev.learnt.length})</div>
              <div style={{ display: 'grid', gap: 2, maxHeight: 132, overflowY: 'auto' }}>
                {ev.learnt.length === 0 && <span style={{ font: '11.5px var(--font-sans)', color: 'var(--ink-3)' }}>ninguna todavía</span>}
                {ev.learnt
                  .map((x, i) => ({ ...x, i }))
                  .reverse()
                  .map((x) => (
                    <div key={x.i} style={{ font: `${narrow ? 11 : 11.5}px var(--font-mono)`, color: 'var(--ink-2)', overflowWrap: 'anywhere' }}>
                      <span style={{ color: VIZ(5), fontWeight: 600 }}>A{x.i + 1}</span> ({clauseText(x.clause)}) <span style={{ color: 'var(--ink-3)' }}>LBD {x.lbd}, salto {x.from}→{x.jump}</span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>{vsids ? 'Actividad VSIDS por variable' : 'Sin VSIDS: orden fijo'}</div>
            <div style={{ display: 'grid', gap: 2 }}>
              {Array.from({ length: n }, (_, i) => i + 1).map((v) => {
                const a = ev.activity[v];
                const assigned = ev.trail.find((t) => Math.abs(t.lit) === v);
                const next = ev.nextVar === v;
                return (
                  <div key={v} style={{ display: 'grid', gridTemplateColumns: '34px minmax(0, 1fr) 40px', alignItems: 'center', gap: 4 }}>
                    <span style={{ font: `${next ? 700 : 500} 11.5px var(--font-sans)`, color: next ? VIZ(2) : assigned ? 'var(--ink-3)' : 'var(--ink)' }}>{litName(v)}</span>
                    <div style={{ height: 9, background: 'var(--viz-grid)', borderRadius: 3, overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${(100 * a) / maxAct}%`,
                          height: '100%',
                          background: next ? VIZ(2) : assigned ? levelColor(assigned.level) : VIZ(1),
                          opacity: assigned ? 0.45 : 1,
                        }}
                      />
                    </div>
                    <span style={{ font: '10.5px var(--font-mono)', color: 'var(--ink-3)', textAlign: 'right' }}>{a.toFixed(1)}</span>
                  </div>
                );
              })}
            </div>
            <div style={{ marginTop: 6 }}>
              <Legend
                items={[
                  { label: 'siguiente variable que decidiría', color: VIZ(2), kind: 'area' },
                  { label: 'libre', color: VIZ(1), kind: 'area' },
                  { label: 'asignada (color de su nivel)', color: 'var(--ink-3)', kind: 'area' },
                ]}
              />
            </div>
          </div>
        </div>
      </div>
    </Widget>
  );
}
