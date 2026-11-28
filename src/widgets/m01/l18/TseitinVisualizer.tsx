import { useMemo, useRef, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Toggle, Slider, Segmented, Readout, Callout, RichText, Legend, Player, Button, LineChart, useStepper, useWidth } from '@/widgets/kit';
import {
  parseFormula,
  tseitin,
  naiveCounts,
  formulaTex,
  varTex,
  clauseTex,
  countModels,
  familyFormula,
  familySource,
  edgeGeom,
  sub,
  r2,
  GATE_COLORS,
  fmtInt,
  OP_SYM,
  OP_TEX,
  type F,
  type Lit,
  type Pt,
  type TseitinResult,
} from './lib';

/*
  Interactivo 1 de m01-l18: Tseitin puerta a puerta.
  Pregunta: ¿cómo se convierte cualquier fórmula en CNF sin que el tamaño explote?
  El lector escribe una fórmula (o elige una), ve su circuito (con subfórmulas compartidas) y reproduce la
  transformación: cada puerta recibe una variable nueva g_k y sus cláusulas de definición g_k ↔ (a op b); al final
  se añade la cláusula unitaria de la raíz. Las lecturas cuentan variables y cláusulas, comparan con la CNF por
  distribución y cuentan modelos de φ y de la CNF: iguales con Tseitin completo (cada modelo se extiende de forma
  única), más con Plaisted-Greenbaum. Debajo, una familia con un deslizador de tamaño: lineal frente a exponencial.
*/

const PRESETS = {
  mux: { label: 'Multiplexor', src: '(s ∧ a) ∨ (¬s ∧ b)' },
  mixed: { label: 'Mezcla de conectivas', src: '¬(p → q) ∨ (q ↔ r)' },
  shared: { label: 'Subfórmula compartida', src: '(a ∧ b) ∨ ¬(a ∧ b ∧ c)' },
  parity: { label: 'Paridad de 4', src: 'x1 ⊕ x2 ⊕ x3 ⊕ x4' },
  pairs: { label: 'Pares (n = 3)', src: '(x1 ∧ y1) ∨ (x2 ∧ y2) ∨ (x3 ∧ y3)' },
  unsat: { label: 'Insatisfacible', src: '(a ∨ b) ∧ ¬a ∧ ¬b' },
} as const;
type PKey = keyof typeof PRESETS;


interface Node {
  v: number; // variable DIMACS
  depth: number;
  x: number;
  y: number;
}

function layout(T: TseitinResult, W: number): { nodes: Node[]; H: number } {
  const m = T.inputs.length;
  const D = Math.max(1, ...T.gates.map((g) => g.depth));
  const H = Math.min(430, 70 + 78 * D);
  const depth = (v: number) => (v <= m ? 0 : T.gates[v - m - 1].depth);
  // orden de las hojas: primera aparición en un recorrido en orden desde la raíz
  const leafSlot = new Map<number, number>();
  const seen = new Set<number>();
  const walk = (v: number) => {
    if (seen.has(v)) return;
    seen.add(v);
    if (v <= m) {
      leafSlot.set(v, leafSlot.size);
      return;
    }
    const g = T.gates[v - m - 1];
    walk(Math.abs(g.a));
    walk(Math.abs(g.b));
  };
  walk(Math.abs(T.root));
  const raw = new Map<number, number>();
  for (const [v, s] of leafSlot) raw.set(v, s);
  for (const g of T.gates) raw.set(g.v, ((raw.get(Math.abs(g.a)) ?? 0) + (raw.get(Math.abs(g.b)) ?? 0)) / 2);
  const span = Math.max(1, leafSlot.size - 1);
  const margin = 46;
  const toX = (s: number) => margin + (s / span) * (W - 2 * margin);
  const nodes: Node[] = [];
  const all = [...leafSlot.keys(), ...T.gates.map((g) => g.v)];
  for (const v of all) {
    const d = depth(v);
    nodes.push({ v, depth: d, x: leafSlot.size === 1 ? W / 2 : toX(raw.get(v)!), y: H - 34 - (d * (H - 74)) / D });
  }
  // separación mínima dentro de cada nivel
  for (let d = 0; d <= D; d++) {
    const row = nodes.filter((n) => n.depth === d).sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) if (row[i].x - row[i - 1].x < 50) row[i].x = row[i - 1].x + 50;
    const over = row.length ? row[row.length - 1].x - (W - 24) : 0;
    if (over > 0) row.forEach((n) => (n.x -= over));
  }
  nodes.forEach((n) => {
    n.x = r2(n.x);
    n.y = r2(n.y);
  });
  return { nodes, H };
}

