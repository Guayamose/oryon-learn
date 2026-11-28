import type { Locale } from '@/lib/i18n';
import { english, translateParseError } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Select, Toggle, Readout, Callout, RichText, ControlGroup, Tex } from '@/widgets/kit';
import { parse, tex, evalF, varsOf, valuations, imp, not, C_TRUE, C_BAD, MATH_FONT, r2, type F, type Valuation } from './lib';

/*
  Interactivo 4 de m01-l01: la consecuencia lógica como inclusión de modelos.
  Pregunta: ¿qué significa exactamente Γ ⊨ ψ, y por qué no es lo mismo que «ψ es verdadera»?
  Las 8 valoraciones de p, q, r son los vértices del cubo {0,1}³. Cada vértice muestra qué premisas y si la
  conclusión se cumplen; los modelos de Γ se rellenan y los contraejemplos (modelos de Γ que no lo son de ψ) se
  marcan en rojo. Γ ⊨ ψ si y solo si no hay ninguno. El teorema de la deducción se ve moviendo una premisa a la
  conclusión como antecedente: el conjunto de contraejemplos no cambia.
*/

const VARS = ['p', 'q', 'r'];
const PCOL = ['var(--viz-1)', 'var(--viz-7)', 'var(--viz-4)'];
const CCOL = 'var(--viz-5)';

type PresetKey = 'affirm' | 'mp' | 'trans' | 'deny' | 'resol' | 'exfalso' | 'taut';
const PRESETS: Record<PresetKey, { label: string; prem: string[]; concl: string }> = {
  affirm: { label: 'Afirmar el consecuente', prem: ['p → q', 'q', ''], concl: 'p' },
  mp: { label: 'Modus ponens', prem: ['p → q', 'p', ''], concl: 'q' },
  trans: { label: 'Transitividad del condicional', prem: ['p → q', 'q → r', ''], concl: 'p → r' },
  deny: { label: 'Negar el antecedente', prem: ['p → q', '¬p', ''], concl: '¬q' },
  resol: { label: 'El patrón de la resolución', prem: ['p ∨ q', '¬p ∨ r', ''], concl: 'q ∨ r' },
  exfalso: { label: 'Premisas inconsistentes', prem: ['p', '¬p', ''], concl: 'r' },
  taut: { label: 'Sin premisas: una tautología', prem: ['', '', ''], concl: '(p → q) ∨ (q → p)' },
};

type Parsed = { ok: true; f: F } | { ok: false; msg: string };
function parseIn(s: string): Parsed | null {
  if (s.trim() === '') return null;
  const r = parse(s);
  if (!r.ok) return { ok: false, msg: r.error.message };
  const bad = varsOf(r.f).filter((x) => !VARS.includes(x));
  if (bad.length) return { ok: false, msg: `usa solo p, q y r (sobra ${bad.join(', ')})` };
  return r;
}

// proyección del cubo: (p, q, r) → plano
const BX = 52;
const BY = 232;
const SX = 170;
const SY = 140;
const DX = 92;
const DY = 62;
const pos = (v: Valuation): [number, number] => [r2(BX + (v.p ? SX : 0) + (v.r ? DX : 0)), r2(BY - (v.q ? SY : 0) - (v.r ? DY : 0))];
const CW = 84;
const CH = 46;

