import { useMemo, useState } from 'react';
import { Widget, Toggle, Select, Readout, Callout, ControlGroup, RichText, useNarrow, VIZ } from '@/widgets/kit';
import { shop, CTASKS, PRIMS, initialState, type Facts } from './lib';

/*
  Interactivo 4 de m10-l21: descomposición HTN de la respuesta a un incidente en un equipo (srv).
  Pregunta: ¿cómo convierte un planificador HTN un procedimiento en un plan, qué pasa cuando un método no encaja
  con la situación y qué riesgo tiene un método que da por supuesto algo que no comprueba?
  El lector fija los hechos del incidente y, si quiere, el método de cada tarea; SHOP (lib.ts, la misma
  descomposición y las mismas acciones que el laboratorio HTN de la lección) descompone en orden con retroceso.
*/

const FACTS: { key: keyof Facts; label: string }[] = [
  { key: 'edr', label: 'EDR instalado en el equipo' },
  { key: 'fw', label: 'Firewall de segmento gestionado' },
  { key: 'noCritico', label: 'Se puede apagar (no es crítico)' },
  { key: 'firma', label: 'Firma del malware conocida' },
  { key: 'imagen', label: 'Imagen limpia del sistema' },
  { key: 'copia', label: 'Copia de seguridad de los datos' },
  { key: 'credExpuestas', label: 'Credenciales expuestas' },
];
const DEFAULT: Facts = { edr: false, fw: true, noCritico: true, firma: true, imagen: true, copia: true, credExpuestas: true, copiaComprometida: false };

// estructura del árbol que se dibuja: (sangría, tarea compuesta o primitiva final)
const TREE: { depth: number; kind: 'root' | 'group' | 'task' | 'tail'; id: string; label: string }[] = [
  { depth: 0, kind: 'root', id: 'atender', label: 'atender(srv)' },
  { depth: 1, kind: 'task', id: 'contener', label: 'contener' },
  { depth: 1, kind: 'group', id: 'erradicar', label: 'erradicar: preservar y limpiar' },
  { depth: 2, kind: 'task', id: 'preservar', label: 'preservar evidencia' },
  { depth: 2, kind: 'task', id: 'limpiar', label: 'limpiar' },
  { depth: 1, kind: 'group', id: 'recuperar', label: 'recuperar' },
  { depth: 2, kind: 'task', id: 'credenciales', label: 'credenciales' },
  { depth: 2, kind: 'task', id: 'restaurar', label: 'restaurar datos' },
  { depth: 2, kind: 'task', id: 'encender', label: 'encender' },
  { depth: 2, kind: 'tail', id: 'reconectar', label: 'reconectar' },
  { depth: 2, kind: 'tail', id: 'vigilar', label: 'vigilar' },
];

