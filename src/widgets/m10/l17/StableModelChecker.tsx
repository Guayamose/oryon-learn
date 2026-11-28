import { useMemo, useState } from 'react';
import { Widget, Select, Readout, Callout, Button, VIZ } from '@/widgets/kit';
import { parseAsp, aspAtoms, reductKeeps, leastModel, isClassicalModel, isSupported, allStable, type AspRule } from './lib';

/*
  Interactivo 3 de m10-l17: ¿es un modelo estable?
  Pregunta: ¿qué conjuntos de átomos acepta la semántica de Gelfond-Lifschitz y por qué?
  El lector edita un programa normal proposicional y marca un candidato M. La interfaz tacha las reglas que el
  reducto P^M borra, quita los «not» de las demás, calcula el modelo mínimo del reducto y lo compara con M.
  También dice si M es modelo clásico y modelo del completado de Clark, para separar las tres nociones, y
  enumera por fuerza bruta todos los modelos estables. Todo sale de lib.ts (mismas funciones que la celda).
*/

const PRESETS: Record<string, { label: string; text: string; cand: string[] }> = {
  dos: { label: 'p :- not q.  q :- not p.', text: 'p :- not q.\nq :- not p.', cand: ['p', 'q'] },
  paradoja: { label: 'p :- not p.', text: 'p :- not p.', cand: ['p'] },
  bucle: { label: 'Bucle positivo', text: 'p :- q.\nq :- p.', cand: ['p', 'q'] },
  juego: { label: 'Juego: win(X) :- move(X, Y), not win(Y)', text: '% movimientos a->b, b->a, b->c, ya instanciados\nwin(a) :- not win(b).\nwin(b) :- not win(a).\nwin(b) :- not win(c).', cand: ['win(a)'] },
  restriccion: { label: 'Elegir y descartar con una restricción', text: 'a :- not b.\nb :- not a.\nc :- a.\n:- c.', cand: ['a', 'c'] },
  colores: { label: 'Dos colores para dos vértices unidos', text: 'r(x) :- not g(x).\ng(x) :- not r(x).\nr(y) :- not g(y).\ng(y) :- not r(y).\n:- r(x), r(y).\n:- g(x), g(y).', cand: ['r(x)', 'g(y)'] },
  estrat: { label: 'Estratificado', text: 'alcanza(a).\nalcanza(b) :- alcanza(a).\naislado(c) :- not alcanza(c).\naislado(b) :- not alcanza(b).', cand: ['alcanza(a)', 'alcanza(b)', 'aislado(c)'] },
};

const OK = VIZ(3);
const BAD = VIZ(8);
const CAND = VIZ(1);
const LM = VIZ(5);

const ruleText = (r: AspRule, dropNeg: boolean) => {
  const lits = [...r.pos, ...(dropNeg ? [] : r.neg.map((a) => `not ${a}`))];
  return `${r.head ?? ''}${lits.length ? `${r.head ? ' ' : ''}:- ${lits.join(', ')}` : ''}.`;
};

function Chip({ label, on, color, onClick }: { label: string; on: boolean; color: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      aria-pressed={on}
      style={{
        font: '600 12.5px var(--font-mono)',
        padding: '3px 9px',
        borderRadius: 999,
        cursor: onClick ? 'pointer' : 'default',
        border: `1.5px solid ${on ? color : 'var(--viz-grid)'}`,
        background: on ? `color-mix(in srgb, ${color} 22%, var(--viz-surface))` : 'var(--viz-surface)',
        color: on ? 'var(--ink)' : 'var(--ink-3)',
      }}
    >
      {label}
    </button>
  );
}