export default function ConsequenceCube({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [preset, setPreset] = useState<PresetKey>('affirm');
  const [prem, setPrem] = useState<string[]>(PRESETS.affirm.prem);
  const [concl, setConcl] = useState(PRESETS.affirm.concl);
  const [deduct, setDeduct] = useState(false);

  const choose = (k: PresetKey) => {
    setPreset(k);
    setPrem([...PRESETS[k].prem]);
    setConcl(PRESETS[k].concl);
    setDeduct(false);
  };

  const parsedPrem = prem.map(parseIn);
  const parsedConcl = parseIn(concl);
  const premF = parsedPrem.map((p) => (p && p.ok ? p.f : null));
  const conclF = parsedConcl && parsedConcl.ok ? parsedConcl.f : null;

  // con el teorema de la deducción: la última premisa pasa a ser antecedente de la conclusión
  const lastIdx = premF.reduce((acc, f, i) => (f ? i : acc), -1);
  const canDeduct = lastIdx >= 0 && !!conclF;
  const useDeduct = deduct && canDeduct;
  const gamma = premF.map((f, i) => (useDeduct && i === lastIdx ? null : f));
  const goal: F | null = conclF ? (useDeduct ? imp(premF[lastIdx]!, conclF) : conclF) : null;

  const rows = useMemo(() => valuations(VARS), []);
  const info = rows.map((v) => {
    const sat = gamma.map((f) => (f ? evalF(f, v) : null));
    const model = sat.every((s) => s !== false);
    const c = goal ? evalF(goal, v) : null;
    return { v, sat, model, c, counter: model && c === false };
  });
  const nModels = info.filter((x) => x.model).length;
  const nGoal = goal ? info.filter((x) => x.c).length : 0;
  const counters = info.filter((x) => x.counter);
  const entails = goal !== null && counters.length === 0;

  const gammaTex = gamma.filter(Boolean).map((f) => tex(f!));
  const judgement = goal ? `${gammaTex.length ? `\\{${gammaTex.join(',\\ ')}\\} ` : ''}${entails ? '\\models' : '\\not\\models'} ${tex(goal)}` : '';
  const refutation = goal ? `\\{${[...gammaTex, tex(not(goal))].join(',\\ ')}\\}` : '';

  const inputStyle = (bad: boolean, color: string) => ({
    width: '100%',
    boxSizing: 'border-box' as const,
    font: `0.98rem ${MATH_FONT}`,
    padding: '0.3rem 0.45rem 0.3rem 0.55rem',
    borderRadius: 7,
    // propiedades largas: mezclar `border` y `borderLeft` con var() hace que la hidratación vea estilos distintos
    borderStyle: 'solid',
    borderWidth: '1.5px 1.5px 1.5px 5px',
    borderColor: `${Array(3).fill(bad ? 'var(--danger-ink)' : 'var(--line-strong)').join(' ')} ${color}`,
    background: 'var(--surface)',
    color: 'var(--ink)',
  });

  const edges: [Valuation, Valuation][] = [];
  for (const a of rows)
    for (const b of rows) {
      const diff = VARS.filter((x) => a[x] !== b[x]);
      if (diff.length === 1 && !a[diff[0]]) edges.push([a, b]);
    }

  return (
    <Widget locale={locale}
      onReset={() => choose('affirm')}
      hint={tr("Elige un argumento o escribe premisas y conclusión con $p, q, r$. Un vértice rojo es una valoración que cumple todas las premisas y no la conclusión.")}
      controls={
        <>
          <Select label={tr("Argumento")} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: tr(PRESETS[k].label) }))} onChange={choose} />
          <ControlGroup title={tr("Premisas $\\Gamma$ (vacías si sobran)")}>
            <div style={{ display: 'grid', gap: '0.3rem' }}>
              {prem.map((s, i) => (
                <div key={i} style={{ minWidth: 0 }}>
                  <input
                    value={s}
                    aria-label={`${en ? "Premise" : "Premisa"} ${i + 1}`}
                    spellCheck={false}
                    onChange={(e) => {
                      const next = [...prem];
                      next[i] = e.target.value;
                      setPrem(next);
                    }}
                    style={{ ...inputStyle(!!parsedPrem[i] && !parsedPrem[i]!.ok, PCOL[i]), opacity: useDeduct && i === lastIdx ? 0.45 : 1 }}
                  />
                  {parsedPrem[i] && !parsedPrem[i]!.ok && <div style={{ fontSize: 'var(--text-xs)', color: 'var(--danger-ink)' }}>{en ? translateParseError((parsedPrem[i] as { msg: string }).msg) : (parsedPrem[i] as { msg: string }).msg}</div>}
                </div>
              ))}
            </div>
          </ControlGroup>
          <ControlGroup title={tr("Conclusión $\\psi$")}>
            <input value={concl} aria-label={tr("Conclusión")} spellCheck={false} onChange={(e) => setConcl(e.target.value)} style={inputStyle(!!parsedConcl && !parsedConcl.ok, CCOL)} />
            {parsedConcl && !parsedConcl.ok && <div style={{ fontSize: 'var(--text-xs)', color: 'var(--danger-ink)' }}>{en ? translateParseError(parsedConcl.msg) : parsedConcl.msg}</div>}
          </ControlGroup>
          <Toggle label={tr("Teorema de la deducción: pasar la última premisa a la conclusión")} checked={useDeduct} onChange={setDeduct} disabled={!canDeduct} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Modelos de $\\Gamma$")} value={`${nModels} ${en ? "of" : "de"} 8`} />
          <Readout label={tr("Modelos de la conclusión")} value={goal ? `${nGoal} ${en ? "of" : "de"} 8` : '?'} />
          <Readout label={tr("Contraejemplos")} value={goal ? String(counters.length) : '?'} color={counters.length ? C_BAD : undefined} emphasis />
          {goal && <Readout label={tr("$\\Gamma \\cup \\{\\lnot\\psi\\}$ es")} value={counters.length ? tr("satisfacible") : tr("insatisfacible")} />}
          {goal && nModels === 0 && (
            <Callout tone="warn">
              <RichText text={tr("Las premisas no tienen ningún modelo: son inconsistentes. No hay contraejemplo posible, así que se sigue **cualquier** conclusión.")} />
            </Callout>
          )}
          {goal && nModels > 0 && gammaTex.length === 0 && entails && (
            <Callout tone="good">
              <RichText text={tr("Sin premisas, $\\models \\psi$ dice que $\\psi$ vale en las 8 valoraciones: es una tautología.")} />
            </Callout>
          )}
          {goal && counters.length > 0 && (
            <Callout tone="warn">
              <RichText text={`${en ? "Does not follow. Counterexample:" : "No se sigue. Contraejemplo:"} ${VARS.map((x) => `$${x} = ${counters[0].v[x] ? 1 : 0}$`).join(', ')}.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ fontSize: '1.05rem', textAlign: 'center', minHeight: '2rem', overflowX: 'auto', overflowY: 'hidden', color: entails ? 'var(--ink)' : 'var(--ink)' }}>
        {goal ? <Tex>{judgement}</Tex> : <span style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-3)' }}>{""}{tr("Escribe una conclusión.")}{""}</span>}
      </div>
      <svg viewBox="0 0 400 300" width="100%" role="img" aria-label={tr("Las ocho valoraciones de p, q y r como vértices de un cubo")} style={{ display: 'block', maxWidth: 560, margin: '0 auto' }}>
        {/* aristas del cubo: valoraciones que difieren en una variable */}
        {edges.map(([a, b], i) => {
          const [x1, y1] = pos(a);
          const [x2, y2] = pos(b);
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--viz-axis)" strokeWidth={1.4} />;
        })}
        {/* ejes */}
        <text x={r2(BX + SX / 2)} y={BY + 40} textAnchor="middle" style={{ font: `italic 13px ${MATH_FONT}`, fill: 'var(--viz-text)' }}>
          p →
        </text>
        <text x={BX - 38} y={r2(BY - SY / 2)} textAnchor="middle" style={{ font: `italic 13px ${MATH_FONT}`, fill: 'var(--viz-text)' }}>
          q ↑
        </text>
        <text x={r2(BX + SX + DX / 2 + 40)} y={r2(BY - DY / 2 + 18)} textAnchor="middle" style={{ font: `italic 13px ${MATH_FONT}`, fill: 'var(--viz-text)' }}>
          r ↗
        </text>
        {info.map((x, i) => {
          const [cx, cy] = pos(x.v);
          const stroke = x.counter ? C_BAD : x.model && x.c ? C_TRUE : 'var(--line-strong)';
          const fill = x.counter ? 'color-mix(in srgb, var(--danger-ink) 16%, var(--surface))' : x.model ? `color-mix(in srgb, ${C_TRUE} 22%, var(--surface))` : 'var(--surface-2)';
          const slots = [...x.sat.map((s, j) => ({ s, c: PCOL[j], kind: 'p' as const })).filter((o) => o.s !== null), ...(x.c !== null ? [{ s: x.c, c: CCOL, kind: 'c' as const }] : [])];
          const sw = 11;
          const sg = 4;
          const total = slots.length * sw + (slots.length - 1) * sg;
          return (
            <g key={i} transform={`translate(${r2(cx - CW / 2)}, ${r2(cy - CH / 2)})`}>
              <rect width={CW} height={CH} rx={8} fill={fill} stroke={stroke} strokeWidth={x.counter ? 2.6 : x.model ? 2 : 1.2} />
              <text x={CW / 2} y={17} textAnchor="middle" style={{ font: '600 12.5px var(--font-mono)', fill: 'var(--ink)' }}>
                {`${x.v.p ? 1 : 0}${x.v.q ? 1 : 0}${x.v.r ? 1 : 0}`}
              </text>
              {x.counter && (
                <text x={CW - 9} y={16} textAnchor="middle" style={{ font: '800 13px var(--font-sans)', fill: C_BAD }}>
                  ✗
                </text>
              )}
              {slots.map((o, j) => {
                const sx = r2(CW / 2 - total / 2 + j * (sw + sg));
                return o.kind === 'c' ? (
                  <rect key={j} x={sx + 1} y={27} width={sw - 2} height={sw - 2} transform={`rotate(45 ${r2(sx + sw / 2)} ${27 + (sw - 2) / 2})`} fill={o.s ? o.c : 'none'} stroke={o.c} strokeWidth={1.6} />
                ) : (
                  <rect key={j} x={sx} y={26} width={sw} height={sw} rx={2.5} fill={o.s ? o.c : 'none'} stroke={o.c} strokeWidth={1.6} />
                );
              })}
            </g>
          );
        })}
      </svg>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 1rem', margin: '0.2rem 0.2rem 0', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
        <span>
          <span style={{ display: 'inline-block', width: 12, height: 10, borderRadius: 3, background: `color-mix(in srgb, ${C_TRUE} 30%, var(--surface))`, border: `1.5px solid ${C_TRUE}`, marginRight: 5, verticalAlign: '-1px' }} />
          {""}{tr("modelo de las premisas")}{"\n        "}</span>
        <span>
          <span style={{ display: 'inline-block', width: 12, height: 10, borderRadius: 3, background: 'color-mix(in srgb, var(--danger-ink) 18%, var(--surface))', border: `1.5px solid ${C_BAD}`, marginRight: 5, verticalAlign: '-1px' }} />
          {""}{tr("contraejemplo")}{"\n        "}</span>
        <span>{""}{tr("etiqueta: valores de p, q, r; cuadrados: premisas (lleno = se cumple); rombo: conclusión")}{""}</span>
      </div>
      {goal && (
        <div style={{ marginTop: '0.45rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
          <RichText
            text={`${en ? "Refutation" : "Refutación"}: ${refutation}$ ${counters.length ? tr("tiene modelos (los vértices rojos)") : tr("no tiene ningún modelo")}, ${en ? "so the consequence" : "así que la consecuencia"} ${counters.length ? tr("falla") : tr("vale")}.`}
          />
        </div>
      )}
    </Widget>
  );
}
