import { useMemo, useState } from 'react';
import { Widget, Button, Readout, Callout, useWidth, VIZ } from '@/widgets/kit';
import { consult, TRIAGE_KB, TRIAGE_ASKABLE, TRIAGE_HYP, QUESTION_TEXT, type Answer, type Proof } from './lib';

/*
  Interactivo 3 de m10-l18: consulta a un sistema experto de triaje.
  Pregunta: ¿cómo decide un encadenamiento hacia atrás qué preguntar, y qué explican «por qué» y «cómo»?
  Datos: consult (lib.ts) es el encadenamiento hacia atrás de la celda del sistema experto, recalculado con las
  respuestas dadas; la base de reglas T1 a T8 es la que muestra el propio interactivo. No hay datos externos.
*/

const OK = VIZ(3);
const BAD = VIZ(8);
const CUR = VIZ(1);
const WHY = VIZ(7);

const PRESETS: { label: string; answers: Record<string, Answer> }[] = [
  {
    label: 'Fuerza bruta a un admin',
    answers: { 'muchos fallos seguidos': 'si', 'IP externa': 'si', 'acceso con éxito después': 'si', 'cuenta privilegiada': 'si' },
  },
  {
    label: 'Viaje imposible con MFA',
    answers: { 'muchos fallos seguidos': 'no', 'IP en lista negra': 'no', 'viaje imposible': 'si', 'MFA superado': 'si', 'el usuario confirma el acceso': 'si' },
  },
];

const ansText = (a: Answer, en = false) => (a === 'si' ? (en ? 'yes' : 'sí') : a === 'no' ? 'no' : (en ? 'unknown' : 'no lo sé'));
const ATOMS_EN: Record<string, string> = { 'incidente crítico': 'critical incident', incidente: 'incident', 'falso positivo': 'false positive', vigilar: 'monitor', 'cuenta comprometida': 'compromised account', 'cuenta privilegiada': 'privileged account', 'el usuario confirma el acceso': 'user confirms access', 'acceso con éxito después': 'successful access afterward', 'viaje imposible': 'impossible travel', 'MFA superado': 'MFA passed', 'no MFA superado': 'MFA not passed', 'fuerza bruta': 'brute force', 'muchos fallos seguidos': 'many consecutive failures', 'IP externa': 'external IP', 'IP en lista negra': 'blacklisted IP' };
const QUESTIONS_EN: Record<string, string> = { 'cuenta privilegiada': 'Is the account privileged (administration, service, domain)?', 'el usuario confirma el acceso': 'Does the account holder confirm the access was theirs?', 'acceso con éxito después': 'Was there a successful login after the failures?', 'viaje imposible': 'Were there two logins from incompatible locations in a short time?', 'MFA superado': 'Did the access pass a second factor (MFA)?', 'muchos fallos seguidos': 'Were there ten or more failures in five minutes?', 'IP externa': 'Is the source IP external to the organization?', 'IP en lista negra': 'Is the IP on a threat-intelligence blacklist?' };
const RULES_EN: Record<string, string> = { T1: 'a compromised privileged account is a critical incident', T2: 'a compromised account is an incident', T3: 'if the account holder recognizes the access, it is a false positive', T4: 'if none of the above applies, monitor the account', T5: 'brute force followed by a successful login', T6: 'impossible travel without a supporting second factor', T7: 'ten or more failures in five minutes from outside', T8: 'an IP known to attack counts as brute force' };
const atom = (s: string, en: boolean) => en ? (ATOMS_EN[s] ?? s) : s;

function ProofTree({ p, depth = 0, en = false }: { p: Proof; depth?: number; en?: boolean }) {
  return (
    <div style={{ marginLeft: depth ? 14 : 0, borderLeft: depth ? '1px solid var(--viz-axis)' : undefined, paddingLeft: depth ? 8 : 0 }}>
      <div style={{ font: '12.5px/1.55 var(--font-sans)', color: 'var(--ink)' }}>
        <b>{atom(p.atom, en)}</b>
        {p.rule ? (
          <span style={{ color: 'var(--ink-2)' }}>
            {' '}
            ← <span style={{ color: CUR, fontWeight: 600 }}>{p.rule.name}</span>: {en ? RULES_EN[p.rule.name] : p.rule.text}
          </span>
        ) : (
          <span style={{ color: 'var(--ink-2)' }}> · {en ? 'you answered' : 'respondiste'} «{ansText(p.answer!, en)}»</span>
        )}
      </div>
      {p.kids.map((k, i) => (
        <ProofTree key={i} p={k} depth={depth + 1} en={en} />
      ))}
    </div>
  );
}