const inputStyle = {
  width: '100%',
  minWidth: 0,
  boxSizing: 'border-box' as const,
  font: '0.95rem var(--font-mono)',
  padding: '0.4rem 0.5rem',
  border: '1px solid var(--line)',
  borderRadius: 6,
  background: 'var(--bg)',
  color: 'var(--ink)',
};

export default function TseitinVisualizer({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const errorText = (error: string | null) => !en || !error ? error : error.replace('Símbolo no reconocido:', 'Unrecognized symbol:').replace('La fórmula termina antes de tiempo', 'Formula ends prematurely').replace('Falta un paréntesis de cierre', 'Missing closing parenthesis').replace('Esperaba una variable y encontré', 'Expected a variable, found').replace('Escribe una fórmula', 'Enter a formula').replace('Sobra', 'Unexpected');
  const [preset, setPreset] = useState<PKey | 'custom'>('mux');
  const [src, setSrc] = useState<string>(PRESETS.mux.src);
  const [pg, setPg] = useState(false);
  const [fam, setFam] = useState<'parity' | 'pairs'>('parity');
  const [n, setN] = useState(10);
  const [wref, width] = useWidth<HTMLDivElement>(640);
  const narrow = width < 470;
  const fs = narrow ? 1.35 : 1;
  const R = narrow ? 19 : 16;

  const parsed = useMemo(() => parseFormula(src), [src]);
  // mientras se escribe una fórmula incompleta se sigue mostrando la última válida
  const lastRef = useRef<F | null>(null);
  if (parsed.f) lastRef.current = parsed.f;
  const f = parsed.f ?? lastRef.current;
  const T = useMemo(() => (f ? tseitin(f) : null), [f]);
  const TP = useMemo(() => (f ? tseitin(f, true) : null), [f]);
  const W = narrow ? 400 : 560;
  const lay = useMemo(() => (T ? layout(T, W) : null), [T, W]);
  const stepper = useStepper((T?.gates.length ?? 0) + 2, { interval: 1100, startAtEnd: true });
  const step = Math.min(stepper.step, (T?.gates.length ?? 0) + 1);

  const name = (v: number) => (!T ? '' : v <= T.inputs.length ? varTex(T.inputs[v - 1]) : `g_{${v - T.inputs.length}}`);
  const naive = useMemo(() => (f ? naiveCounts(f)[0] : 0), [f]);

  const models = useMemo(() => {
    if (!T || !TP || T.nVars > 18) return null;
    const proj = T.inputs.map((_, i) => i + 1);
    const allV = Array.from({ length: T.nVars }, (_, i) => i + 1);
    const cT = T.clauses.map((c) => c.c);
    const cP = TP.clauses.map((c) => c.c);
    return {
      phi: countModels(T.nVars, cT, proj, 5000).count,
      tseitin: countModels(T.nVars, cT, allV, 5000).count,
      pg: countModels(TP.nVars, cP, allV, 5000).count,
      pgProj: countModels(TP.nVars, cP, proj, 5000).count,
    };
  }, [T, TP]);

  const famData = useMemo(() => {
    const ns = Array.from({ length: 19 }, (_, i) => i + 2);
    const rows = ns.map((k) => {
      const F = familyFormula(fam, k);
      return { k, dist: naiveCounts(F)[0], ts: tseitin(F).clauses.length, pg: tseitin(F, true).clauses.length };
    });
    return rows;
  }, [fam]);
  const cur = famData.find((r) => r.k === n)!;

  if (!T || !lay || !TP) {
    return (
      <Widget locale={locale} hint={en ? 'Enter a propositional formula.' : 'Escribe una fórmula proposicional.'}>
        <Callout tone="warn">
          <RichText text={errorText(parsed.error) ?? (en ? 'Invalid formula' : 'Fórmula no válida')} />
        </Callout>
      </Widget>
    );
  }

  const m = T.inputs.length;
  const pos = new Map<number, Pt>(lay.nodes.map((nd) => [nd.v, [nd.x, nd.y] as Pt]));
  const gateIdx = (v: number) => v - m - 1;
  const curGate = step >= 1 && step <= T.gates.length ? step - 1 : -1;
  const revealed = (gi: number) => gi < step;
  const inPg = (ci: number) => {
    const c = T.clauses[ci];
    if (c.gate < 0) return true;
    const g = TP.gates[c.gate];
    return c.side === 'pos' ? g.pos : g.neg;
  };
  const shownClauses = T.clauses.map((c, i) => ({ ...c, i })).filter((c) => (c.gate < 0 ? step > T.gates.length : revealed(c.gate)));
  const countLits = (cs: { c: Lit[] }[]) => cs.reduce((s, c) => s + c.c.length, 0);
  const pgClauses = TP.clauses;

  const gTex = (gi: number) => {
    const g = T.gates[gi];
    const lit = (l: Lit) => (l > 0 ? name(l) : `\\lnot ${name(-l)}`);
    return `${name(g.v)} \\leftrightarrow (${lit(g.a)} ${OP_TEX[g.op]} ${lit(g.b)})`;
  };
  const defTex = (gi: number) => {
    const g = T.gates[gi];
    const lit = (l: Lit) => (l > 0 ? name(l) : `\\lnot ${name(-l)}`);
    return `(${lit(g.a)} ${OP_TEX[g.op]} ${lit(g.b)})`;
  };

  const note = (() => {
    if (step === 0 && en) return `Formula $\\varphi = ${formulaTex(f!)}$ has ${m} variables and ${T.gates.length} distinct binary gates (negations are represented by the literal's sign). Press ▶ or advance step by step.`;
    if (step === 0) return `La fórmula $\\varphi = ${formulaTex(f!)}$ tiene ${m} variables y ${T.gates.length} puertas binarias distintas (las negaciones no son puertas: van en el signo del literal). Pulsa ▶ o avanza paso a paso.`;
    if (curGate >= 0) {
      const g = T.gates[curGate];
      const { length: np } = T.clauses.filter((c) => c.gate === curGate && c.side === 'pos');
      const nn = T.clauses.filter((c) => c.gate === curGate && c.side === 'neg').length;
      if (en) return `Gate ${OP_SYM[g.op]}: new variable $${name(g.v)}$ with $${gTex(curGate)}$. The ${np} clauses with $\\lnot ${name(g.v)}$ express $${name(g.v)} \\to ${defTex(curGate)}$; the ${nn} with $${name(g.v)}$ express the converse.${pg && !(g.pos && g.neg) ? ` This gate appears only with ${g.pos ? 'positive' : 'negative'} polarity: Plaisted-Greenbaum keeps ${g.pos ? 'the former' : 'the latter'}.` : ''}`;
      return `Puerta ${OP_SYM[g.op]}: variable nueva $${name(g.v)}$ con $${gTex(curGate)}$. Las ${np} cláusulas con $\\lnot ${name(g.v)}$ dicen $${name(g.v)} \\to ${defTex(curGate)}$; las ${nn} con $${name(g.v)}$, el recíproco.${pg && !(g.pos && g.neg) ? ` Esta puerta solo aparece con polaridad ${g.pos ? 'positiva' : 'negativa'}: Plaisted-Greenbaum se queda con ${g.pos ? 'las primeras' : 'las segundas'}.` : ''}`;
    }
    if (en) return `Finally, unit clause $${T.root > 0 ? name(T.root) : `\\lnot ${name(-T.root)}`}$ requires the root to be true. Each clause has at most 3 literals and there are at most 4 per gate: the size is linear in $\\varphi$.`;
    return `Por último, la cláusula unitaria $${T.root > 0 ? name(T.root) : `\\lnot ${name(-T.root)}`}$ exige que la raíz sea verdadera. Cada cláusula tiene como mucho 3 literales y hay a lo sumo 4 por puerta: el tamaño es lineal en el de $\\varphi$.`;
  })();

  const load = (k: PKey) => {
    setPreset(k);
    setSrc(PRESETS[k].src);
    stepper.reset();
  };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        load('mux');
        setPg(false);
        setFam('parity');
        setN(10);
      }}
      hint={en ? 'Choose or enter a formula and play it back: each gate receives a variable and clauses. Compare the count with distribution.' : 'Elige o escribe una fórmula y reprodúcela: cada puerta recibe una variable y sus cláusulas. Compara el recuento con la distribución.'}
      controls={
        <>
          <Select
            label={en ? 'Formula' : 'Fórmula'}
            value={preset}
            options={[...(Object.keys(PRESETS) as PKey[]).map((k) => ({ value: k, label: en ? ({ mux: 'Multiplexer', mixed: 'Mixed connectives', shared: 'Shared subformula', parity: 'Parity of 4', pairs: 'Pairs (n = 3)', unsat: 'Unsatisfiable' } as Record<PKey, string>)[k] : PRESETS[k].label })), ...(preset === 'custom' ? [{ value: 'custom' as const, label: en ? 'Your formula' : 'Escrita por ti' }] : [])]}
            onChange={(k) => {
              if (k !== 'custom') load(k);
            }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>{en ? 'Enter φ using ¬ ∧ ∨ ⊕ → ↔ (or ! & | ^ -> <->)' : 'Escribe φ con ¬ ∧ ∨ ⊕ → ↔ (o bien ! & | ^ -> <->)'}</div>
            <input
              aria-label={en ? 'Formula' : 'Fórmula'}
              style={inputStyle}
              value={src}
              spellCheck={false}
              onChange={(e) => {
                setSrc(e.target.value);
                setPreset('custom');
                stepper.reset();
              }}
            />
            {parsed.error && (
              <div style={{ font: '0.8rem var(--font-sans)', color: 'var(--viz-8)', marginTop: 4 }}>
                {errorText(parsed.error)}
              </div>
            )}
          </div>
          <Toggle label={en ? 'Only the necessary polarity (Plaisted-Greenbaum)' : 'Solo la polaridad necesaria (Plaisted-Greenbaum)'} checked={pg} onChange={setPg} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Variables (from φ + gates)' : 'Variables (de φ + de puerta)'} value={`${m} + ${T.gates.length}`} />
          <Readout label={en ? 'Clauses / literals, Tseitin' : 'Cláusulas / literales, Tseitin'} value={`${T.clauses.length} / ${countLits(T.clauses)}`} emphasis={!pg} />
          {pg && <Readout label={en ? 'Clauses / literals, P-G' : 'Cláusulas / literales, P-G'} value={`${pgClauses.length} / ${countLits(pgClauses)}`} emphasis />}
          <Readout label={en ? 'Clauses, CNF by distribution' : 'Cláusulas, CNF por distribución'} value={fmtInt(naive)} />
          {models && (
            <>
              <Readout label={en ? 'Models of $\\varphi$' : 'Modelos de $\\varphi$'} value={String(models.phi)} />
              <Readout label={en ? 'Models of Tseitin CNF' : 'Modelos de la CNF de Tseitin'} value={String(models.tseitin)} />
              {pg && <Readout label={en ? 'P-G models (projected)' : 'Modelos con P-G (proyectados)'} value={`${models.pg} (${models.pgProj})`} />}
            </>
          )}
          {models && (
            <Callout tone={models.phi === 0 ? 'warn' : 'info'}>
              <RichText
                text={
                  models.phi === 0
                    ? en ? 'Unsatisfiable: neither $\\varphi$ nor its CNF has a model. Equisatisfiability requires no more.' : 'Insatisfacible: ni $\\varphi$ ni su CNF tienen modelos. Equisatisfacible no exige más.'
                    : pg && models.pg !== models.phi
                      ? en ? `Equisatisfiable, not equivalent: with one polarity gates may have additional assignments of 1, giving ${models.pg} models, though projecting onto the variables of $\\varphi$ gives ${models.pgProj}.` : `Equisatisfacibles, no equivalentes: con una sola polaridad las puertas pueden valer 1 «de más» y hay ${models.pg} modelos, aunque al proyectar sobre las variables de $\\varphi$ vuelven a ser ${models.pgProj}.`
                      : en ? `Each model of $\\varphi$ has a unique extension (the $g_k$ are determined), so the ${models.phi} models correspond one to one.` : `Cada modelo de $\\varphi$ se extiende de una única forma (las $g_k$ quedan determinadas), así que los ${models.phi} modelos se corresponden uno a uno.`
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wref} style={{ minWidth: 0 }}>
        <div style={{ marginBottom: '0.5rem' }}>
          <Player locale={locale} stepper={stepper} label={(k) => (k === 0 ? (en ? 'circuit' : 'circuito') : k <= T.gates.length ? `${en ? 'gate' : 'puerta'} ${k} / ${T.gates.length}` : (en ? 'root' : 'raíz'))} />
        </div>
        <svg viewBox={`0 0 ${W} ${lay.H}`} width="100%" style={{ display: 'block', background: 'var(--viz-surface)', border: '1px solid var(--line)', borderRadius: 8 }} role="img" aria-label={en ? 'Formula circuit with one variable per gate' : 'Circuito de la fórmula con una variable por puerta'}>
          {T.gates.map((g, gi) => {
            const p = pos.get(g.v)!;
            const col = GATE_COLORS[gi % GATE_COLORS.length];
            const on = revealed(gi);
            return [g.a, g.b].map((l, j) => {
              const q = pos.get(Math.abs(l))!;
              const child = Math.abs(l);
              const rc = child <= m ? (narrow ? 15 : 13) : R;
              const geo = edgeGeom(q, p, rc, R + (l < 0 ? 9 : 1));
              const bub: Pt = [r2(geo.tip[0] + geo.dir[0] * 4.5), r2(geo.tip[1] + geo.dir[1] * 4.5)];
              return (
                <g key={`${gi}-${j}`}>
                  <path d={geo.d} fill="none" stroke={on ? col : 'var(--ink-3)'} strokeWidth={on ? 2.4 : 1.4} strokeDasharray={on ? undefined : '3 4'} opacity={curGate >= 0 && curGate !== gi && on ? 0.55 : 1} />
                  {l < 0 && <circle cx={bub[0]} cy={bub[1]} r={4.5} fill="var(--viz-surface)" stroke={on ? col : 'var(--ink-3)'} strokeWidth={1.8} />}
                </g>
              );
            });
          })}
          {lay.nodes.map((nd) => {
            if (nd.v <= m) {
              const label = T.inputs[nd.v - 1];
              const w = Math.max(26, 9 * fs * label.length + 12);
              return (
                <g key={nd.v}>
                  <rect x={r2(nd.x - w / 2)} y={r2(nd.y - 13 * fs)} width={r2(w)} height={r2(26 * fs)} rx={6} fill="var(--bg)" stroke="var(--ink-2)" strokeWidth={1.5} />
                  <text x={nd.x} y={r2(nd.y + 4.5 * fs)} textAnchor="middle" style={{ font: `italic 600 ${r2(13.5 * fs)}px var(--font-serif)`, fill: 'var(--ink)' }}>
                    {label.replace(/([A-Za-z]+)([0-9]+)/, (_, a, b) => a + sub(b))}
                  </text>
                </g>
              );
            }
            const gi = gateIdx(nd.v);
            const g = T.gates[gi];
            const on = revealed(gi);
            const col = GATE_COLORS[gi % GATE_COLORS.length];
            const isCur = gi === curGate;
            const isRoot = nd.v === Math.abs(T.root);
            const faded = pg && on && !(TP.gates[gi].pos && TP.gates[gi].neg);
            return (
              <g key={nd.v}>
                {isCur && <circle cx={nd.x} cy={nd.y} r={R + 7} fill="none" stroke="var(--accent)" strokeWidth={2.5} />}
                {isRoot && step > T.gates.length && <circle cx={nd.x} cy={nd.y} r={R + 7} fill="none" stroke="var(--viz-5)" strokeWidth={2.5} strokeDasharray="4 3" />}
                <circle cx={nd.x} cy={nd.y} r={R} fill={on ? col : 'var(--viz-surface)'} stroke={on ? col : 'var(--ink-3)'} strokeWidth={2} />
                <text x={nd.x} y={r2(nd.y + 5.5 * fs)} textAnchor="middle" style={{ font: `700 ${r2(16 * fs)}px var(--font-sans)`, fill: on ? 'var(--bg)' : 'var(--ink)', pointerEvents: 'none' }}>
                  {OP_SYM[g.op]}
                </text>
                {on && (
                  <text x={r2(nd.x + R + 9)} y={r2(nd.y - R + 2)} style={{ font: `italic 700 ${r2(12.5 * fs)}px var(--font-serif)`, fill: col }}>
                    {`g${sub(gi + 1)}`}
                    {faded ? (TP.gates[gi].pos ? ' +' : ' −') : ''}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <div style={{ minHeight: 62, margin: '0.45rem 0 0.35rem', font: '0.88rem var(--font-sans)', color: 'var(--ink)' }}>
          <RichText text={note} />
        </div>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.2rem 0 0.25rem' }}>
          {en ? 'Accumulated CNF' : 'CNF acumulada'} ({shownClauses.filter((c) => !pg || inPg(c.i)).length} {en ? 'clauses' : 'cláusulas'}{pg ? (en ? '; struck through: omitted by Plaisted-Greenbaum' : '; tachadas, las que Plaisted-Greenbaum omite') : ''})
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', maxHeight: 150, overflowY: 'auto', padding: '0.35rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--viz-surface)', minHeight: 40 }}>
          {shownClauses.length === 0 && <span style={{ font: '0.8rem var(--font-sans)', color: 'var(--ink-3)' }}>{en ? 'none yet' : 'todavía ninguna'}</span>}
          {shownClauses.map((c) => {
            const col = c.gate < 0 ? 'var(--viz-5)' : GATE_COLORS[c.gate % GATE_COLORS.length];
            const dropped = pg && !inPg(c.i);
            const hot = c.gate === curGate || (c.gate < 0 && step > T.gates.length);
            return (
              <span
                key={c.i}
                style={{
                  font: '0.82rem var(--font-sans)',
                  padding: '0.1rem 0.4rem',
                  borderRadius: 5,
                  border: `1.5px solid ${col}`,
                  background: hot ? `color-mix(in srgb, ${col} 16%, transparent)` : 'transparent',
                  opacity: dropped ? 0.4 : 1,
                  textDecoration: dropped ? 'line-through' : undefined,
                }}
              >
                <RichText text={`$${clauseTex(c.c, name)}$`} />
              </span>
            );
          })}
        </div>
        <div style={{ marginTop: '0.9rem', borderTop: '1px solid var(--line)', paddingTop: '0.7rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 1fr)', gap: '0.6rem', alignItems: 'end' }}>
            <Segmented
              label={en ? 'Family' : 'Familia'}
              value={fam}
              options={[
                { value: 'parity', label: '$x_1 \\oplus \\cdots \\oplus x_n$' },
                { value: 'pairs', label: '$\\bigvee_i (x_i \\land y_i)$' },
              ]}
              onChange={setFam}
            />
            <Slider label={en ? 'Size $n$' : 'Tamaño $n$'} value={n} min={2} max={20} step={1} onChange={setN} format={(v) => String(v)} />
          </div>
          <LineChart
            height={narrow ? 200 : 210}
            marker={n}
            series={[
              { name: en ? 'CNF by distribution' : 'CNF por distribución', points: famData.map((r) => [r.k, r.dist]), color: 'var(--viz-8)' },
              { name: 'Tseitin', points: famData.map((r) => [r.k, r.ts]), color: 'var(--viz-1)' },
              { name: 'Plaisted-Greenbaum', points: famData.map((r) => [r.k, r.pg]), color: 'var(--viz-3)', dashed: true },
            ]}
            x={{ label: 'n', domain: [2, 20] }}
            y={{ label: en ? 'clauses' : 'cláusulas', log: true, domain: [1, 2e6] }}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', font: '0.85rem var(--font-sans)', color: 'var(--ink)' }}>
            <RichText text={`$n = ${n}$: ${en ? 'distribution' : 'distribución'} ${fmtInt(cur.dist)} ${en ? 'clauses' : 'cláusulas'}; Tseitin ${cur.ts}; Plaisted-Greenbaum ${cur.pg}.`} />
            {n <= 6 && (
              <Button
                onClick={() => {
                  setSrc(familySource(fam, n));
                  setPreset('custom');
                  stepper.reset();
                }}
              >
                {en ? 'View in circuit' : 'Ver en el circuito'}
              </Button>
            )}
          </div>
        </div>
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              { label: en ? 'encoded gate (its color marks its clauses)' : 'puerta ya traducida (su color marca sus cláusulas)', color: 'var(--viz-1)', kind: 'dot' },
              { label: en ? 'current gate' : 'puerta actual', color: 'var(--accent)', kind: 'line' },
              { label: en ? 'root: unit clause' : 'raíz: cláusula unitaria', color: 'var(--viz-5)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
