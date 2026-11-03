import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Toggle, Readout, Callout, Legend, ControlGroup, VIZ, useWidth } from '@/widgets/kit';
import { parseConcept, parseTBox, owaAnswer, cwaModel, cwaHolds, show, type ABox, type Answer, type Query } from './lib';

/*
  Interactivo 2 de m10-l19: mundo abierto frente a mundo cerrado.
  Pregunta: ¿qué responde la misma base de hechos sobre empleados y permisos si se lee como una base de datos
  (mundo cerrado, Datalog) o como una ontología (mundo abierto, lógica descriptiva)?
  Mundo cerrado: los hechos se cierran con las reglas A(x) :- B(x) de los axiomas entre nombres y la consulta se evalúa
  en esa única interpretación finita (cwaModel, cwaHolds). Mundo abierto: sí si K ⊨ q, no si K ⊨ ¬q, desconocido si
  ninguna, decidido con el tableaux para ABox de lib.ts (owaAnswer). El lector añade hechos o axiomas y ve cambiar las
  respuestas. No hay datos externos: la base es la que se muestra.
*/

const TBOX_BASE = ['Admin ⊑ Empleado', 'Auditor ⊑ Empleado', 'Becario ⊑ Empleado', 'Externo ⊑ ¬Empleado', 'Becario ⊑ ∀tienePermiso.¬Critico', 'Admin ⊑ ∃tienePermiso.Critico'];
const EXTRA_AXIOM = 'Auditor ⊑ ∀tienePermiso.Lectura';

const INDS = ['ana', 'beto', 'carla', 'dani', 'borrarProd', 'leerLogs'];
const FACTS_BASE: [string, string][] = [
  ['ana', 'Admin'],
  ['beto', 'Auditor'],
  ['carla', 'Empleado'],
  ['dani', 'Externo'],
  ['borrarProd', 'Critico'],
  ['leerLogs', 'Lectura'],
];
const ROLES_BASE: [string, string, string][] = [['tienePermiso', 'beto', 'leerLogs']];

type XKey = 'carlaPerm' | 'carlaBecaria' | 'betoExterno' | 'auditorAxiom';
const EXTRAS: Record<XKey, { label: string; text: string }> = {
  carlaPerm: { label: 'tienePermiso(carla, borrarProd)', text: 'tienePermiso(carla, borrarProd)' },
  carlaBecaria: { label: 'Becario(carla)', text: 'Becario(carla)' },
  betoExterno: { label: 'Externo(beto)', text: 'Externo(beto)' },
  auditorAxiom: { label: 'axioma: Auditor ⊑ ∀tienePermiso.Lectura', text: EXTRA_AXIOM },
};

const QUERIES: { text: string; q: Query }[] = [
  { text: '¿Es ana empleada?', q: { kind: 'concept', ind: 'ana', concept: parseConcept('Empleado') } },
  { text: '¿Tiene ana algún permiso crítico?', q: { kind: 'concept', ind: 'ana', concept: parseConcept('∃tienePermiso.Critico') } },
  { text: '¿Es beto administrador?', q: { kind: 'concept', ind: 'beto', concept: parseConcept('Admin') } },
  { text: '¿Son de lectura todos los permisos de beto?', q: { kind: 'concept', ind: 'beto', concept: parseConcept('∀tienePermiso.Lectura') } },
  { text: '¿Es dani empleado?', q: { kind: 'concept', ind: 'dani', concept: parseConcept('Empleado') } },
  { text: '¿Es carla becaria?', q: { kind: 'concept', ind: 'carla', concept: parseConcept('Becario') } },
  { text: '¿Tiene carla permiso borrarProd?', q: { kind: 'role', ind: 'carla', role: 'tienePermiso', target: 'borrarProd' } },
];

const YES = VIZ(3);
const NO = VIZ(8);
const UNK = 'var(--ink-3)';
const color = (a: Answer) => (a === 'sí' ? YES : a === 'no' ? NO : a === 'inconsistente' ? VIZ(7) : UNK);

function Pill({ a }: { a: Answer }) {
  return (
    <span style={{ display: 'inline-block', minWidth: 74, textAlign: 'center', padding: '1px 8px', borderRadius: 999, font: '600 12px var(--font-sans)', color: a === 'desconocido' ? 'var(--ink-2)' : 'var(--viz-surface)', background: a === 'desconocido' ? 'var(--viz-grid)' : color(a) }}>
      {a}
    </span>
  );
}

const qText = (q: Query) => (q.kind === 'role' ? `${q.role}(${q.ind}, ${q.target})` : `${show(q.concept!)}(${q.ind})`);
const atomsOf = (label: string[] | undefined) => (label ?? []).filter((k) => /^(¬?[A-Z]|[∀∃])/.test(k)).join(', ') || 'nada';