export default function HtnDecomposition() {
  const [facts, setFacts] = useState<Facts>(DEFAULT);
  const [choice, setChoice] = useState<Record<string, number>>({});
  const [fixed, setFixed] = useState(false);
  const narrow = useNarrow();

  const res = useMemo(() => shop(facts, choice, fixed), [facts, choice, fixed]);
  const reset = () => {
    setFacts(DEFAULT);
    setChoice({});
    setFixed(false);
  };

  // acción primitiva que produjo cada tarea en la rama final
  const prims = res.plan ?? res.failedPlan;
  const primsOf = (id: string) => {
    const t = CTASKS.find((c) => c.id === id);
    if (!t) return [] as string[];
    const m = t.methods(fixed).find((mm) => mm.name === res.methods[id]);
    return m ? m.subtasks.map((k) => PRIMS[k].name) : [];
  };
  const reached = (id: string) => id in res.methods;
  const failHere = (id: string) => !res.plan && res.failAt && (res.failAt.task === CTASKS.find((c) => c.id === id)?.label || res.failAt.task === id);

  const restored = (res.plan ?? []).includes('restaurar_copia');
  const riesgo = facts.copiaComprometida && restored && !fixed;

  return (
    <Widget
      onReset={reset}
      hint="Cambia los hechos del incidente y deja que SHOP elija los métodos (automático) o fuerza tú uno en cada tarea. Prueba después la copia comprometida."
      controls={
        <>
          <ControlGroup title="Situación">
            {FACTS.map((f) => (
              <Toggle key={f.key} label={f.label} checked={facts[f.key]} onChange={(v) => setFacts({ ...facts, [f.key]: v })} />
            ))}
          </ControlGroup>
          <ControlGroup title="Lo que el dominio no modela">
            <Toggle label="La copia también está comprometida" checked={facts.copiaComprometida} onChange={(v) => setFacts({ ...facts, copiaComprometida: v })} color={VIZ(8)} />
            <Toggle label="Método corregido: verificar la copia antes de restaurar" checked={fixed} onChange={(v) => { setFixed(v); setChoice({ ...choice, restaurar: -1 }); }} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="Plan" value={res.plan ? `${res.plan.length} acciones` : 'sin plan'} emphasis />
          <Readout label="Retrocesos" value={String(res.backtracks)} />
          {!res.plan && res.failAt && (
            <Callout tone="warn">
              <RichText text={`Sin plan. La rama más profunda se detuvo en «${res.failAt.task}»: ${res.failAt.why}. Un planificador HTN solo explora lo que describen sus métodos: aquí hay que escalar a una persona.`} />
            </Callout>
          )}
          {riesgo && (
            <Callout tone="warn">
              <RichText text="El plan es válido para el modelo, pero en el mundo real restaura una copia comprometida: el equipo vuelve a la red infectado. El método «desde la copia» daba por supuesto que la copia está limpia y no lo comprueba." />
            </Callout>
          )}
          {res.plan && !riesgo && (
            <Callout tone="good">
              <RichText text={`Plan encontrado${res.backtracks ? ` tras ${res.backtracks} retroceso${res.backtracks > 1 ? 's' : ''}` : ' sin retroceder'}.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ minWidth: 0, font: `${narrow ? 0.8 : 0.86}rem var(--font-sans)`, color: 'var(--ink)' }}>
        {TREE.map((n) => {
          const t = CTASKS.find((c) => c.id === n.id);
          const methods = t ? t.methods(fixed) : [];
          const isTail = n.kind === 'tail';
          const tailIdx = isTail ? prims.indexOf(n.id) : -1;
          const ok = isTail ? tailIdx >= 0 : t ? reached(n.id) && !failHere(n.id) : true;
          const bad = isTail ? !res.plan && res.failAt?.task === 'reconectar' && n.id === 'reconectar' : t ? failHere(n.id) : false;
          const mark = bad ? '✗' : ok && (res.plan || isTail || (t && reached(n.id))) ? '✓' : '·';
          const color = bad ? VIZ(8) : mark === '✓' ? 'var(--status-good)' : 'var(--ink-3)';
          return (
            <div key={n.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', alignItems: 'center', gap: '0.4rem', padding: '0.18rem 0', paddingLeft: `${n.depth * (narrow ? 0.9 : 1.3)}rem`, borderBottom: '1px solid var(--line)', minWidth: 0 }}>
              <div style={{ minWidth: 0 }}>
                <span style={{ color, fontWeight: 700, marginRight: '0.35rem' }}>{mark}</span>
                <span style={{ fontWeight: n.kind === 'tail' ? 400 : 650, fontFamily: isTail ? 'var(--font-mono)' : undefined }}>{n.label}</span>
                {t && reached(n.id) && (
                  <span style={{ color: 'var(--ink-2)' }}>
                    {' '}
                    ← «{res.methods[n.id]}»
                    {primsOf(n.id).length > 0 && <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent)' }}> {primsOf(n.id).join(', ')}</span>}
                  </span>
                )}
                {bad && res.failAt && <div style={{ color: VIZ(8), fontSize: '0.78rem' }}>{res.failAt.why}</div>}
              </div>
              {t && (
                <div style={{ minWidth: 0, maxWidth: narrow ? '9.5rem' : '13rem' }}>
                  <Select
                    label=""
                    value={String(choice[n.id] ?? -1)}
                    options={[{ value: '-1', label: 'automático' }, ...methods.map((m, j) => ({ value: String(j), label: m.name }))]}
                    onChange={(v) => setChoice({ ...choice, [n.id]: Number(v) })}
                  />
                </div>
              )}
            </div>
          );
        })}
        {res.attempts.length > 0 && (
          <div style={{ marginTop: '0.6rem', font: '0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
            <div style={{ fontWeight: 600 }}>Métodos que fracasaron, en el orden en que SHOP los probó</div>
            {res.attempts.map((a, i) => (
              <div key={i} style={{ color: VIZ(8) }}>
                ✗ {a.task} «{a.method}»: <span style={{ color: 'var(--ink-2)' }}>{a.why}</span>
              </div>
            ))}
          </div>
        )}
        <div style={{ marginTop: '0.6rem', font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>{res.plan ? 'Plan primitivo' : 'Acciones de la rama más profunda antes del fallo'}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginTop: '0.25rem' }}>
          {prims.length === 0 && <span style={{ color: 'var(--ink-3)' }}>ninguna</span>}
          {prims.map((p, i) => (
            <span key={i} style={{ font: '0.76rem var(--font-mono)', padding: '0.1rem 0.4rem', borderRadius: 5, border: `1.3px solid ${p === 'restaurar_copia' && facts.copiaComprometida && !fixed ? VIZ(8) : 'var(--line-strong)'}`, background: 'var(--surface-2)' }}>
              {i + 1}. {p}
            </span>
          ))}
        </div>
        <div style={{ marginTop: '0.45rem', font: '0.74rem var(--font-sans)', color: 'var(--ink-3)' }}>
          Estado inicial: {[...initialState(facts)].filter((a) => a !== 'copia_limpia').join(', ')}. Las tareas se descomponen de arriba abajo, en el orden en que se ejecutarán: cada método ve el estado que dejan las acciones anteriores.
        </div>
      </div>
    </Widget>
  );
}
