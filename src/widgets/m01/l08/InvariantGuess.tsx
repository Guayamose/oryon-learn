import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Readout, Callout, RichText, useNarrow, num } from '@/widgets/kit';
import { PROGRAMS, compile, checkObligations, type Env, type Verdict, type LoopProgram } from './lib';

/*
  Interactivo 2 de m01-l08: proponer un invariante y ver qué obligación falla.
  Pregunta: ¿basta con que un predicado sea cierto en todas las ejecuciones para usarlo como invariante?
  El lector elige un bucle con su especificación y escribe un invariante candidato. La herramienta comprueba las
  obligaciones de inicialización, mantenimiento y salida sobre TODOS los estados de una caja acotada (alcanzables o
  no), además de la verdad en las ejecuciones, y enseña el contraejemplo más pequeño de cada obligación que falla.
  Estado inicial: «j >= 0», cierto en todas las ejecuciones pero no inductivo.
*/

const fmtState = (s: Env, vars: string[]) => vars.map((v) => `${v} = ${num(s[v], 0)}`).join(', ');

function Card({ title, tex, verdict, children, locale }: { title: string; tex: string; verdict: 'ok' | 'fail' | 'vacuous' | 'na'; children?: ReactNode; locale: Locale }) {
  const color = verdict === 'ok' ? 'var(--success-ink)' : verdict === 'fail' ? 'var(--danger-ink)' : 'var(--ink-3)';
  const label = verdict === 'ok' ? (locale === 'en' ? '✓ holds' : '✓ se cumple') : verdict === 'fail' ? (locale === 'en' ? '✗ fails' : '✗ falla') : verdict === 'vacuous' ? (locale === 'en' ? 'vacuous' : 'vacía') : locale === 'en' ? 'not evaluated' : 'sin evaluar';
  return (
    <div
      style={{
        minWidth: 0,
        borderStyle: 'solid',
        borderWidth: '1px 1px 1px 4px',
        borderTopColor: 'var(--line)',
        borderRightColor: 'var(--line)',
        borderBottomColor: 'var(--line)',
        borderLeftColor: color,
        borderRadius: 8,
        padding: '0.45rem 0.6rem',
        backgroundColor: 'var(--surface)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'baseline', flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 650, fontSize: '0.86rem', color: 'var(--ink)' }}>{title}</span>
        <span style={{ fontWeight: 700, fontSize: '0.8rem', color }}>{label}</span>
      </div>
      <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)', marginTop: '0.1rem' }}>
        <RichText text={tex} />
      </div>
      {children && <div style={{ fontSize: '0.8rem', color: 'var(--ink)', marginTop: '0.3rem', lineHeight: 1.45 }}>{children}</div>}
    </div>
  );
}

/** Color de borde por lados: los atajos con var() rompen la comparación de estilos al hidratar. */
const sides = (c: string) => ({ borderTopColor: c, borderRightColor: c, borderBottomColor: c, borderLeftColor: c });

const mono: CSSProperties = { fontFamily: 'var(--font-mono)', fontSize: '0.78rem' };

export default function InvariantGuess({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const errorText = (s: string) => !en ? s : s.replace('carácter inesperado', 'unexpected character').replace('para comparar se escribe «==», no «=»', 'use «==» to compare, not «=»').replace('falta', 'missing').replace('fuera de lugar', 'out of place').replace('función desconocida', 'unknown function').replace('hay gcd, abs, min y max', 'available: gcd, abs, min and max').replace('no admite', 'does not accept').replace('argumentos', 'arguments').replace('variable desconocida', 'unknown variable').replace('las variables son', 'the variables are').replace('la expresión está incompleta', 'the expression is incomplete').replace('escribe un predicado', 'enter a predicate').replace('sobra', 'unexpected').replace('división por cero', 'division by zero').replace('exponente demasiado grande', 'exponent too large');
  const [pid, setPid] = useState('bm');
  const prog = PROGRAMS.find((p) => p.id === pid) as LoopProgram;
  const [src, setSrc] = useState(prog.initial);
  const narrow = useNarrow();

  const vars = [...prog.params, ...prog.state];
  const compiled = useMemo(() => compile(src, vars), [src, pid]); // eslint-disable-line react-hooks/exhaustive-deps
  const report = useMemo(() => (compiled.ok ? checkObligations(prog, compiled.ev) : null), [compiled, prog]);

  const choose = (id: string) => {
    const p = PROGRAMS.find((q) => q.id === id) as LoopProgram;
    setPid(id);
    setSrc(p.initial);
  };

  const vstate = (v: Verdict | undefined) => (!v ? 'na' : v.kind);
  const countText = (v: Verdict) =>
    v.kind === 'ok' ? (en ? `checked in ${v.count} states` : `probada en ${v.count} estados`) : v.kind === 'fail' ? (en ? `fails in ${v.failures} of ${v.count} states; the smallest:` : `falla en ${v.failures} de ${v.count} estados; el más pequeño:`) : en ? 'no state in the box satisfies the hypothesis' : 'ningún estado de la caja cumple la hipótesis';

  let verdict: { tone: 'good' | 'warn' | 'info'; text: string };
  if (!compiled.ok) verdict = { tone: 'info', text: `No se entiende el predicado: ${compiled.error}.` };
  else if (!report) verdict = { tone: 'info', text: '' };
  else if (report.init.kind === 'fail')
    verdict = { tone: 'warn', text: 'Demasiado fuerte: ni siquiera se cumple al llegar al bucle. Un invariante tiene que valer en el estado inicial.' };
  else if (!report.runs.ok)
    verdict = { tone: 'warn', text: 'No es un invariante: falla en una ejecución real. Busca un predicado que valga en cada vuelta.' };
  else if (report.maint.kind === 'fail')
    verdict = {
      tone: 'warn',
      text: 'Cierto en todas las ejecuciones, pero **no inductivo**: hay estados que lo cumplen, cumplen la guarda y salen de él tras una vuelta. Esos estados no se alcanzan, pero la demostración no puede saberlo si el invariante no lo dice. Refuérzalo.',
    };
  else if (report.exit.kind === 'fail')
    verdict = { tone: 'warn', text: 'Inductivo, pero **demasiado débil**: junto con la guarda falsa no implica la postcondición. Añade lo que falta para que la salida la fuerce.' };
  else
    verdict = {
      tone: 'good',
      text: 'Inductivo y suficiente en toda la caja: con él, la corrección parcial se demuestra en tres líneas. Falta la terminación.',
    };

  if (en) {
    if (!compiled.ok) verdict = { tone: 'info', text: `Cannot parse the predicate: ${errorText(compiled.error)}.` };
    else if (!report) verdict = { tone: 'info', text: '' };
    else if (report.init.kind === 'fail') verdict = { tone: 'warn', text: 'Too strong: it does not even hold on entering the loop. An invariant must hold in the initial state.' };
    else if (!report.runs.ok) verdict = { tone: 'warn', text: 'Not an invariant: it fails in an actual execution. Find a predicate that holds on every iteration.' };
    else if (report.maint.kind === 'fail') verdict = { tone: 'warn', text: 'True in every execution, but **not inductive**: some states satisfy it and the guard but leave it after one iteration. Those states are unreachable, but the proof cannot know that unless the invariant says so. Strengthen it.' };
    else if (report.exit.kind === 'fail') verdict = { tone: 'warn', text: 'Inductive, but **too weak**: together with the false guard it does not imply the postcondition. Add what is needed to force the postcondition at exit.' };
    else verdict = { tone: 'good', text: 'Inductive and sufficient throughout the box: partial correctness follows in three lines. Termination remains to be shown.' };
  }
  const inputStyle: CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    fontFamily: 'var(--font-mono)',
    fontSize: '0.95rem',
    padding: '0.35rem 0.5rem',
    borderRadius: 7,
    borderStyle: 'solid',
    borderWidth: '1.5px',
    ...sides(compiled.ok ? 'var(--line-strong)' : 'var(--danger-ink)'),
    backgroundColor: 'var(--surface)',
    color: 'var(--ink)',
  };

  return (
    <Widget
      locale={locale}
      onReset={() => choose('bm')}
      hint={en ? 'Write a predicate using the loop variables (and, or, not, ==, <=, //, %, gcd...). Try the suggestions first.' : 'Escribe un predicado con las variables del bucle (and, or, not, ==, <=, //, %, gcd...). Prueba primero las sugerencias.'}
      controls={
        <>
          <Select label={en ? 'Loop' : 'Bucle'} value={pid} options={PROGRAMS.map((p) => ({ value: p.id, label: en ? ({ 'Sumas que no bajan de 0': 'Sums that never fall below 0', 'Suma de 1 a n': 'Sum from 1 to n', 'División entera': 'Integer division', 'Euclides por restas': 'Euclid by subtraction' } as Record<string, string>)[p.label] ?? p.label : p.label }))} onChange={(v) => choose(v)} />
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', lineHeight: 1.45 }}>
            <RichText text={`${en ? 'Box' : 'Caja'}: ${vars.map((v) => `$${v} \\in [${prog.box[v][0]}, ${prog.box[v][1]}]$`).join(', ')}.`} />
          </div>
        </>
      }
      readouts={
        <>
          {report && <Readout label={en ? 'States in the box' : 'Estados de la caja'} value={String(report.boxSize)} />}
          {report && <Readout label={en ? 'States reached in executions' : 'Estados alcanzados en ejecuciones'} value={String(report.runs.states)} />}
          {verdict.text && (
            <Callout tone={verdict.tone}>
              <RichText text={verdict.text} />
            </Callout>
          )}
        </>
      }
    >
      <pre
        style={{
          margin: 0,
          overflowX: 'auto',
          ...mono,
          fontSize: '0.8rem',
          lineHeight: 1.55,
          backgroundColor: 'var(--surface-sunken)',
          borderRadius: 8,
          padding: '0.5rem 0.7rem',
          color: 'var(--ink)',
        }}
      >
        {prog.code.map((l, k) => (
          <div key={k} style={{ color: l.startsWith('#') ? 'var(--ink-2)' : 'var(--ink)', fontWeight: k === prog.guardLine ? 650 : 400 }}>
            {l}
            {k === prog.guardLine && <span style={{ color: 'var(--ink-2)', fontWeight: 400 }}>{en ? '   # I is evaluated here' : '   # aquí se evalúa I'}</span>}
          </div>
        ))}
      </pre>

      <label style={{ display: 'block', marginTop: '0.6rem', fontSize: '0.84rem', fontWeight: 650, color: 'var(--ink)' }}>
        {en ? 'Candidate invariant' : 'Invariante candidato'} <span style={{ fontFamily: 'var(--font-mono)' }}>I</span>
        <input value={src} spellCheck={false} autoComplete="off" onChange={(e) => setSrc(e.target.value)} style={{ ...inputStyle, marginTop: '0.25rem' }} aria-label={en ? 'Candidate invariant' : 'Invariante candidato'} />
      </label>
      {!compiled.ok && <div style={{ color: 'var(--danger-ink)', fontSize: '0.8rem', marginTop: '0.2rem' }}>{errorText(compiled.error)}</div>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.4rem', alignItems: 'center' }}>
        <span style={{ fontSize: '0.78rem', color: 'var(--ink-2)' }}>{en ? 'Try:' : 'Prueba:'}</span>
        {prog.suggestions.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSrc(s)}
            style={{
              ...mono,
              cursor: 'pointer',
              padding: '0.15rem 0.45rem',
              borderRadius: 6,
              borderStyle: 'solid',
              borderWidth: 1,
              ...sides(s === src ? 'var(--accent)' : 'var(--line-strong)'),
              backgroundColor: s === src ? 'var(--accent-softer)' : 'var(--surface)',
              color: 'var(--ink)',
            }}
          >
            {s}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.5rem', marginTop: '0.7rem' }}>
        <Card locale={locale} title={en ? '0. True in executions' : '0. Cierto en las ejecuciones'} tex={en ? 'what testing observes: $I$ at the loop head, iteration by iteration' : 'lo que se observa probando: $I$ en la cabeza del bucle, vuelta a vuelta'} verdict={report ? (report.runs.ok ? 'ok' : 'fail') : 'na'}>
          {report &&
            (report.runs.ok ? (
              <span style={{ color: 'var(--ink-2)' }}>{en ? `holds in all ${report.runs.states} states reached by executions from the box` : `vale en los ${report.runs.states} estados que alcanzan las ejecuciones desde la caja`}</span>
            ) : (
              <>
                {en ? 'after' : 'tras'} {report.runs.stepAt} {en ? 'iterations' : 'vueltas'}: <span style={mono}>{fmtState(report.runs.cex!, vars)}</span>
              </>
            ))}
        </Card>
        <Card locale={locale} title={en ? '1. Initialization' : '1. Inicialización'} tex={en ? '$\\text{Pre} \\Rightarrow I$ after the initial assignment' : '$\\text{Pre} \\Rightarrow I$ tras la asignación inicial'} verdict={vstate(report?.init)}>
          {report && report.init.kind !== 'vacuous' && (
            <>
              <span style={{ color: 'var(--ink-2)' }}>{countText(report.init)}</span>
              {report.init.kind === 'fail' && (
                <div style={mono}>{fmtState(report.init.cex.before, vars)}</div>
              )}
            </>
          )}
        </Card>
        <Card locale={locale} title={en ? '2. Maintenance' : '2. Mantenimiento'} tex={en ? '$I \\wedge B \\Rightarrow I$ after one iteration, for every state in the box satisfying Pre' : '$I \\wedge B \\Rightarrow I$ tras una vuelta, para todo estado de la caja que cumple Pre'} verdict={vstate(report?.maint)}>
          {report && report.maint.kind !== 'vacuous' && (
            <>
              <span style={{ color: 'var(--ink-2)' }}>{countText(report.maint)}</span>
              {report.maint.kind === 'fail' && (
                <div style={mono}>
                  <div>{en ? 'before' : 'antes'}: {fmtState(report.maint.cex.before, vars)}</div>
                  <div>{en ? 'after' : 'después'}: {fmtState(report.maint.cex.after!, vars)}</div>
                </div>
              )}
            </>
          )}
        </Card>
        <Card locale={locale} title={en ? '3. Exit' : '3. Salida'} tex={en ? '$I \\wedge \\neg B \\Rightarrow \\text{Post}$, for every state in the box satisfying Pre' : '$I \\wedge \\neg B \\Rightarrow \\text{Post}$, para todo estado de la caja que cumple Pre'} verdict={vstate(report?.exit)}>
          {report && report.exit.kind !== 'vacuous' && (
            <>
              <span style={{ color: 'var(--ink-2)' }}>{countText(report.exit)}</span>
              {report.exit.kind === 'fail' && <div style={mono}>{fmtState(report.exit.cex.before, vars)}</div>}
            </>
          )}
        </Card>
      </div>
    </Widget>
  );
}