export default function OpenClosedWorld() {
  const [extras, setExtras] = useState<Record<XKey, boolean>>({ carlaPerm: false, carlaBecaria: false, betoExterno: false, auditorAxiom: false });
  const [sel, setSel] = useState(2);
  const [ref, width] = useWidth<HTMLDivElement>(640, 280);
  const narrow = width < 520;

  const data = useMemo(() => {
    const tboxLines = [...TBOX_BASE, ...(extras.auditorAxiom ? [EXTRA_AXIOM] : [])];
    const T = parseTBox(tboxLines);
    const concepts: [string, ReturnType<typeof parseConcept>][] = FACTS_BASE.map(([a, c]) => [a, parseConcept(c)]);
    const roles: [string, string, string][] = [...ROLES_BASE];
    if (extras.carlaPerm) roles.push(['tienePermiso', 'carla', 'borrarProd']);
    if (extras.carlaBecaria) concepts.push(['carla', parseConcept('Becario')]);
    if (extras.betoExterno) concepts.push(['beto', parseConcept('Externo')]);
    const A: ABox = { individuals: INDS, concepts, roles };
    const M = cwaModel(T, A);
    // restricciones de integridad en mundo cerrado: los axiomas con ¬ o ∀ no generan hechos, se comprueban
    const violations: string[] = [];
    for (const a of INDS) {
      if (M.types[a].has('Externo') && M.types[a].has('Empleado')) violations.push(`${a} es Externo y Empleado`);
      if (M.types[a].has('Becario') && !cwaHolds(M, a, parseConcept('∀tienePermiso.¬Critico'))) violations.push(`${a} es Becario con un permiso crítico`);
      if (extras.auditorAxiom && M.types[a].has('Auditor') && !cwaHolds(M, a, parseConcept('∀tienePermiso.Lectura'))) violations.push(`${a} es Auditor con un permiso que no es de lectura`);
      if (M.types[a].has('Admin') && !cwaHolds(M, a, parseConcept('∃tienePermiso.Critico'))) violations.push(`${a} es Admin sin ningún permiso crítico registrado`);
    }
    const rows = QUERIES.map(({ text, q }) => {
      const cwa: Answer = q.kind === 'role' ? (M.roles.some(([r, a, b]) => r === q.role && a === q.ind && b === q.target) ? 'sí' : 'no') : cwaHolds(M, q.ind, q.concept!) ? 'sí' : 'no';
      const owa = owaAnswer(T, A, q);
      return { text, q, cwa, owa };
    });
    return { rows, violations, tboxLines, A };
  }, [extras]);

  const diff = data.rows.filter((r) => r.cwa !== r.owa.answer).length;
  const inconsistent = data.rows[0].owa.answer === 'inconsistente';
  const row = data.rows[sel];

  const explainCWA = (() => {
    if (row.q.kind === 'role') return row.cwa === 'sí' ? 'La tupla está en la tabla tienePermiso.' : 'La tupla no está en la tabla tienePermiso: lo que no consta es falso.';
    const c = row.q.concept!;
    if (c.k === 'all') return row.cwa === 'sí' ? `Todos los permisos registrados de ${row.q.ind} cumplen la condición (no hay otros: la tabla es completa).` : `Algún permiso registrado de ${row.q.ind} no la cumple.`;
    if (c.k === 'some') return row.cwa === 'sí' ? 'Hay una fila que lo atestigua.' : `No hay ninguna fila de tienePermiso de ${row.q.ind} que lo atestigüe.`;
    return row.cwa === 'sí' ? `${row.q.ind} tiene ese tipo en la base de hechos cerrada por las reglas.` : `Ni los hechos ni las reglas dan ese tipo a ${row.q.ind}: se responde no.`;
  })();
  const explainOWA = (() => {
    const o = row.owa;
    if (o.answer === 'inconsistente') return 'La base no tiene ningún modelo: en lógica clásica, de una contradicción se sigue cualquier cosa.';
    if (o.answer === 'sí') return `Todos los modelos de la base lo cumplen. Por eso añadir la negación da una base sin modelos.`;
    if (o.answer === 'no') return `Ningún modelo lo cumple: al añadir ${qText(row.q)} la base se vuelve inconsistente.`;
    return `Hay modelos de los dos tipos. En uno, ${row.q.ind} es {${atomsOf(o.withQ?.[row.q.ind])}}; en otro, {${atomsOf(o.withoutQ?.[row.q.ind])}}.`;
  })();

  const mono: CSSProperties = { font: '11.5px/1.5 var(--font-mono)', color: 'var(--ink)', minWidth: 0, overflowWrap: 'anywhere' };

  return (
    <Widget
      onReset={() => {
        setExtras({ carlaPerm: false, carlaBecaria: false, betoExterno: false, auditorAxiom: false });
        setSel(2);
      }}
      hint="Pulsa una pregunta para ver por qué cada semántica responde lo que responde. Añade hechos o el axioma y mira qué respuestas cambian."
      controls={
        <ControlGroup title="Añadir a la base">
          {(Object.keys(EXTRAS) as XKey[]).map((k) => (
            <Toggle key={k} label={EXTRAS[k].label} checked={extras[k]} onChange={(v) => setExtras((e) => ({ ...e, [k]: v }))} />
          ))}
        </ControlGroup>
      }
      readouts={
        <>
          <Readout label="Preguntas con respuesta distinta" value={`${diff} de ${data.rows.length}`} emphasis={diff > 0} />
          {inconsistent ? (
            <Callout tone="warn">Mundo abierto: la base es inconsistente (no tiene modelos).</Callout>
          ) : (
            <Readout label="Mundo abierto" value="base consistente" />
          )}
          {data.violations.length > 0 ? (
            <Callout tone="warn">Mundo cerrado, restricciones violadas: {data.violations.join('; ')}.</Callout>
          ) : (
            <Readout label="Mundo cerrado" value="sin violaciones" />
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 10, marginBottom: 10 }}>
          <div style={{ background: 'var(--viz-grid)', borderRadius: 6, padding: '6px 9px', minWidth: 0 }}>
            <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>TBox</div>
            {data.tboxLines.map((t) => (
              <div key={t} style={{ ...mono, fontWeight: t === EXTRA_AXIOM ? 700 : 400 }}>
                {t}
              </div>
            ))}
          </div>
          <div style={{ background: 'var(--viz-grid)', borderRadius: 6, padding: '6px 9px', minWidth: 0 }}>
            <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>Hechos (ABox)</div>
            <div style={mono}>
              {data.A.concepts.map(([a, c]) => `${show(c)}(${a})`).join(' · ')} · {data.A.roles.map(([r, a, b]) => `${r}(${a}, ${b})`).join(' · ')}
            </div>
          </div>
        </div>
        <div role="table" aria-label="Respuestas en mundo cerrado y en mundo abierto" style={{ display: 'grid', gap: 2, minWidth: 0 }}>
          <div role="row" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 84px 84px', gap: 6, font: '600 12px var(--font-sans)', color: 'var(--ink-2)', padding: '0 6px' }}>
            <span role="columnheader">Pregunta</span>
            <span role="columnheader" style={{ textAlign: 'center' }}>
              Cerrado
            </span>
            <span role="columnheader" style={{ textAlign: 'center' }}>
              Abierto
            </span>
          </div>
          {data.rows.map((r, i) => (
            <button
              key={r.text}
              role="row"
              type="button"
              onClick={() => setSel(i)}
              aria-pressed={i === sel}
              style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 84px 84px', gap: 6, alignItems: 'center', textAlign: 'left', padding: '5px 6px', borderRadius: 6, borderWidth: 0, borderStyle: 'none', cursor: 'pointer', background: i === sel ? 'var(--viz-grid)' : 'transparent', boxShadow: i === sel ? `inset 3px 0 0 ${VIZ(1)}` : 'none', color: 'var(--ink)', minWidth: 0 }}
            >
              <span role="cell" style={{ minWidth: 0 }}>
                <span style={{ font: '13px var(--font-sans)' }}>{r.text}</span>
                <span style={{ display: 'block', font: '11px var(--font-mono)', color: 'var(--ink-2)', overflowWrap: 'anywhere' }}>{qText(r.q)}</span>
              </span>
              <span role="cell" style={{ textAlign: 'center' }}>
                <Pill a={r.cwa} />
              </span>
              <span role="cell" style={{ textAlign: 'center' }}>
                <Pill a={r.owa.answer} />
              </span>
            </button>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 10, marginTop: 10, font: '12.5px/1.5 var(--font-sans)', color: 'var(--ink-2)' }}>
          <div style={{ minWidth: 0 }}>
            <b style={{ color: 'var(--ink)' }}>Mundo cerrado (Datalog).</b> {explainCWA}
          </div>
          <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <b style={{ color: 'var(--ink)' }}>Mundo abierto (lógica descriptiva).</b> {explainOWA}
          </div>
        </div>
        <div style={{ marginTop: 8 }}>
          <Legend
            items={[
              { label: 'sí', color: YES, kind: 'dot' },
              { label: 'no', color: NO, kind: 'dot' },
              { label: 'desconocido', color: UNK, kind: 'dot' },
              { label: 'inconsistente', color: VIZ(7), kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
