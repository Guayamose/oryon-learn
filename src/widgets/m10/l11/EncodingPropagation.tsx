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
  a: number;
  user: 'removed' | 'assigned' | null;
  state: 'out' | 'fixed' | 'in';
  color: string;
  warn?: boolean;
  onClick: () => void;
  narrow: boolean;
}

function Chip({ a, user, state, color, warn, onClick, narrow }: ChipProps) {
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
    <button type="button" style={base} onClick={onClick} aria-label={`valor ${a}${struck ? ', eliminado' : ''}`}>
      {a}
      {struck && (
        <svg width={size} height={size} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} aria-hidden="true">
          <line x1={5} y1={size - 5} x2={size - 5} y2={5} stroke={user === 'removed' ? 'var(--ink-3)' : color} strokeWidth={2} />
        </svg>
      )}
    </button>
  );
}

export default function EncodingPropagation() {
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
    return { key: i, lit: E.name(t.lit), clause: clauseText(c.lits), kind: KIND_LABEL[c.kind] };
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
          return <Chip key={a} a={a} user={u} state={u ? 'in' : st} color={COL.ac} onClick={() => click(v, a)} narrow={narrow} />;
        }
        const st = upState(v, a);
        return <Chip key={a} a={a} user={u} state={u ? 'in' : st} color={COL.up} warn={acOut(v, a) && !upOut(v, a) && up.conflict < 0} onClick={() => click(v, a)} narrow={narrow} />;
      })}
    </div>
  );

  const panel: CSSProperties = { minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 };
  const title: CSSProperties = { font: '600 13px var(--font-sans)', color: 'var(--ink-2)', margin: 0 };

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setOps(EMPTY);
        setEnc('direct');
        setMode('remove');
      }}
      hint="Pulsa un valor para quitarlo (o asignarlo, según el modo). Cambia de codificación y compara las dos columnas."
      controls={
        <>
          <Segmented<Encoding>
            label="Codificación"
            value={enc}
            onChange={setEnc}
            options={[
              { value: 'direct', label: 'Directa' },
              { value: 'support', label: 'Soporte' },
              { value: 'order', label: 'Orden' },
            ]}
          />
          <Segmented<Mode>
            label="Al pulsar un valor"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'remove', label: 'Quitarlo' },
              { value: 'assign', label: 'Asignarlo' },
            ]}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setOps({ removed: { x: [], y: [4] }, assigned: { x: null, y: null } })}>Hueco: quita y = 4</Button>
            <Button onClick={() => setOps({ removed: { x: [], y: [6] }, assigned: { x: null, y: null } })}>Cota: quita y = 6</Button>
            <Button onClick={() => setOps({ removed: { x: [], y: [] }, assigned: { x: 2, y: null } })}>Asigna x = 2</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="AC-3 elimina" value={acWipe ? 'todo: dominio vacío' : `${nAc} valores`} color={COL.ac} />
          <Readout label={`Propagación unitaria (${ENC_LABEL[enc]}) elimina`} value={up.conflict >= 0 ? 'conflicto: cláusula vacía' : `${nUp} valores`} color={COL.up} emphasis />
          <Readout label="Variables / cláusulas sin las tuyas: directa · soporte · orden" value={sizes.map((s) => `${s.vars}/${s.clauses}`).join(' · ')} />
          {up.conflict >= 0 || acWipe ? (
            <Callout tone={up.conflict >= 0 && acWipe ? 'good' : 'warn'}>
              {up.conflict >= 0 && acWipe
                ? 'Los dos detectan que no hay solución.'
                : acWipe
                  ? 'AC-3 vacía un dominio, pero la propagación unitaria no llega al conflicto.'
                  : 'La propagación llega a la cláusula vacía.'}
            </Callout>
          ) : missed.length ? (
            <Callout tone="warn">
              <RichText text={`AC-3 elimina ${missed.join(', ')} y la propagación unitaria no (anillo rojo).`} />
            </Callout>
          ) : (
            <Callout tone="good">La propagación unitaria elimina exactamente lo mismo que AC-3.</Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: narrow ? 14 : 18 }}>
        <div style={panel}>
          <p style={title}>Red de restricciones y AC-3</p>
          <svg width="100%" viewBox="0 0 240 64" style={{ maxWidth: 260, display: 'block' }} role="img" aria-label="Red con dos variables x e y unidas por dos restricciones">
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
          <p style={{ ...title, fontWeight: 400, fontSize: 12.5, color: 'var(--ink-3)' }}>Dominios finales tras AC-3: x ∈ {`{${ac.x.join(', ')}}`}, y ∈ {`{${ac.y.join(', ')}}`}</p>
        </div>
        <div style={panel}>
          <p style={title}>CNF {ENC_LABEL[enc]} y propagación unitaria</p>
          <p style={{ ...title, fontWeight: 400, fontSize: 12.5 }}>
            {E.nVars} variables, {E.clauses.length} cláusulas: {Object.entries(counts).map(([k, c]) => `${c} ${KIND_LABEL[k]}`).join(', ')}
          </p>
          {row('x', 'up')}
          {row('y', 'up')}
          <div style={{ font: '12px var(--font-mono)', color: 'var(--ink-2)', maxHeight: 168, overflowY: 'auto', overflowX: 'hidden', borderLeft: '2px solid var(--line, var(--ink-3))', paddingLeft: 8, minWidth: 0 }}>
            {traceLines.length === 0 && up.conflict < 0 && <div>La propagación no deduce nada.</div>}
            {traceLines.map((t) => (
              <div key={t.key} style={{ overflowWrap: 'anywhere' }}>
                <span style={{ color: COL.up, fontWeight: 600 }}>{t.lit}</span> por {t.clause} <span style={{ color: 'var(--ink-3)' }}>({t.kind})</span>
              </div>
            ))}
            {up.trace.length > traceLines.length && <div>… y {up.trace.length - traceLines.length} más</div>}
            {up.conflict >= 0 && (
              <div style={{ color: COL.ac, fontWeight: 600, overflowWrap: 'anywhere' }}>
                conflicto: {clauseText(E.clauses[up.conflict].lits)} tiene todos sus literales falsos
              </div>
            )}
          </div>
        </div>
      </div>
      <div style={{ marginTop: 8 }}>
        <Legend
          items={[
            { label: 'lo quitas tú', color: 'var(--ink-3)', kind: 'area' },
            { label: 'lo quita AC-3', color: COL.ac, kind: 'area' },
            { label: 'lo quita la propagación unitaria', color: COL.up, kind: 'area' },
            { label: 'valor fijado', color: COL.fixed, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
