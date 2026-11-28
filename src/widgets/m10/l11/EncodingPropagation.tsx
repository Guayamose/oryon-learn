import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Segmented, Button, Readout, Callout, Legend, RichText, useNarrow, VIZ } from '@/widgets/kit';
import { DOM, encodeCsp, unitPropagate, ac3, type CspOps, type Encoding, type Var } from './lib';

/*
  Interactivo 1 de m10-l11: tres codificaciones, tres propagaciones.
  Pregunta: ¿qué consistencia consigue la propagación unitaria según cómo codifiques un CSP en SAT?
  CSP: x, y ∈ {1..6} con x < y y x + y = 7. El lector quita valores o asigna variables; a la izquierda, AC-3 sobre la
  red; a la derecha, la propagación unitaria sobre la CNF de la codificación elegida, con la traza de cláusulas que
  disparan. Datos: todo se calcula en vivo (lib.ts: encodeCsp, unitPropagate, ac3).
*/

type Mode = 'remove' | 'assign';
const EMPTY: CspOps = { removed: { x: [], y: [] }, assigned: { x: null, y: null } };
const ENC_LABEL: Record<Encoding, string> = { direct: 'directa', support: 'de soporte', order: 'de orden' };
const KIND_LABEL: Record<string, string> = {
  alo: 'al menos uno',
  amo: 'a lo sumo uno',
  conf: 'conflicto',
  sup: 'soporte',
  axiom: 'axioma de orden',
  cons: 'restricción',
  user: 'tuya',
};

const COL = { ac: VIZ(8), up: VIZ(2), fixed: VIZ(1) };

interface ChipProps {
  locale: 'es' | 'en';
  a: number;
  user: 'removed' | 'assigned' | null;
  state: 'out' | 'fixed' | 'in';
  color: string;
  warn?: boolean;
  onClick: () => void;
  narrow: boolean;
}

function Chip({ locale, a, user, state, color, warn, onClick, narrow }: ChipProps) {
  const size = narrow ? 30 : 34;
  const base: CSSProperties = {
    position: 'relative',
    width: size,
    height: size,
    borderRadius: 7,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    font: `600 ${narrow ? 13 : 14}px var(--font-sans)`,
    cursor: 'pointer',
    border: '1.5px solid var(--ink-3)',
    background: 'var(--viz-surface)',
    color: 'var(--ink)',
    padding: 0,
  };
  if (user === 'removed') {
    base.background = 'color-mix(in srgb, var(--ink-3) 30%, var(--viz-surface))';
    base.color = 'var(--ink-3)';
    base.borderStyle = 'dotted';
  } else if (user === 'assigned' || state === 'fixed') {
    base.background = `color-mix(in srgb, ${COL.fixed} 30%, var(--viz-surface))`;
    base.borderColor = COL.fixed;
  } else if (state === 'out') {
    base.background = `color-mix(in srgb, ${color} 16%, var(--viz-surface))`;
    base.borderColor = color;
    base.color = 'var(--ink-2)';
  }
  if (warn) base.boxShadow = `0 0 0 2.5px var(--viz-surface), 0 0 0 4.5px ${COL.ac}`;
  const struck = user === 'removed' || state === 'out';
  return (
    <button type="button" style={base} onClick={onClick} aria-label={locale === 'en' ? `value ${a}${struck ? ', removed' : ''}` : `valor ${a}${struck ? ', eliminado' : ''}`}>
      {a}
      {struck && (
        <svg width={size} height={size} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} aria-hidden="true">
          <line x1={5} y1={size - 5} x2={size - 5} y2={5} stroke={user === 'removed' ? 'var(--ink-3)' : color} strokeWidth={2} />
        </svg>
      )}
    </button>
  );
}

