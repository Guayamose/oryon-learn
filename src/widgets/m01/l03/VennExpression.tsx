import type { Locale } from '@/lib/i18n';
import { english, translateSetError } from './translations';
import { useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Widget, Select, Segmented, Toggle, Readout, Callout, RichText, Tex, useNarrow } from '@/widgets/kit';
import {
  VENN_W,
  VENN_H,
  VENN3,
  VENN4,
  REGION_PT3,
  REGION_PT4,
  SET_LABEL3,
  SET_LABEL4,
  SET_NAMES,
  parseExpr,
  evalAst,
  astTex,
  regionAt,
  rowToCode,
  regionTex,
  type Ell,
} from './lib';

/*
  Expresiones de conjuntos sobre Venn.
  Pregunta: ¿cuándo son iguales dos expresiones de conjuntos, para TODOS los conjuntos posibles?
  El lector escribe dos expresiones; cada una ilumina sus regiones del diagrama de 3 o 4 conjuntos y su fila de la
  tabla de verdad. Son iguales si y solo si iluminan las mismas regiones, es decir, si las fórmulas lógicas
  correspondientes son equivalentes. Si difieren, cada región distinta es un contraejemplo con un solo elemento.
*/

const C1 = 'var(--viz-1)';
const C2 = 'var(--viz-2)';
const BAD = 'var(--viz-8)';

type PresetKey = 'design' | 'demorgan' | 'distrib' | 'cancel' | 'diffassoc' | 'xor' | 'dist4' | 'xor4';
const PRESETS: Record<PresetKey, { label: string; n: 3 | 4; e: [string, string] }> = {
  design: { label: '(A ∪ B) ∖ (A ∩ C) frente a (A ∖ C) ∪ (B ∖ A)', n: 3, e: ['(A ∪ B) ∖ (A ∩ C)', '(A ∖ C) ∪ (B ∖ A)'] },
  demorgan: { label: 'De Morgan', n: 3, e: ['(A ∪ B)ᶜ', 'Aᶜ ∩ Bᶜ'] },
  distrib: { label: 'Distributiva', n: 3, e: ['A ∩ (B ∪ C)', '(A ∩ B) ∪ (A ∩ C)'] },
  cancel: { label: '¿(A ∪ B) ∖ B = A?', n: 3, e: ['(A ∪ B) ∖ B', 'A'] },
  diffassoc: { label: '¿La diferencia es asociativa?', n: 3, e: ['A ∖ (B ∖ C)', '(A ∖ B) ∖ C'] },
  xor: { label: 'La diferencia simétrica es asociativa', n: 3, e: ['(A △ B) △ C', 'A △ (B △ C)'] },
  dist4: { label: '4 conjuntos: distributiva mal aplicada', n: 4, e: ['(A ∩ B) ∪ (C ∩ D)', '(A ∪ C) ∩ (B ∪ D)'] },
  xor4: { label: '4 conjuntos: paridad', n: 4, e: ['A △ B △ C △ D', '((A △ B) ∪ (C △ D)) ∖ ((A △ B) ∩ (C △ D))'] },
};
const INITIAL: PresetKey = 'design';
const KEYS = ['∪', '∩', '∖', '△', 'ᶜ', '(', ')', 'U', '∅'];

const inputStyle = (color: string, ok: boolean): CSSProperties => ({
  minWidth: 0,
  width: '100%',
  padding: '0.4rem 0.55rem',
  borderRadius: 'var(--r-sm)',
  border: `1.5px solid ${ok ? color : BAD}`,
  background: 'var(--surface)',
  color: 'var(--ink)',
  fontSize: 'var(--text-md, 1rem)',
  fontFamily: 'var(--font-sans)',
  userSelect: 'text',
  WebkitUserSelect: 'text',
});

const ellAttrs = (e: Ell) => ({ cx: e.cx, cy: e.cy, rx: e.rx, ry: e.ry, transform: `rotate(${e.rot} ${e.cx} ${e.cy})` });

