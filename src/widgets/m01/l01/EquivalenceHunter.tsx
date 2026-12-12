import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Select, Button, Readout, Callout, RichText, ControlGroup, Tex } from '@/widgets/kit';
import { P, parse, tex, show, evalF, varsOf, valuations, getAt, setAt, eq, fmtVal, needParens, RULES, TEXSYM, texVar, C_TRUE, C_FALSE, C_BAD, MATH_FONT, type F, type Rule } from './lib';

/*
  Interactivo 2 de m01-l01: cazador de equivalencias.
  Pregunta: ¿cómo se demuestra que dos fórmulas son equivalentes, y cómo se detecta un paso que no lo es?
  A la izquierda de la tabla, la fórmula de partida φ (fija); a la derecha, ψ, que el lector reescribe: toca una
  subfórmula de ψ y aplica una regla. Algunas reglas de la lista son leyes y otras solo lo parecen. La tabla de
  verdad conjunta marca en rojo las filas en que φ y ψ difieren, y cada paso que rompe la equivalencia queda
  señalado con la valoración que lo delata.
*/

type ChKey = 'negimp' | 'ifcond' | 'twoimp' | 'cases' | 'contra' | 'free';
interface Challenge {
  label: string;
  phi: F;
  goal: F | null;
  ban?: string[];
  intro: string;
}
const CH: Record<ChKey, Challenge> = {
  negimp: { label: 'Negar un condicional', phi: P('¬(p → q)'), goal: P('p ∧ ¬q'), intro: 'Lleva $\\lnot(p \\to q)$ a una fórmula sin $\\to$ con las negaciones pegadas a las variables.' },
  ifcond: { label: 'Simplificar la condición de un if', phi: P('¬(¬p ∨ ¬q) ∨ p ∧ r'), goal: P('p ∧ (q ∨ r)'), intro: 'Deja la condición en la forma $p \\land (q \\lor r)$.' },
  twoimp: { label: 'Dos condicionales con el mismo antecedente', phi: P('(p → q) ∧ (p → r)'), goal: P('p → q ∧ r'), intro: 'Llega a $p \\to q \\land r$.' },
  cases: { label: 'Razonar por casos', phi: P('p ∧ q ∨ p ∧ ¬q'), goal: P('p'), intro: 'Reduce la fórmula a $p$.' },
  contra: { label: 'El contrarrecíproco, sin usarlo', phi: P('p → q'), goal: P('¬q → ¬p'), ban: ['contra'], intro: 'Llega a $\\lnot q \\to \\lnot p$ sin la regla del contrarrecíproco: es un teorema, no un axioma.' },
  free: { label: 'Libre: escribe tu fórmula', phi: P('¬(p ∧ (q ∨ r))'), goal: null, intro: 'Escribe una fórmula y reescríbela como quieras.' },
};

interface Step {
  f: F;
  rule: Rule | null;
  /** valoración en la que este paso cambió el valor (si rompió la equivalencia) */
  witness: Record<string, boolean> | null;
}

const initialHistory = (k: ChKey): Step[] => {
  const phi = CH[k].phi;
  if (k !== 'negimp') return [{ f: phi, rule: null, witness: null }];
  // estado inicial que ya enseña algo: un primer paso tentador que no es una ley
  const bad = RULES.find((r) => r.id === 'neg-imp-bad')!;
  const f1 = bad.apply(phi)!;
  return [
    { f: phi, rule: null, witness: null },
    { f: f1, rule: bad, witness: firstDiff(phi, f1) },
  ];
};

function firstDiff(f: F, g: F): Record<string, boolean> | null {
  const vs = varsOf(f, g);
  if (vs.length > 10) return null;
  return valuations(vs).find((v) => evalF(f, v) !== evalF(g, v)) ?? null;
}