export default function TriageConsultation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [order, setOrder] = useState<string[]>([]);
  const [whyDepth, setWhyDepth] = useState(0);
  const [how, setHow] = useState<string | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>(680, 280);
  const narrow = width < 600;

  const st = useMemo(() => consult(TRIAGE_KB, TRIAGE_ASKABLE, TRIAGE_HYP, answers), [answers]);

  const answer = (a: Answer) => {
    if (!st.ask) return;
    setAnswers({ ...answers, [st.ask]: a });
    setOrder([...order, st.ask]);
    setWhyDepth(0);
    setHow(null);
  };
  const undo = () => {
    const last = order[order.length - 1];
    if (!last) return;
    const a = { ...answers };
    delete a[last];
    setAnswers(a);
    setOrder(order.slice(0, -1));
    setWhyDepth(0);
    setHow(null);
  };
  const reset = () => {
    setAnswers({});
    setOrder([]);
    setWhyDepth(0);
    setHow(null);
  };

  // «¿por qué?» sube un nivel de la pila cada vez, de la regla más interna a la hipótesis de partida
  const inner = [...st.stack].reverse();
  const whyLines = inner.slice(0, whyDepth).map((s, i) => {
    if (en) {
      const what = i === 0 ? `I ask “${atom(st.ask!, en)}”` : `I want to establish “${atom(inner[i - 1].goal, en)}”`;
      const top = i === inner.length - 1 ? `, the hypothesis I am currently checking (tested in order: ${TRIAGE_HYP.map((h) => atom(h, en)).join(', ')}).` : '.';
      return `${what} because I am trying ${s.rule.name}: if ${s.rule.prem.map((p) => atom(p, en)).join(' and ')}, then ${atom(s.goal, en)}${top}`;
    }
    const what = i === 0 ? `Pregunto «${st.ask}»` : `Quiero establecer «${inner[i - 1].goal}»`;
    const top = i === inner.length - 1 ? `, que es la hipótesis que estoy comprobando ahora (las pruebo en el orden ${TRIAGE_HYP.join(', ')}).` : '.';
    return `${what} porque intento ${s.rule.name}: si ${s.rule.prem.join(' y ')}, entonces ${s.goal}${top}`;
  });
  const asked = order.filter((q) => q in answers);
  const derived = Object.keys(st.proofs).filter((k) => !TRIAGE_ASKABLE.has(k));

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Answer the questions. Select “Why?” repeatedly to move up the chain of goals; when finished, select a conclusion to see how it was reached.' : 'Responde a las preguntas. Pulsa «¿Por qué?» varias veces para subir por la cadena de objetivos; al terminar, pulsa una conclusión para ver cómo se llegó a ella.'}
      controls={
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <span style={{ font: '12px var(--font-sans)', color: 'var(--ink-2)' }}>{en ? 'Cases:' : 'Casos:'}</span>
          {PRESETS.map((p, i) => (
            <Button
              key={p.label}
              onClick={() => {
                setAnswers(p.answers);
                setOrder(Object.keys(p.answers));
                setWhyDepth(0);
                setHow(null);
              }}
            >
              {en ? ['Brute force against an admin', 'Impossible travel with MFA'][i] : p.label}
            </Button>
          ))}
          <Button onClick={undo} disabled={!order.length}>
            {en ? 'Undo' : 'Deshacer'}
          </Button>
        </div>
      }
      readouts={
        <>
          <Readout label={en ? 'Questions asked' : 'Preguntas hechas'} value={en ? `${asked.length} of ${TRIAGE_ASKABLE.size} possible` : `${asked.length} de ${TRIAGE_ASKABLE.size} posibles`} />
          <Readout label={en ? 'Conclusion' : 'Conclusión'} value={st.result ? atom(st.result, en) : (en ? 'consultation in progress' : 'consulta en curso')} color={st.result ? OK : undefined} emphasis />
          {st.result && (
            <Callout tone="good">
              {en ? 'The consultation tested hypotheses in order and kept the first derivable one. Select a conclusion for its “how” explanation.' : 'La consulta ha probado las hipótesis en orden y se ha quedado con la primera que se deriva. Pulsa una conclusión para su explicación «cómo».'}
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 0.9fr)', gap: 16 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'grid', gap: 4, marginBottom: 8 }}>
            {asked.map((q) => (
              <div key={q} style={{ font: '12.5px/1.5 var(--font-sans)', color: 'var(--ink-2)' }}>
                {en ? QUESTIONS_EN[q] : QUESTION_TEXT[q]} <b style={{ color: answers[q] === 'si' ? OK : answers[q] === 'no' ? BAD : 'var(--ink-3)' }}>{ansText(answers[q], en)}</b>
              </div>
            ))}
          </div>
          {st.ask && (
            <div style={{ border: `1.5px solid ${CUR}`, borderRadius: 8, padding: '8px 10px', minWidth: 0 }}>
              <div style={{ font: '600 13.5px/1.45 var(--font-sans)', color: 'var(--ink)', marginBottom: 6 }}>{en ? QUESTIONS_EN[st.ask] : QUESTION_TEXT[st.ask]}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <Button variant="primary" onClick={() => answer('si')}>
                  {en ? 'Yes' : 'Sí'}
                </Button>
                <Button onClick={() => answer('no')}>No</Button>
                <Button onClick={() => answer('nose')}>{en ? 'I do not know' : 'No lo sé'}</Button>
                <Button onClick={() => setWhyDepth(Math.min(inner.length, whyDepth + 1))} disabled={whyDepth >= inner.length}>
                  {en ? 'Why?' : '¿Por qué?'}
                </Button>
              </div>
              {whyLines.length > 0 && (
                <ol style={{ margin: '8px 0 0', paddingLeft: 18, font: '12.5px/1.5 var(--font-sans)', color: WHY }}>
                  {whyLines.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ol>
              )}
            </div>
          )}
          {st.result && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              {[st.result, ...derived.filter((d) => d !== st.result)].map((d) => (
                <Button key={d} variant={how === d ? 'primary' : 'default'} onClick={() => setHow(how === d ? null : d)}>
                  {en ? `How: ${atom(d, en)}?` : `¿Cómo: ${d}?`}
                </Button>
              ))}
            </div>
          )}
          {how && st.proofs[how] && (
            <div style={{ marginTop: 8, padding: '8px 10px', background: 'var(--viz-grid)', borderRadius: 8 }}>
              <ProofTree p={st.proofs[how]} en={en} />
            </div>
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 11.5px var(--font-sans)', color: 'var(--ink-2)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>{en ? 'Rules tried' : 'Reglas intentadas'}</div>
          <div style={{ font: '12px/1.55 var(--font-mono)' }}>
            {st.tried.map((t, i) => {
              const r = TRIAGE_KB.find((x) => x.name === t.rule)!;
              const open = st.ask && st.stack.some((s) => s.rule.name === t.rule && s.goal === t.goal) && t.ok === null;
              const color = t.ok === true ? OK : t.ok === false ? BAD : open ? CUR : 'var(--ink-3)';
              return (
                <div key={i} style={{ paddingLeft: t.depth * 14, color, overflowWrap: 'anywhere' }}>
                  {t.ok === true ? '✓' : t.ok === false ? '✗' : '…'} {t.rule}: {r.prem.length ? r.prem.map((p) => atom(p, en)).join(' ∧ ') : (en ? '(no premises)' : '(sin premisas)')} → {atom(t.goal, en)}
                </div>
              );
            })}
          </div>
          <details style={{ marginTop: 8 }}>
            <summary style={{ font: '12px var(--font-sans)', color: 'var(--ink-2)', cursor: 'pointer' }}>{en ? 'Complete rule base' : 'Base de reglas completa'}</summary>
            <div style={{ font: '11.5px/1.55 var(--font-mono)', color: 'var(--ink-2)', marginTop: 4 }}>
              {TRIAGE_KB.map((r) => (
                <div key={r.name}>
                  {r.name}: {r.prem.length ? `${en ? 'if' : 'si'} ${r.prem.map((p) => atom(p, en)).join(en ? ' and ' : ' y ')}` : (en ? 'always' : 'siempre')} ⇒ {atom(r.concl, en)}
                </div>
              ))}
            </div>
          </details>
        </div>
      </div>
    </Widget>
  );
}