export default function StableModelChecker({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const presetsEn: Record<string, string> = { dos: PRESETS.dos.label, paradoja: PRESETS.paradoja.label, bucle: 'Positive loop', juego: 'Game: win(X) :- move(X, Y), not win(Y)', restriccion: 'Choose and discard with a constraint', colores: 'Two colors for two connected vertices', estrat: 'Stratified' };
  const [preset, setPreset] = useState('dos');
  const [text, setText] = useState(PRESETS.dos.text);
  const [cand, setCand] = useState<Set<string>>(new Set(PRESETS.dos.cand));
  const [all, setAll] = useState<Set<string>[] | null | undefined>(undefined);

  const parsed = useMemo(() => parseAsp(text), [text]);
  const rules = parsed.rules;
  const atoms = useMemo(() => aspAtoms(rules), [rules]);
  const M = useMemo(() => new Set([...cand].filter((a) => atoms.includes(a))), [cand, atoms]);
  const keep = reductKeeps(rules, M);
  const lm = leastModel(rules, keep);
  const stable = !lm.violated.length && lm.model.size === M.size && [...M].every((a) => lm.model.has(a));
  const classical = isClassicalModel(rules, M);
  const supported = isSupported(rules, M);

  const load = (k: string) => {
    setPreset(k);
    setText(PRESETS[k].text);
    setCand(new Set(PRESETS[k].cand));
    setAll(undefined);
  };
  const toggle = (a: string) => {
    const s = new Set(M);
    if (s.has(a)) s.delete(a);
    else s.add(a);
    setCand(s);
  };

  const unfounded = [...M].filter((a) => !lm.model.has(a));
  const extra = [...lm.model].filter((a) => !M.has(a));
  let verdict: string;
  if (stable) verdict = `Sí: el modelo mínimo del reducto es exactamente M. ${M.size ? 'Cada átomo de M tiene una justificación que no depende de sí mismo.' : 'El conjunto vacío es estable.'}`;
  else if (lm.violated.length) verdict = `No: el reducto deriva el cuerpo de la restricción ${ruleText(rules[lm.violated[0]], true)}`;
  else if (unfounded.length && extra.length) verdict = `No: el reducto no deriva ${unfounded.join(', ')} y en cambio deriva ${extra.join(', ')}.`;
  else if (unfounded.length) verdict = `No: ${unfounded.join(', ')} ${unfounded.length > 1 ? 'están' : 'está'} en M pero el reducto no ${unfounded.length > 1 ? 'los' : 'lo'} deriva: M supone algo que no se justifica.`;
  else verdict = `No: el reducto deriva ${extra.join(', ')}, que no está en M.`;

  if (en) {
    if (stable) verdict = `Yes: the least model of the reduct is exactly M. ${M.size ? 'Each atom in M has a justification that does not depend on itself.' : 'The empty set is stable.'}`;
    else if (lm.violated.length) verdict = `No: the reduct derives the body of constraint ${ruleText(rules[lm.violated[0]], true)}`;
    else if (unfounded.length && extra.length) verdict = `No: the reduct does not derive ${unfounded.join(', ')} and instead derives ${extra.join(', ')}.`;
    else if (unfounded.length) verdict = `No: ${unfounded.join(', ')} ${unfounded.length > 1 ? 'are' : 'is'} in M but not derived by the reduct: M assumes something unjustified.`;
    else verdict = `No: the reduct derives ${extra.join(', ')}, which is not in M.`;
  }
  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => load('dos')}
      hint={en ? 'Select atoms to form candidate M. Edit the program: rules “h :- b, not c.”, facts “h.” and constraints “:- b.”' : 'Pulsa los átomos para formar el candidato M. Edita el programa: reglas «h :- b, not c.», hechos «h.» y restricciones «:- b.»'}
      controls={
        <>
          <Select label={en ? 'Example program' : 'Programa de ejemplo'} value={preset} options={Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: en ? presetsEn[k] : v.label }))} onChange={load} />
          <Button
            onClick={() => setAll(allStable(rules))}
            variant="primary"
          >
            {en ? 'All stable models' : 'Todos los modelos estables'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Classical model of the rules?' : '¿Modelo clásico de las reglas?'} value={classical ? (en ? 'yes' : 'sí') : 'no'} />
          <Readout label={en ? 'Model of Clark completion?' : '¿Modelo del completado de Clark?'} value={supported ? (en ? 'yes' : 'sí') : 'no'} />
          <Readout label={en ? 'Stable model?' : '¿Modelo estable?'} value={stable ? (en ? 'yes' : 'sí') : 'no'} color={stable ? OK : BAD} emphasis />
          {all !== undefined && (
            <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
              <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)' }}>
                {en ? (all === null ? 'Too many atoms for brute force (more than 14).' : `${all.length} stable model${all.length === 1 ? '' : 's'}${all.length ? ' (select to try):' : ': none.'}`) : (all === null ? 'Demasiados átomos para la fuerza bruta (más de 14).' : `${all.length} modelo${all.length === 1 ? '' : 's'} estable${all.length === 1 ? '' : 's'}${all.length ? ' (pulsa para probarlo):' : ': ninguno.'}`)}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {all?.map((m, i) => (
                  <Chip key={i} label={`{${[...m].join(', ')}}`} on color={OK} onClick={() => setCand(new Set(m))} />
                ))}
              </div>
            </div>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setAll(undefined);
          }}
          spellCheck={false}
          rows={Math.min(7, Math.max(3, text.split('\n').length))}
          aria-label={en ? 'Normal program' : 'Programa normal'}
          style={{ fontFamily: 'var(--font-mono)', fontSize: 13, lineHeight: 1.5, padding: '6px 9px', borderRadius: 6, borderWidth: 0, borderStyle: 'none', boxShadow: `inset 0 0 0 1px ${parsed.error ? BAD : 'var(--viz-grid)'}`, backgroundColor: 'var(--viz-surface)', color: 'var(--ink)', resize: 'vertical', minWidth: 0, width: '100%', boxSizing: 'border-box' }}
        />
        {parsed.error && <Callout tone="warn">{en ? 'Could not parse the program; check its syntax.' : parsed.error}</Callout>}
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>{en ? '1. Candidate M (select to add or remove)' : '1. Candidato M (pulsa para añadir o quitar)'}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {atoms.map((a) => (
              <Chip key={a} label={a} on={M.has(a)} color={CAND} onClick={() => toggle(a)} />
            ))}
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>
            {en ? '2. Reduct P' : '2. Reducto P'}<sup>M</sup>{en ? ': remove every rule with “not b” and b ∈ M; remove “not” from the others' : ': se borra cada regla con un «not b» y b ∈ M; en las demás se quitan los «not»'}
          </div>
          <div style={{ display: 'grid', gap: 2, font: '12.5px/1.5 var(--font-mono)', background: 'var(--viz-grid)', borderRadius: 6, padding: '6px 9px', minWidth: 0, overflowWrap: 'anywhere' }}>
            {rules.map((r, i) => (
              <div key={i} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', minWidth: 0 }}>
                <span style={{ textDecoration: keep[i] ? 'none' : 'line-through', color: keep[i] ? 'var(--ink-3)' : BAD, minWidth: 0 }}>{ruleText(r, false)}</span>
                <span style={{ color: 'var(--ink-3)' }}>⟶</span>
                {keep[i] ? (
                  <span style={{ color: lm.violated.includes(i) ? BAD : 'var(--ink)', fontWeight: 600 }}>{ruleText(r, true)}</span>
                ) : (
                  <span style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-sans)', fontSize: 12 }}>{en ? 'removed' : 'borrada'}: not {r.neg.find((a) => M.has(a))} {en ? 'with' : 'con'} {r.neg.find((a) => M.has(a))} ∈ M</span>
                )}
              </div>
            ))}
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>{en ? '3. Least model of the reduct (forward chaining), in derivation order' : '3. Modelo mínimo del reducto (encadenamiento hacia delante), en orden de derivación'}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            {lm.order.length ? lm.order.map((a) => <Chip key={a} label={a} on color={LM} />) : <span style={{ font: '12.5px var(--font-mono)', color: 'var(--ink-3)' }}>∅ ({en ? 'nothing derived' : 'no se deriva nada'})</span>}
          </div>
        </div>
        <Callout tone={stable ? 'good' : 'warn'}>{verdict}</Callout>
      </div>
    </Widget>
  );
}
