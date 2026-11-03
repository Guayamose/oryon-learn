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

const ansText = (a: Answer) => (a === 'si' ? 'sí' : a === 'no' ? 'no' : 'no lo sé');

function ProofTree({ p, depth = 0 }: { p: Proof; depth?: number }) {
  return (
    <div style={{ marginLeft: depth ? 14 : 0, borderLeft: depth ? '1px solid var(--viz-axis)' : undefined, paddingLeft: depth ? 8 : 0 }}>
      <div style={{ font: '12.5px/1.55 var(--font-sans)', color: 'var(--ink)' }}>
        <b>{p.atom}</b>
        {p.rule ? (
          <span style={{ color: 'var(--ink-2)' }}>
            {' '}
            ← <span style={{ color: CUR, fontWeight: 600 }}>{p.rule.name}</span>: {p.rule.text}
          </span>
        ) : (
          <span style={{ color: 'var(--ink-2)' }}> · respondiste «{ansText(p.answer!)}»</span>
        )}
      </div>
      {p.kids.map((k, i) => (
        <ProofTree key={i} p={k} depth={depth + 1} />
      ))}
    </div>
  );
}

export default function TriageConsultation() {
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
    const what = i === 0 ? `Pregunto «${st.ask}»` : `Quiero establecer «${inner[i - 1].goal}»`;
    const top = i === inner.length - 1 ? `, que es la hipótesis que estoy comprobando ahora (las pruebo en el orden ${TRIAGE_HYP.join(', ')}).` : '.';
    return `${what} porque intento ${s.rule.name}: si ${s.rule.prem.join(' y ')}, entonces ${s.goal}${top}`;
  });
  const asked = order.filter((q) => q in answers);
  const derived = Object.keys(st.proofs).filter((k) => !TRIAGE_ASKABLE.has(k));

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Responde a las preguntas. Pulsa «¿Por qué?» varias veces para subir por la cadena de objetivos; al terminar, pulsa una conclusión para ver cómo se llegó a ella."
      controls={
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <span style={{ font: '12px var(--font-sans)', color: 'var(--ink-2)' }}>Casos:</span>
          {PRESETS.map((p) => (
            <Button
              key={p.label}
              onClick={() => {
                setAnswers(p.answers);
                setOrder(Object.keys(p.answers));
                setWhyDepth(0);
                setHow(null);
              }}
            >
              {p.label}
            </Button>
          ))}
          <Button onClick={undo} disabled={!order.length}>
            Deshacer
          </Button>
        </div>
      }
      readouts={
        <>
          <Readout label="Preguntas hechas" value={`${asked.length} de ${TRIAGE_ASKABLE.size} posibles`} />
          <Readout label="Conclusión" value={st.result ?? 'consulta en curso'} color={st.result ? OK : undefined} emphasis />
          {st.result && (
            <Callout tone="good">
              La consulta ha probado las hipótesis en orden y se ha quedado con la primera que se deriva. Pulsa una conclusión para su explicación «cómo».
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
                {QUESTION_TEXT[q]} <b style={{ color: answers[q] === 'si' ? OK : answers[q] === 'no' ? BAD : 'var(--ink-3)' }}>{ansText(answers[q])}</b>
              </div>
            ))}
          </div>
          {st.ask && (
            <div style={{ border: `1.5px solid ${CUR}`, borderRadius: 8, padding: '8px 10px', minWidth: 0 }}>
              <div style={{ font: '600 13.5px/1.45 var(--font-sans)', color: 'var(--ink)', marginBottom: 6 }}>{QUESTION_TEXT[st.ask]}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <Button variant="primary" onClick={() => answer('si')}>
                  Sí
                </Button>
                <Button onClick={() => answer('no')}>No</Button>
                <Button onClick={() => answer('nose')}>No lo sé</Button>
                <Button onClick={() => setWhyDepth(Math.min(inner.length, whyDepth + 1))} disabled={whyDepth >= inner.length}>
                  ¿Por qué?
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
                  ¿Cómo: {d}?
                </Button>
              ))}
            </div>
          )}
          {how && st.proofs[how] && (
            <div style={{ marginTop: 8, padding: '8px 10px', background: 'var(--viz-grid)', borderRadius: 8 }}>
              <ProofTree p={st.proofs[how]} />
            </div>
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 11.5px var(--font-sans)', color: 'var(--ink-2)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Reglas intentadas</div>
          <div style={{ font: '12px/1.55 var(--font-mono)' }}>
            {st.tried.map((t, i) => {
              const r = TRIAGE_KB.find((x) => x.name === t.rule)!;
              const open = st.ask && st.stack.some((s) => s.rule.name === t.rule && s.goal === t.goal) && t.ok === null;
              const color = t.ok === true ? OK : t.ok === false ? BAD : open ? CUR : 'var(--ink-3)';
              return (
                <div key={i} style={{ paddingLeft: t.depth * 14, color, overflowWrap: 'anywhere' }}>
                  {t.ok === true ? '✓' : t.ok === false ? '✗' : '…'} {t.rule}: {r.prem.length ? r.prem.join(' ∧ ') : '(sin premisas)'} → {t.goal}
                </div>
              );
            })}
          </div>
          <details style={{ marginTop: 8 }}>
            <summary style={{ font: '12px var(--font-sans)', color: 'var(--ink-2)', cursor: 'pointer' }}>Base de reglas completa</summary>
            <div style={{ font: '11.5px/1.55 var(--font-mono)', color: 'var(--ink-2)', marginTop: 4 }}>
              {TRIAGE_KB.map((r) => (
                <div key={r.name}>
                  {r.name}: {r.prem.length ? `si ${r.prem.join(' y ')}` : 'siempre'} ⇒ {r.concl}
                </div>
              ))}
            </div>
          </details>
        </div>
      </div>
    </Widget>
  );
}