export default function EquivalenceHunter({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [ch, setCh] = useState<ChKey>('negimp');
  const [hist, setHist] = useState<Step[]>(() => initialHistory('negimp'));
  const [sel, setSel] = useState('');
  const [hover, setHover] = useState<string | null>(null);
  const [freeSrc, setFreeSrc] = useState(show(CH.free.phi));
  const [freePhi, setFreePhi] = useState<F>(CH.free.phi);

  const C = CH[ch];
  const phi = ch === 'free' ? freePhi : C.phi;
  const psi = hist[hist.length - 1].f;
  const vars = useMemo(() => varsOf(phi, psi), [phi, psi]);
  const rows = useMemo(() => (vars.length <= 5 ? valuations(vars) : []), [vars]);
  const diffRows = rows.filter((v) => evalF(phi, v) !== evalF(psi, v));
  const allRowsDiff = useMemo(() => (vars.length <= 10 ? valuations(vars).filter((v) => evalF(phi, v) !== evalF(psi, v)).length : null), [vars, phi, psi]);
  const equivalent = allRowsDiff === 0;
  const badSteps = hist.filter((s) => s.witness);
  const selF = getAt(psi, sel) ?? psi;
  const reached = C.goal ? eq(psi, C.goal) : false;

  const applicable = RULES.filter((r) => !(C.ban ?? []).includes(r.id) && r.apply(selF) !== null);

  const choose = (k: ChKey) => {
    setCh(k);
    setHist(k === 'free' ? [{ f: freePhi, rule: null, witness: null }] : initialHistory(k));
    setSel('');
  };
  const reset = () => {
    setFreeSrc(show(CH.free.phi));
    setFreePhi(CH.free.phi);
    choose('negimp');
  };

  const apply = (r: Rule) => {
    const out = r.apply(selF);
    if (!out) return;
    const next = setAt(psi, sel, out);
    setHist([...hist, { f: next, rule: r, witness: firstDiff(psi, next) }]);
  };

  const undo = () => {
    if (hist.length <= 1) return;
    setHist(hist.slice(0, -1));
    setSel('');
  };

  // fórmula clicable: cada subfórmula es un span que se puede seleccionar
  const render = (f: F, path: string, wrap: boolean): ReactNode => {
    const active = path === sel;
    const hov = path === hover && !active;
    let inner: ReactNode;
    if (f.k === 'var') inner = <Tex>{texVar(f.name)}</Tex>;
    else if (f.k === 'const') inner = <Tex>{f.v ? String.raw`\top` : String.raw`\bot`}</Tex>;
    else if (f.k === 'not') {
      const paren = !(f.a.k === 'var' || f.a.k === 'const' || f.a.k === 'not');
      inner = (
        <>
          <Tex>{String.raw`\lnot`}</Tex>
          {render(f.a, path + 'a', paren)}
        </>
      );
    } else
      inner = (
        <>
          {render(f.a, path + 'a', needParens(f.k, f.a, 'a'))}
          <span style={{ padding: '0 0.3em' }}>
            <Tex>{TEXSYM[f.k]}</Tex>
          </span>
          {render(f.b, path + 'b', needParens(f.k, f.b, 'b'))}
        </>
      );
    return (
      <span
        key={path}
        role="button"
        tabIndex={0}
        aria-label={`${en ? 'Select' : 'Seleccionar'} ${show(f)}`}
        aria-pressed={active}
        onClick={(e) => {
          e.stopPropagation();
          setSel(path);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            setSel(path);
          }
        }}
        onMouseOver={(e) => {
          e.stopPropagation();
          setHover(path);
        }}
        onMouseOut={(e) => {
          e.stopPropagation();
          setHover(null);
        }}
        style={{
          cursor: 'pointer',
          borderRadius: 5,
          padding: '0.05em 0.04em',
          background: active ? 'color-mix(in srgb, var(--accent) 16%, transparent)' : hov ? 'var(--surface-3)' : 'transparent',
          boxShadow: active ? 'inset 0 -2px 0 var(--accent)' : 'none',
          outline: 'none',
        }}
      >
        {wrap ? <Tex>{'('}</Tex> : null}
        {inner}
        {wrap ? <Tex>{')'}</Tex> : null}
      </span>
    );
  };

  const cell = (b: boolean, bad = false) => (
    <span style={{ display: 'inline-block', minWidth: 22, padding: '0 5px', borderRadius: 4, fontWeight: 700, fontFamily: 'var(--font-mono)', background: `color-mix(in srgb, ${b ? C_TRUE : C_FALSE} ${bad ? 34 : 18}%, transparent)`, color: 'var(--ink)' }}>{b ? 1 : 0}</span>
  );

  const thStyle = { padding: '0.25rem 0.45rem', fontWeight: 600, color: 'var(--ink-2)', borderBottom: '1px solid var(--line-strong)', textAlign: 'center' as const };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={tr("Toca una subfórmula de $\\psi$ y aplica una regla. Las filas rojas son valoraciones en las que $\\varphi$ y $\\psi$ ya no coinciden.")}
      controls={
        <>
          <Select label={tr("Reto")} value={ch} options={(Object.keys(CH) as ChKey[]).map((k) => ({ value: k, label: tr(CH[k].label) }))} onChange={choose} />
          {ch === 'free' && (
            <ControlGroup title={tr("Fórmula de partida $\\varphi$")}>
              <input
                value={freeSrc}
                onChange={(e) => {
                  setFreeSrc(e.target.value);
                  const r = parse(e.target.value);
                  if (r.ok && varsOf(r.f).length <= 5) {
                    setFreePhi(r.f);
                    setHist([{ f: r.f, rule: null, witness: null }]);
                    setSel('');
                  }
                }}
                spellCheck={false}
                aria-label={tr("Fórmula de partida")}
                style={{ width: '100%', boxSizing: 'border-box', font: `1rem ${MATH_FONT}`, padding: '0.35rem 0.5rem', borderRadius: 7, border: '1.5px solid var(--line-strong)', background: 'var(--surface)', color: 'var(--ink)' }}
              />
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>{""}{tr("Hasta 5 variables. Admite ~ & | ->.")}{""}</span>
            </ControlGroup>
          )}
          <ControlGroup title={tr("Reglas aplicables")}>
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', overflowX: 'auto', overflowY: 'hidden' }}>
              <RichText text={`${en ? 'to subformula' : 'a la subfórmula'} $${tex(selF)}$`} />
            </div>
            {applicable.length === 0 && <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>{""}{tr("Ninguna regla encaja con esta subfórmula: selecciona otra.")}{""}</span>}
            <div style={{ display: 'grid', gap: '0.3rem' }}>
              {applicable.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => apply(r)}
                  style={{ textAlign: 'left', display: 'grid', gap: '0.1rem', padding: '0.35rem 0.5rem', borderRadius: 7, border: '1px solid var(--line-strong)', background: 'var(--surface-2)', color: 'var(--ink)', cursor: 'pointer', minWidth: 0 }}
                >
                  <span style={{ fontSize: 'var(--text-xs)', fontWeight: 650 }}>{tr(r.name)}</span>
                  <span style={{ fontSize: '0.78rem', color: 'var(--ink-2)', overflowX: 'auto', overflowY: 'hidden' }}>
                    <Tex>{r.tex}</Tex>
                  </span>
                </button>
              ))}
            </div>
          </ControlGroup>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={undo} disabled={hist.length <= 1}>
              {""}{tr("Deshacer")}{"\n            "}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Pasos")} value={`${hist.length - 1}${badSteps.length ? ` (${badSteps.length} ${en ? 'not laws' : 'sin ser ley'})` : ''}`} />
          <Readout label={tr("Filas en que difieren")} value={allRowsDiff === null ? tr("demasiadas variables") : `${allRowsDiff} ${en ? 'of' : 'de'} ${2 ** vars.length}`} emphasis={!equivalent} />
          <Readout label={tr("¿$\\varphi \\equiv \\psi$?")} value={equivalent ? (en ? 'yes' : 'sí') : 'no'} color={equivalent ? C_TRUE : C_BAD} />
          {!equivalent && diffRows[0] && <Readout label={tr("Contraejemplo")} value={fmtVal(vars, diffRows[0])} />}
          {reached && (
            <Callout tone={badSteps.length ? 'warn' : 'good'}>
              <RichText text={badSteps.length ? tr("Has llegado a la forma pedida, pero algún paso no era una ley: la cadena no demuestra nada.") : en ? `Target reached in ${hist.length - 1} steps, all laws: this proves $\\varphi \\equiv \\psi$.` : `Objetivo alcanzado en ${hist.length - 1} pasos, todos leyes: es una demostración de $\\varphi \\equiv \\psi$.`} />
            </Callout>
          )}
          {!reached && hist[hist.length - 1].witness && (
            <Callout tone="warn">
              <RichText
                text={`«${tr(hist[hist.length - 1].rule!.name)}» ${en ? 'is not a law: with' : 'no es una ley: con'} ${fmtVal(varsOf(hist[hist.length - 2].f, psi), hist[hist.length - 1].witness!)} ${en ? 'the formula was' : 'la fórmula valía'} ${evalF(hist[hist.length - 2].f, hist[hist.length - 1].witness!) ? 1 : 0} ${en ? 'before the step and' : 'antes del paso y'} ${evalF(psi, hist[hist.length - 1].witness!) ? 1 : 0} ${en ? 'afterward' : 'después'}.`}
              />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginBottom: '0.5rem' }}>
        <RichText text={tr(C.intro)} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: '0.35rem 0.6rem', alignItems: 'baseline', marginBottom: '0.6rem' }}>
        <span style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-3)' }}>
          <Tex>{'\\varphi ='}</Tex>
        </span>
        <span style={{ font: `1.15rem ${MATH_FONT}`, color: 'var(--ink-2)', overflowWrap: 'anywhere' }}>
          <Tex>{tex(phi)}</Tex>
        </span>
        <span style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-3)' }}>
          <Tex>{'\\psi ='}</Tex>
        </span>
        <span style={{ fontSize: '1.3rem', color: 'var(--ink)', lineHeight: 1.75, overflowWrap: 'anywhere' }} onMouseLeave={() => setHover(null)}>
          {render(psi, '', false)}
        </span>
        {C.goal && (
          <>
            <span style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-3)' }}>{""}{tr("objetivo")}{""}</span>
            <span style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
              <Tex>{tex(C.goal)}</Tex>
              {reached && <span style={{ marginLeft: 8, color: 'var(--success-ink)', fontWeight: 700 }}>✓</span>}
            </span>
          </>
        )}
      </div>

      {rows.length > 0 ? (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', fontSize: 'var(--text-sm)', margin: '0 auto', minWidth: 260 }}>
            <thead>
              <tr>
                {vars.map((x) => (
                  <th key={x} style={{ ...thStyle, fontFamily: MATH_FONT, fontStyle: 'italic' }}>
                    {x}
                  </th>
                ))}
                <th style={{ ...thStyle, borderLeft: '1px solid var(--line-strong)' }}>
                  <Tex>{'\\varphi'}</Tex>
                </th>
                <th style={thStyle}>
                  <Tex>{'\\psi'}</Tex>
                </th>
                <th style={{ ...thStyle, width: 24 }} aria-label={tr("¿Difieren?")} />
              </tr>
            </thead>
            <tbody>
              {rows.map((v, i) => {
                const a = evalF(phi, v);
                const b = evalF(psi, v);
                const bad = a !== b;
                return (
                  <tr key={i} style={{ background: bad ? 'color-mix(in srgb, var(--danger-ink) 13%, transparent)' : i % 2 ? 'var(--surface-2)' : 'transparent' }}>
                    {vars.map((x) => (
                      <td key={x} style={{ padding: '0.18rem 0.45rem', textAlign: 'center', fontFamily: 'var(--font-mono)', color: 'var(--ink-2)' }}>
                        {v[x] ? 1 : 0}
                      </td>
                    ))}
                    <td style={{ padding: '0.18rem 0.45rem', textAlign: 'center', borderLeft: '1px solid var(--line-strong)' }}>{cell(a, bad)}</td>
                    <td style={{ padding: '0.18rem 0.45rem', textAlign: 'center' }}>{cell(b, bad)}</td>
                    <td style={{ padding: '0.18rem 0.3rem', textAlign: 'center', color: C_BAD, fontWeight: 800 }}>{bad ? '✗' : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-3)' }}>{""}{tr("Con más de 5 variables la tabla no cabe: mira las lecturas.")}{""}</div>
      )}

      <div style={{ marginTop: '0.7rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
        <div style={{ fontWeight: 650, marginBottom: '0.2rem' }}>{""}{tr("Cadena de reescrituras")}{""}</div>
        <ol style={{ margin: 0, paddingLeft: '1.3rem', display: 'grid', gap: '0.15rem' }}>
          {hist.map((s, i) => (
            <li key={i} style={{ color: s.witness ? C_BAD : 'var(--ink-2)' }}>
              <span style={{ fontSize: '0.95rem' }}>
                <Tex>{tex(s.f)}</Tex>
              </span>
              <span style={{ marginLeft: 6, fontSize: 'var(--text-xs)' }}>{s.rule ? `(${tr(s.rule.name)}${s.witness ? (en ? ': not a law' : ': no es ley') : ''})` : tr("(partida)")}</span>
            </li>
          ))}
        </ol>
      </div>
    </Widget>
  );
}