function VennSvg({
  locale,
  ells,
  lit,
  color,
  diff,
  selected,
  onSelect,
  title,
}: {
  locale: Locale;
  ells: Ell[];
  lit: boolean[] | null;
  color: string;
  diff: boolean[];
  selected: number | null;
  onSelect: (c: number) => void;
  title: string;
}) {
  const raw = useId();
  const id = raw.replace(/[^a-zA-Z0-9]/g, '');
  const n = ells.length;
  const pts = n === 3 ? REGION_PT3 : REGION_PT4;
  const labels = n === 3 ? SET_LABEL3 : SET_LABEL4;
  const codes = Array.from({ length: 1 << n }, (_, c) => c);
  const region = (c: number, fill: string, opacity: number, key: string) => {
    let inner = <rect x={0} y={0} width={VENN_W} height={VENN_H} fill={fill} fillOpacity={opacity} />;
    for (let i = 0; i < n; i++) if ((c >> i) & 1) inner = <g clipPath={`url(#${id}c${i})`}>{inner}</g>;
    return (
      <g key={key} mask={`url(#${id}m${c})`}>
        {inner}
      </g>
    );
  };
  const svgRef = useRef<SVGSVGElement>(null);
  const pick = (ev: PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const x = ((ev.clientX - r.left) / r.width) * VENN_W;
    const y = ((ev.clientY - r.top) / r.height) * VENN_H;
    onSelect(regionAt(x, y, ells));
  };
  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${VENN_W} ${VENN_H}`}
      width="100%"
      style={{ display: 'block', maxWidth: 420, margin: '0 auto', cursor: 'pointer', touchAction: 'manipulation' }}
      role="img"
      aria-label={`${locale === 'en' ? 'Venn diagram of' : 'Diagrama de Venn de'} ${title}`}
      onPointerDown={pick}
    >
      <defs>
        {ells.map((e, i) => (
          <clipPath key={i} id={`${id}c${i}`}>
            <ellipse {...ellAttrs(e)} />
          </clipPath>
        ))}
        {codes.map((c) => (
          <mask key={c} id={`${id}m${c}`} maskUnits="userSpaceOnUse" x={0} y={0} width={VENN_W} height={VENN_H}>
            <rect x={0} y={0} width={VENN_W} height={VENN_H} fill="white" />
            {ells.map((e, i) => (((c >> i) & 1) === 0 ? <ellipse key={i} {...ellAttrs(e)} fill="black" /> : null))}
          </mask>
        ))}
        <pattern id={`${id}h`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="7" stroke="var(--ink)" strokeWidth="1.6" opacity="0.55" />
        </pattern>
      </defs>
      <rect x={1} y={1} width={VENN_W - 2} height={VENN_H - 2} rx={10} fill="var(--viz-surface)" stroke="var(--ink-3)" strokeWidth={1} />
      {lit && codes.map((c) => (lit[c] ? region(c, color, 0.5, `l${c}`) : null))}
      {selected !== null && region(selected, `url(#${id}h)`, 1, 'sel')}
      {ells.map((e, i) => (
        <ellipse key={i} {...ellAttrs(e)} fill="none" stroke="var(--ink-2)" strokeWidth={1.4} />
      ))}
      {ells.map((_, i) => (
        <text key={i} x={labels[i][0]} y={labels[i][1]} textAnchor="middle" dominantBaseline="central" fontSize={17} fontStyle="italic" fontFamily="var(--font-serif, serif)" fill="var(--ink)">
          {SET_NAMES[i]}
        </text>
      ))}
      <text x={VENN_W - 12} y={VENN_H - 12} textAnchor="end" fontSize={13} fontStyle="italic" fontFamily="var(--font-serif, serif)" fill="var(--ink-3)">
        U
      </text>
      {codes.map((c) =>
        diff[c] ? (
          <g key={`d${c}`} pointerEvents="none">
            <circle cx={pts[c][0]} cy={pts[c][1]} r={7.5} fill="var(--viz-surface)" stroke={BAD} strokeWidth={2.2} />
            <circle cx={pts[c][0]} cy={pts[c][1]} r={2.6} fill={BAD} />
          </g>
        ) : null,
      )}
      {selected !== null && !diff[selected] && (
        <circle cx={pts[selected][0]} cy={pts[selected][1]} r={4} fill="var(--ink)" pointerEvents="none" />
      )}
    </svg>
  );
}

/**
 * Interactivo 1 de m01-l03: expresiones de conjuntos sobre diagramas de Venn de 3 o 4 conjuntos y su tabla de verdad.
 * Dos expresiones son iguales para todos los conjuntos si y solo si iluminan las mismas regiones; cada región en la
 * que difieren es un contraejemplo de un solo elemento.
 */