export default function EncodingPropagation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"directa":"direct","de soporte":"support","de orden":"order","al menos uno":"at least one","a lo sumo uno":"at most one","conflicto":"conflict","soporte":"support","axioma de orden":"order axiom","restricción":"constraint","tuya":"yours"};
  const [enc, setEnc] = useState<Encoding>('direct');
  const [mode, setMode] = useState<Mode>('remove');
  const [ops, setOps] = useState<CspOps>(EMPTY);
  const narrow = useNarrow();

  const E = useMemo(() => encodeCsp(enc, ops), [enc, ops]);
  const up = useMemo(() => unitPropagate(E.nVars, E.clauses.map((c) => c.lits)), [E]);
  const ac = useMemo(() => ac3(ops), [ops]);
  const sizes = useMemo(
    () =>
      (['direct', 'support', 'order'] as Encoding[]).map((e) => {
        const X = encodeCsp(e, EMPTY);
        return { e, vars: X.nVars, clauses: X.clauses.length };
      }),
    [],
  );

  const userState = (v: Var, a: number): 'removed' | 'assigned' | null =>
    ops.assigned[v] === a ? 'assigned' : ops.assigned[v] !== null || ops.removed[v].includes(a) ? 'removed' : null;

  const click = (v: Var, a: number) => {
    const next: CspOps = { removed: { x: [...ops.removed.x], y: [...ops.removed.y] }, assigned: { ...ops.assigned } };
    if (mode === 'assign') {
      next.assigned[v] = ops.assigned[v] === a ? null : a;
    } else if (ops.assigned[v] !== null) {
      next.assigned[v] = null;
    } else {
      const r = next.removed[v];
      next.removed[v] = r.includes(a) ? r.filter((b) => b !== a) : [...r, a].sort((p, q) => p - q);
    }
    setOps(next);
  };

  // valores que quita cada método (sin contar los que quitas tú)
  const acOut = (v: Var, a: number) => userState(v, a) === null && !ac[v].includes(a);
  const upState = (v: Var, a: number) => (up.conflict >= 0 ? 'out' : E.status(up.val, v, a));
  const upOut = (v: Var, a: number) => userState(v, a) === null && upState(v, a) === 'out';
  let nAc = 0;
  let nUp = 0;
  const missed: string[] = [];
  for (const v of ['x', 'y'] as Var[])
    for (const a of DOM) {
      if (acOut(v, a)) nAc++;
      if (upOut(v, a)) nUp++;
      if (acOut(v, a) && !upOut(v, a) && up.conflict < 0) missed.push(`${v} = ${a}`);
    }
  const acWipe = ac.x.length === 0 || ac.y.length === 0;

  const clauseText = (lits: number[]) => (lits.length ? `(${lits.map(E.name).join(' ∨ ')})` : '□');
  const traceLines = up.trace.slice(0, 14).map((t, i) => {
    const c = E.clauses[t.reason];
    return { key: i, lit: E.name(t.lit), clause: clauseText(c.lits), kind: tr(KIND_LABEL[c.kind], globalsEn[KIND_LABEL[c.kind]] ?? KIND_LABEL[c.kind]) };
  });

  const counts: Record<string, number> = {};
  for (const c of E.clauses) counts[c.kind] = (counts[c.kind] ?? 0) + 1;

  const row = (v: Var, side: 'ac' | 'up') => (
    <div style={{ display: 'flex', alignItems: 'center', gap: narrow ? 4 : 6, flexWrap: 'nowrap' }}>
      <span style={{ font: `italic 600 ${narrow ? 15 : 16}px var(--font-serif, serif)`, width: 16, color: 'var(--ink)' }}>{v}</span>
      {DOM.map((a) => {
        const u = userState(v, a);
        if (side === 'ac') {
          const st = acWipe && u === null ? 'out' : ac[v].includes(a) ? (ac[v].length === 1 ? 'fixed' : 'in') : 'out';
          return <Chip locale={locale} key={a} a={a} user={u} state={u ? 'in' : st} color={COL.ac} onClick={() => click(v, a)} narrow={narrow} />;
        }
        const st = upState(v, a);
        return <Chip locale={locale} key={a} a={a} user={u} state={u ? 'in' : st} color={COL.up} warn={acOut(v, a) && !upOut(v, a) && up.conflict < 0} onClick={() => click(v, a)} narrow={narrow} />;
      })}
    </div>
  );

  const panel: CSSProperties = { minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 };
  const title: CSSProperties = { font: '600 13px var(--font-sans)', color: 'var(--ink-2)', margin: 0 };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setOps(EMPTY);
        setEnc('direct');
        setMode('remove');
      }}
      hint={tr("Pulsa un valor para quitarlo (o asignarlo, según el modo). Cambia de codificación y compara las dos columnas.", "Select a value to remove it (or assign it, depending on mode). Change encoding and compare both columns.")}
      controls={
        <>
          <Segmented<Encoding>
            label={tr("Codificación", "Encoding")}
            value={enc}
            onChange={setEnc}
            options={[
              { value: 'direct', label: tr("Directa", "Direct") },
              { value: 'support', label: tr("Soporte", "Support") },
              { value: 'order', label: tr("Orden", "Order") },
            ]}
          />
          <Segmented<Mode>
            label={tr("Al pulsar un valor", "When selecting a value")}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'remove', label: tr("Quitarlo", "Remove it") },
              { value: 'assign', label: tr("Asignarlo", "Assign it") },
            ]}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setOps({ removed: { x: [], y: [4] }, assigned: { x: null, y: null } })}>{tr("Hueco: quita y = 4", "Gap: remove y = 4")}</Button>
            <Button onClick={() => setOps({ removed: { x: [], y: [6] }, assigned: { x: null, y: null } })}>{tr("Cota: quita y = 6", "Bound: remove y = 6")}</Button>
            <Button onClick={() => setOps({ removed: { x: [], y: [] }, assigned: { x: 2, y: null } })}>{tr("Asigna x = 2", "Assign x = 2")}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={tr("AC-3 elimina", "AC-3 removes")} value={acWipe ? tr("todo: dominio vacío", "everything: empty domain") : (locale === 'en' ? `${nAc} values` : `${nAc} valores`)} color={COL.ac} />
          <Readout label={(locale === 'en' ? `Unit propagation (${tr(ENC_LABEL[enc], globalsEn[ENC_LABEL[enc]] ?? ENC_LABEL[enc])}) removes` : `Propagación unitaria (${tr(ENC_LABEL[enc], globalsEn[ENC_LABEL[enc]] ?? ENC_LABEL[enc])}) elimina`)} value={up.conflict >= 0 ? tr("conflicto: cláusula vacía", "conflict: empty clause") : (locale === 'en' ? `${nUp} values` : `${nUp} valores`)} color={COL.up} emphasis />
          <Readout label={tr("Variables / cláusulas sin las tuyas: directa · soporte · orden", "Variables / clauses excluding yours: direct · support · order")} value={sizes.map((s) => `${s.vars}/${s.clauses}`).join(' · ')} />
          {up.conflict >= 0 || acWipe ? (
            <Callout tone={up.conflict >= 0 && acWipe ? 'good' : 'warn'}>
              {up.conflict >= 0 && acWipe
                ? tr("Los dos detectan que no hay solución.", "Both detect that there is no solution.")
                : acWipe
                  ? tr("AC-3 vacía un dominio, pero la propagación unitaria no llega al conflicto.", "AC-3 empties a domain, but unit propagation does not reach conflict.")
                  : tr("La propagación llega a la cláusula vacía.", "Propagation reaches the empty clause.")}
            </Callout>
          ) : missed.length ? (
            <Callout tone="warn">
              <RichText text={(locale === 'en' ? `AC-3 removes ${missed.join(', ')} but unit propagation does not (red ring).` : `AC-3 elimina ${missed.join(', ')} y la propagación unitaria no (anillo rojo).`)} />
            </Callout>
          ) : (
            <Callout tone="good">{tr("La propagación unitaria elimina exactamente lo mismo que AC-3.", "Unit propagation removes exactly the same values as AC-3.")}</Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: narrow ? 14 : 18 }}>
        <div style={panel}>
          <p style={title}>{tr("Red de restricciones y AC-3", "Constraint network and AC-3")}</p>
          <svg width="100%" viewBox="0 0 240 64" style={{ maxWidth: 260, display: 'block' }} role="img" aria-label={tr("Red con dos variables x e y unidas por dos restricciones", "Network with two variables x and y connected by two constraints")}>
            <path d="M 46 32 Q 120 0 194 32" fill="none" stroke="var(--ink-2)" strokeWidth={1.5} />
            <path d="M 46 32 Q 120 64 194 32" fill="none" stroke="var(--ink-2)" strokeWidth={1.5} />
            <text x={120} y={13} textAnchor="middle" style={{ font: '12px var(--font-sans)', fill: 'var(--ink-2)' }}>x &lt; y</text>
            <text x={120} y={60} textAnchor="middle" style={{ font: '12px var(--font-sans)', fill: 'var(--ink-2)' }}>x + y = 7</text>
            <circle cx={30} cy={32} r={16} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={1.5} />
            <circle cx={210} cy={32} r={16} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={1.5} />
            <text x={30} y={37} textAnchor="middle" style={{ font: 'italic 600 15px var(--font-serif, serif)', fill: 'var(--ink)' }}>x</text>
            <text x={210} y={37} textAnchor="middle" style={{ font: 'italic 600 15px var(--font-serif, serif)', fill: 'var(--ink)' }}>y</text>
          </svg>
          {row('x', 'ac')}
          {row('y', 'ac')}
          <p style={{ ...title, fontWeight: 400, fontSize: 12.5, color: 'var(--ink-3)' }}>{tr("Dominios finales tras AC-3: x ∈ ", "Final domains after AC-3: x ∈ ")}{`{${ac.x.join(', ')}}`}, y ∈ {`{${ac.y.join(', ')}}`}</p>
        </div>
        <div style={panel}>
          <p style={title}>CNF {tr(ENC_LABEL[enc], globalsEn[ENC_LABEL[enc]] ?? ENC_LABEL[enc])} {tr(" y propagación unitaria", " and unit propagation")}</p>
          <p style={{ ...title, fontWeight: 400, fontSize: 12.5 }}>
            {E.nVars} {tr(" variables, ", " variables, ")}{E.clauses.length} {tr(" cláusulas: ", " clauses: ")}{Object.entries(counts).map(([k, c]) => `${c} ${tr(KIND_LABEL[k], globalsEn[KIND_LABEL[k]] ?? KIND_LABEL[k])}`).join(', ')}
          </p>
          {row('x', 'up')}
          {row('y', 'up')}
          <div style={{ font: '12px var(--font-mono)', color: 'var(--ink-2)', maxHeight: 168, overflowY: 'auto', overflowX: 'hidden', borderLeft: '2px solid var(--line, var(--ink-3))', paddingLeft: 8, minWidth: 0 }}>
            {traceLines.length === 0 && up.conflict < 0 && <div>{tr("La propagación no deduce nada.", "Propagation deduces nothing.")}</div>}
            {traceLines.map((t) => (
              <div key={t.key} style={{ overflowWrap: 'anywhere' }}>
                <span style={{ color: COL.up, fontWeight: 600 }}>{t.lit}</span> {tr(" por ", " by ")}{t.clause} <span style={{ color: 'var(--ink-3)' }}>({t.kind})</span>
              </div>
            ))}
            {up.trace.length > traceLines.length && <div>{tr("… y ", "… and ")}{up.trace.length - traceLines.length} {tr(" más", " more")}</div>}
            {up.conflict >= 0 && (
              <div style={{ color: COL.ac, fontWeight: 600, overflowWrap: 'anywhere' }}>
                {tr(" conflicto: ", " conflict: ")}{clauseText(E.clauses[up.conflict].lits)} {tr(" tiene todos sus literales falsos ", " has all literals false ")}</div>
            )}
          </div>
        </div>
      </div>
      <div style={{ marginTop: 8 }}>
        <Legend
          items={[
            { label: tr("lo quitas tú", "removed by you"), color: 'var(--ink-3)', kind: 'area' },
            { label: tr("lo quita AC-3", "removed by AC-3"), color: COL.ac, kind: 'area' },
            { label: tr("lo quita la propagación unitaria", "removed by unit propagation"), color: COL.up, kind: 'area' },
            { label: tr("valor fijado", "fixed value"), color: COL.fixed, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