export default function VennExpression({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [preset, setPreset] = useState<PresetKey | 'custom'>(INITIAL);
  const [n, setN] = useState<3 | 4>(PRESETS[INITIAL].n);
  const [src, setSrc] = useState<[string, string]>(PRESETS[INITIAL].e);
  const [sel, setSel] = useState<number | null>(null);
  const [logic, setLogic] = useState(false);
  const [view, setView] = useState<'0' | '1'>('0');
  const [focus, setFocus] = useState(0);
  const inputs = [useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null)];
  const narrow = useNarrow();

  const ells = n === 3 ? VENN3 : VENN4;
  const N = 1 << n;
  const parsed = useMemo(() => src.map((s) => parseExpr(s, n)), [src, n]);
  const lit = parsed.map((p) => (p.ok ? Array.from({ length: N }, (_, c) => evalAst(p.ast, c)) : null));
  const bothOk = lit[0] !== null && lit[1] !== null;
  const diff = Array.from({ length: N }, (_, c) => bothOk && lit[0]![c] !== lit[1]![c]);
  const nDiff = diff.filter(Boolean).length;
  const firstDiff = diff.findIndex(Boolean);
  const count = (l: boolean[] | null) => (l ? l.filter(Boolean).length : 0);

  const applyPreset = (k: PresetKey) => {
    setPreset(k);
    setN(PRESETS[k].n);
    setSrc(PRESETS[k].e);
    setSel(null);
  };
  const setOne = (j: number, v: string) => {
    setPreset('custom');
    setSrc((s) => (j === 0 ? [v, s[1]] : [s[0], v]));
  };
  const insert = (txt: string) => {
    const el = inputs[focus].current;
    const cur = src[focus];
    const a = el?.selectionStart ?? cur.length;
    const b = el?.selectionEnd ?? cur.length;
    let next: string;
    let caret: number;
    if (txt === '⌫') {
      const from = a === b ? Math.max(0, a - 1) : a;
      next = cur.slice(0, from) + cur.slice(b);
      caret = from;
    } else {
      const ins = /[∪∩∖△]/.test(txt) ? ` ${txt} ` : txt;
      next = cur.slice(0, a) + ins + cur.slice(b);
      caret = a + ins.length;
    }
    setOne(focus, next);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  };

  const preview = (j: number) => {
    const p = parsed[j];
    if (!p.ok) return null;
    return logic ? `x \\in E_${j + 1} \\iff ${astTex(p.ast, true)}` : `E_${j + 1} = ${astTex(p.ast)}`;
  };

  const keyBtn: CSSProperties = {
    minWidth: '2.1rem',
    height: '2rem',
    padding: '0 0.4rem',
    borderRadius: 'var(--r-sm)',
    border: '1px solid var(--line-strong)',
    background: 'var(--viz-surface)',
    color: 'var(--ink)',
    fontSize: '1rem',
    fontFamily: 'var(--font-sans)',
  };
  const keys = [...KEYS, ...SET_NAMES.slice(0, n), '⌫'];

  const shownVenns = narrow ? [Number(view)] : [0, 1];
  const cellW = n === 3 ? 'minmax(0, 1fr)' : 'minmax(0, 1fr)';

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Escribe o elige dos expresiones. Toca una región del diagrama o una columna de la tabla para ver quién contiene a sus puntos.")}
      onReset={() => {
        applyPreset(INITIAL);
        setLogic(false);
        setView('0');
      }}
      controls={
        <>
          <Select
            label={tr("Ejemplos")}
            value={preset}
            onChange={(k) => k !== 'custom' && applyPreset(k)}
            options={[
              ...(preset === 'custom' ? [{ value: 'custom' as const, label: tr("Tus expresiones") }] : []),
              ...(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: tr(PRESETS[k].label) })),
            ]}
          />
          <Segmented
            label={tr("Conjuntos")}
            value={String(n) as '3' | '4'}
            onChange={(v) => {
              setN(v === '3' ? 3 : 4);
              setSel(null);
              setPreset('custom');
            }}
            options={[
              { value: '3', label: '3: $A, B, C$' },
              { value: '4', label: '4: $A, B, C, D$' },
            ]}
          />
          <Toggle label={tr("Leer como fórmula lógica")} checked={logic} onChange={setLogic} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Regiones de $E_1$")} value={`${count(lit[0])} ${en ? 'of' : 'de'} ${N}`} color={C1} />
          <Readout label={tr("Regiones de $E_2$")} value={`${count(lit[1])} ${en ? 'of' : 'de'} ${N}`} color={C2} />
          <Readout label={tr("¿$E_1 = E_2$ para todo $A, B, \\dots$?")} value={!bothOk ? '?' : nDiff === 0 ? 'sí' : 'no'} emphasis />
          {sel !== null && bothOk && (
            <Readout
              label={`${en ? 'Selected region' : 'Región tocada'}: $${regionTex(sel, n)}$`}
              value={`E₁: ${lit[0]![sel] ? '∈' : '∉'} · E₂: ${lit[1]![sel] ? '∈' : '∉'}`}
            />
          )}
          {bothOk && (
            <Callout tone={nDiff === 0 ? 'good' : 'warn'}>
              <RichText
                text={
                  nDiff === 0
                    ? (en ? `They highlight the same ${count(lit[0])} regions: equality holds for all sets because the logical formulas are equivalent (all ${N} rows agree).` : `Iluminan las mismas ${count(lit[0])} regiones: la igualdad vale para cualesquiera conjuntos, porque las dos fórmulas lógicas son equivalentes (coinciden en las ${N} filas).`)
                    : (en ? `They differ in ${nDiff} ${nDiff === 1 ? tr("región") : tr("regiones")} (red points). A one-element counterexample: $U = \\{x\\}$ with $${regionTex(firstDiff, n)}$. Then $x ${lit[0]![firstDiff] ? '\\in' : '\\notin'} E_1$ and $x ${lit[1]![firstDiff] ? '\\in' : '\\notin'} E_2$.` : `Difieren en ${nDiff} ${nDiff === 1 ? tr("región") : tr("regiones")} (puntos rojos). Contraejemplo de un solo elemento: $U = \\{x\\}$ con $${regionTex(firstDiff, n)}$. Entonces $x ${lit[0]![firstDiff] ? '\\in' : '\\notin'} E_1$ y $x ${lit[1]![firstDiff] ? '\\in' : '\\notin'} E_2$.`)
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gap: '0.55rem', minWidth: 0, padding: '0 0.15rem 0.5rem' }}>
        {[0, 1].map((j) => {
          const p = parsed[j];
          const color = j === 0 ? C1 : C2;
          return (
            <div key={j} style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: '0.25rem 0.55rem', alignItems: 'center', minWidth: 0 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 650, color: 'var(--ink-2)' }}>
                <span aria-hidden="true" style={{ width: 11, height: 11, borderRadius: 3, background: color }} />
                <Tex>{`E_${j + 1}`}</Tex>
              </span>
              <input
                ref={inputs[j]}
                type="text"
                spellCheck={false}
                autoComplete="off"
                value={src[j]}
                onFocus={() => setFocus(j)}
                onChange={(e) => setOne(j, e.target.value)}
                aria-label={`${en ? 'Expression' : 'Expresión'} E${j + 1}`}
                aria-invalid={!p.ok}
                style={inputStyle(color, p.ok)}
              />
              <span />
              <div style={{ minWidth: 0, minHeight: '1.6em', fontSize: 'var(--text-sm)', color: p.ok ? 'var(--ink-2)' : BAD, overflowX: 'auto', overflowY: 'hidden' }}>
                {p.ok ? <Tex>{preview(j)!}</Tex> : <span>{""}{tr("Error:")}{" "}{en ? translateSetError(p.error) : p.error} {""}{tr("(posición")}{" "}{p.pos + 1})</span>}
              </div>
            </div>
          );
        })}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }} aria-label={`${en ? 'Symbol keyboard: write in' : 'Teclado de símbolos: escribe en'} E${focus + 1}`}>
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              style={{ ...keyBtn, fontStyle: /^[A-D]$/.test(k) ? 'italic' : undefined }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insert(k)}
              aria-label={k === '⌫' ? tr("Borrar") : `${en ? 'Insert' : 'Insertar'} ${k}`}
            >
              {k}
            </button>
          ))}
          <span style={{ alignSelf: 'center', fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
            {""}{tr("escribe en")}{" "}<Tex>{`E_${focus + 1}`}</Tex>{""}{tr("; también valen | & - ^ y ' para ᶜ")}{"\n          "}</span>
        </div>
      </div>

      {narrow && (
        <div style={{ padding: '0 0.15rem 0.4rem' }}>
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: '0', label: tr("Ver $E_1$") },
              { value: '1', label: tr("Ver $E_2$") },
            ]}
          />
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${shownVenns.length}, minmax(0, 1fr))`, gap: '0.75rem', minWidth: 0 }}>
        {shownVenns.map((j) => (
          <div key={j} style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginBottom: 4 }}>
              <span aria-hidden="true" style={{ width: 11, height: 11, borderRadius: 3, background: j === 0 ? C1 : C2, opacity: 0.8 }} />
              <Tex>{`E_${j + 1}`}</Tex>
            </div>
            <VennSvg locale={locale} ells={ells} lit={lit[j]} color={j === 0 ? C1 : C2} diff={diff} selected={sel} onSelect={setSel} title={`E${j + 1}`} />
          </div>
        ))}
      </div>

      <TruthTable locale={locale} n={n} lit={lit} diff={diff} sel={sel} onSelect={setSel} cellW={cellW} />
    </Widget>
  );
}

function TruthTable({
  locale,
  n,
  lit,
  diff,
  sel,
  onSelect,
  cellW,
}: {
  locale: Locale;
  n: number;
  lit: (boolean[] | null)[];
  diff: boolean[];
  sel: number | null;
  onSelect: (c: number) => void;
  cellW: string;
}) {
  const N = 1 << n;
  const cols = Array.from({ length: N }, (_, row) => rowToCode(N - 1 - row, n));
  const rows: { label: string; color?: string; get: (c: number) => boolean | null }[] = [
    ...SET_NAMES.slice(0, n).map((s, i) => ({ label: s, get: (c: number) => ((c >> i) & 1) === 1 })),
    { label: 'E_1', color: C1, get: (c: number) => (lit[0] ? lit[0][c] : null) },
    { label: 'E_2', color: C2, get: (c: number) => (lit[1] ? lit[1][c] : null) },
  ];
  return (
    <div style={{ marginTop: '0.75rem', minWidth: 0 }}>
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: 4 }}>
        {locale === 'en' ? 'Truth table: one column per region (' : 'Tabla de verdad: una columna por región ('}{N}{locale === 'en' ? ' total). 1 means “' : ' en total). 1 significa «'}<Tex>{'x'}</Tex>{locale === 'en' ? ' belongs”.' : ' pertenece».'}
      </div>
      <div role="table" style={{ display: 'grid', gridTemplateColumns: `2.1rem repeat(${N}, ${cellW})`, gap: 2, minWidth: 0, fontFamily: 'var(--font-mono)', fontSize: n === 4 ? '0.72rem' : '0.82rem' }}>
        {rows.map((r, ri) => (
          <div key={r.label} role="row" style={{ display: 'contents' }}>
            <div role="rowheader" style={{ display: 'flex', alignItems: 'center', gap: 3, color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', borderTop: ri === n ? '1px solid var(--line-strong)' : undefined, paddingTop: ri === n ? 3 : 0 }}>
              <Tex>{r.label}</Tex>
            </div>
            {cols.map((c) => {
              const v = r.get(c);
              const isE = !!r.color;
              const on = v === true;
              return (
                <button
                  key={c}
                  type="button"
                  role="cell"
                  onClick={() => onSelect(c)}
                  aria-label={`${locale === 'en' ? 'Region' : 'Región'} ${c}`}
                  style={{
                    minWidth: 0,
                    height: '1.55rem',
                    padding: 0,
                    border: 0,
                    borderRadius: 4,
                    marginTop: ri === n ? 3 : 0,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    fontSize: 'inherit',
                    fontWeight: isE ? 700 : 450,
                    color: isE && on ? 'var(--ink)' : on ? 'var(--ink)' : 'var(--ink-3)',
                    background: isE && on ? `color-mix(in srgb, ${r.color} 45%, transparent)` : sel === c ? 'var(--surface-3)' : 'var(--surface-2)',
                    outline: sel === c ? '2px solid var(--ink-2)' : diff[c] && isE ? `2px solid ${BAD}` : undefined,
                    outlineOffset: -2,
                  }}
                >
                  {v === null ? '·' : v ? 1 : 0}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

