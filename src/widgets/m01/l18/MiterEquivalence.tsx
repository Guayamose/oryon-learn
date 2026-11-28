import { useEffect, useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Button, Readout, Callout, RichText, Legend, useWidth } from '@/widgets/kit';
import { solve, gateClauses, wirePath, r2, sub, type Clause, type Pt } from './lib';

/*
  Interactivo 4 de m01-l18: ¿son equivalentes estos dos circuitos?
  Dos sumadores de 2 bits: el de referencia (dos sumadores completos en cascada) y uno «optimizado» con otra
  estructura (NAND para el acarreo, XNOR para la suma, mayoría para el acarreo final). Un miter une las salidas
  homólogas con XOR y las reúne en un OR: la CNF de Tseitin del miter más la cláusula «el OR vale 1» es
  satisfacible si y solo si existe una entrada en la que los circuitos difieren. El lector modifica puertas del
  optimizado (clic: cambia el tipo) y el resolvedor devuelve la entrada concreta que los distingue, con los valores
  de cada cable, o demuestra la equivalencia (UNSAT). Algunas modificaciones no son fallos: SAT lo demuestra.
*/

type GT = 'AND' | 'OR' | 'XOR' | 'NAND' | 'NOR' | 'XNOR' | 'NOT' | 'BUF';
interface G {
  id: string;
  t: GT;
  ins: string[];
  x: number;
  y: number;
  side: 'ref' | 'opt' | 'miter';
}

const INPUTS = ['a0', 'b0', 'a1', 'b1'];
const INPUT_Y: Record<string, number> = { a0: 238, b0: 268, a1: 298, b1: 328 };
const BASE: G[] = [
  { id: 'rs0', t: 'XOR', ins: ['a0', 'b0'], x: 170, y: 40, side: 'ref' },
  { id: 'rc1', t: 'AND', ins: ['a0', 'b0'], x: 170, y: 92, side: 'ref' },
  { id: 'rp1', t: 'XOR', ins: ['a1', 'b1'], x: 170, y: 144, side: 'ref' },
  { id: 'rg1', t: 'AND', ins: ['a1', 'b1'], x: 170, y: 196, side: 'ref' },
  { id: 'rs1', t: 'XOR', ins: ['rp1', 'rc1'], x: 300, y: 112, side: 'ref' },
  { id: 'rt1', t: 'AND', ins: ['rp1', 'rc1'], x: 300, y: 164, side: 'ref' },
  { id: 'rc2', t: 'OR', ins: ['rg1', 'rt1'], x: 425, y: 190, side: 'ref' },
  { id: 'on0', t: 'NAND', ins: ['a0', 'b0'], x: 170, y: 372, side: 'opt' },
  { id: 'oo0', t: 'OR', ins: ['a0', 'b0'], x: 170, y: 420, side: 'opt' },
  { id: 'oq1', t: 'XNOR', ins: ['a1', 'b1'], x: 170, y: 468, side: 'opt' },
  { id: 'om1', t: 'AND', ins: ['a1', 'b1'], x: 170, y: 516, side: 'opt' },
  { id: 'om2', t: 'OR', ins: ['a1', 'b1'], x: 170, y: 564, side: 'opt' },
  { id: 'oc1', t: 'NOT', ins: ['on0'], x: 300, y: 356, side: 'opt' },
  { id: 'os0', t: 'AND', ins: ['oo0', 'on0'], x: 300, y: 410, side: 'opt' },
  { id: 'os1', t: 'XNOR', ins: ['oq1', 'oc1'], x: 425, y: 462, side: 'opt' },
  { id: 'om3', t: 'AND', ins: ['om2', 'oc1'], x: 425, y: 540, side: 'opt' },
  { id: 'oc2', t: 'OR', ins: ['om1', 'om3'], x: 535, y: 520, side: 'opt' },
  { id: 'd0', t: 'XOR', ins: ['rs0', 'os0'], x: 610, y: 250, side: 'miter' },
  { id: 'd1', t: 'XOR', ins: ['rs1', 'os1'], x: 610, y: 298, side: 'miter' },
  { id: 'd2', t: 'XOR', ins: ['rc2', 'oc2'], x: 610, y: 346, side: 'miter' },
];
const OUT_REF = ['rs0', 'rs1', 'rc2'];
const OUT_OPT = ['os0', 'os1', 'oc2'];
const BIN: GT[] = ['AND', 'OR', 'XOR', 'NAND', 'NOR', 'XNOR'];
const W = 730;
const H = 600;
const OR3: Pt = [690, 298];

const MODS: Record<string, { label: string; set: Record<string, GT> }> = {
  none: { label: 'Ninguna (tal como se diseñó)', set: {} },
  subtle: { label: 'Acarreo final: OR por XOR', set: { oc2: 'XOR' } },
  benign: { label: 'Mayoría: OR por XOR', set: { om2: 'XOR' } },
  both: { label: 'Las dos a la vez', set: { om2: 'XOR', oc2: 'XOR' } },
  carry: { label: 'Mayoría: AND por OR', set: { om3: 'OR' } },
  sum: { label: 'Suma alta: XNOR por XOR', set: { os1: 'XOR' } },
};

function evalGate(t: GT, a: boolean, b: boolean): boolean {
  switch (t) {
    case 'AND':
      return a && b;
    case 'OR':
      return a || b;
    case 'XOR':
      return a !== b;
    case 'NAND':
      return !(a && b);
    case 'NOR':
      return !(a || b);
    case 'XNOR':
      return a === b;
    case 'NOT':
      return !a;
    case 'BUF':
      return a;
  }
}

function simulate(gates: G[], inp: Record<string, boolean>): Record<string, boolean> {
  const v: Record<string, boolean> = { ...inp };
  for (const g of gates) v[g.id] = evalGate(g.t, v[g.ins[0]], v[g.ins[1]] ?? false);
  return v;
}

function clausesOf(t: GT, g: number, a: number, b: number): Clause[] {
  const both = (o: { pos: Clause[]; neg: Clause[] }) => [...o.pos, ...o.neg];
  switch (t) {
    case 'AND':
    case 'OR':
    case 'XOR':
      return both(gateClauses(t.toLowerCase() as 'and' | 'or' | 'xor', g, a, b));
    case 'NAND':
      return both(gateClauses('and', -g, a, b));
    case 'NOR':
      return both(gateClauses('or', -g, a, b));
    case 'XNOR':
      return both(gateClauses('xor', -g, a, b));
    case 'NOT':
      return [[-g, -a], [g, a]];
    case 'BUF':
      return [[-g, a], [g, -a]];
  }
}

const toNum = (v: Record<string, boolean>, ids: string[]) => ids.reduce((s, id, i) => s + (v[id] ? 1 << i : 0), 0);

export default function MiterEquivalence({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [types, setTypes] = useState<Record<string, GT>>({});
  const [mod, setMod] = useState('subtle');
  const [found, setFound] = useState<{ key: string; list: number[]; idx: number; sat: boolean | null; stats: string } | null>(null);
  const [wref, width] = useWidth<HTMLDivElement>(640);
  const narrow = width < 470;
  // en móvil el circuito se dibuja a 640 px dentro de un contenedor desplazable: legible sin encogerlo
  const fs = narrow ? 1.15 : 1;
  const gw = 54;
  const gh = narrow ? 30 : 28;

  const eff = { ...MODS[mod]?.set, ...types };
  const gates: G[] = useMemo(() => BASE.map((g) => ({ ...g, t: eff[g.id] ?? g.t })), [JSON.stringify(eff)]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = gates.map((g) => g.t).join(',');

  // CNF del miter: entradas 1..4, una variable por puerta y otra para el OR final
  const cnf = useMemo(() => {
    const vid = new Map<string, number>(INPUTS.map((s, i) => [s, i + 1]));
    gates.forEach((g, i) => vid.set(g.id, INPUTS.length + i + 1));
    const z = INPUTS.length + gates.length + 1;
    const cl: Clause[] = [];
    for (const g of gates) cl.push(...clausesOf(g.t, vid.get(g.id)!, vid.get(g.ins[0])!, vid.get(g.ins[1] ?? g.ins[0])!));
    const ds = ['d0', 'd1', 'd2'].map((d) => vid.get(d)!);
    cl.push([-z, ...ds], ...ds.map((d) => [z, -d]), [z]);
    return { nVars: z, clauses: cl };
  }, [gates]);

  // recuento exhaustivo (solo para la lectura: el resolvedor no lo usa)
  const diffInputs = useMemo(() => {
    const out: number[] = [];
    for (let m = 0; m < 16; m++) {
      const inp = Object.fromEntries(INPUTS.map((s, i) => [s, !!((m >> i) & 1)]));
      const v = simulate(gates, inp);
      if (v.d0 || v.d1 || v.d2) out.push(m);
    }
    return out;
  }, [gates]);

  const runSat = (more = false) => {
    const prev = found && found.key === key ? found.list : [];
    const block = more ? prev.map((m) => INPUTS.map((_, i) => ((m >> i) & 1 ? -(i + 1) : i + 1))) : [];
    const t0 = performance.now();
    const r = solve(cnf.nVars, [...cnf.clauses, ...block]);
    const ms = performance.now() - t0;
    const stats = `${r.decisions} / ${r.propagations} (${ms < 1 ? '< 1' : Math.round(ms)} ms)`;
    if (r.sat && r.model) {
      const m = INPUTS.reduce((s, _, i) => s + (r.model![i + 1] === 1 ? 1 << i : 0), 0);
      const list = more ? [...prev, m] : [m];
      setFound({ key, list, idx: list.length - 1, sat: true, stats });
    } else setFound({ key, list: more ? prev : [], idx: Math.max(0, prev.length - 1), sat: more && prev.length ? false : r.sat, stats });
  };
  // al montar, la primera búsqueda ya está hecha: la figura enseña un contraejemplo desde el principio
  useEffect(() => {
    runSat(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const res = found && found.key === key ? found : null;
  const cex = res && res.list.length ? res.list[res.idx] : null;
  const inpVals = cex === null ? null : Object.fromEntries(INPUTS.map((s, i) => [s, !!((cex >> i) & 1)]));
  const vals = inpVals ? simulate(gates, inpVals) : null;
  const exhausted = res && res.sat === false && res.list.length > 0;

  const clickGate = (g: G) => {
    if (g.side !== 'opt') return;
    const cur = eff[g.id] ?? g.t;
    const next: GT = cur === 'NOT' ? 'BUF' : cur === 'BUF' ? 'NOT' : BIN[(BIN.indexOf(cur) + 1) % BIN.length];
    const base = BASE.find((b) => b.id === g.id)!.t;
    const nt = { ...types, [g.id]: next };
    if (next === base && !(g.id in (MODS[mod]?.set ?? {}))) delete nt[g.id];
    setTypes(nt);
  };

  const pinIn = (g: G, k: number): Pt => [r2(g.x - gw / 2), r2(g.y + (g.ins.length === 1 ? 0 : k === 0 ? -gh / 4 : gh / 4))];
  const pinOut = (id: string): Pt => {
    if (INPUTS.includes(id)) return [66, INPUT_Y[id]];
    const g = gates.find((q) => q.id === id)!;
    return [r2(g.x + gw / 2), g.y];
  };
  const changed = (id: string) => (eff[id] ?? null) !== null && eff[id] !== BASE.find((b) => b.id === id)!.t;
  const wireCol = (id: string) => (vals ? (vals[id] ? 'var(--viz-2)' : 'var(--ink-3)') : 'var(--ink-3)');
  const diffOut = vals ? ['d0', 'd1', 'd2'].filter((d) => vals[d]) : [];

  const sumRef = vals ? toNum(vals, OUT_REF) : 0;
  const sumOpt = vals ? toNum(vals, OUT_OPT) : 0;
  const aN = inpVals ? (inpVals.a0 ? 1 : 0) + (inpVals.a1 ? 2 : 0) : 0;
  const bN = inpVals ? (inpVals.b0 ? 1 : 0) + (inpVals.b1 ? 2 : 0) : 0;
  const nm = (s: string) => s.replace(/([a-z])([0-9])/, (_, a, b) => a + sub(b));

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setTypes({});
        setMod('subtle');
        setFound(null);
      }}
      hint={en ? 'Click a gate in the optimized circuit to change it, or choose a modification; then ask SAT for an input that distinguishes the circuits.' : 'Pulsa una puerta del circuito optimizado para cambiar su tipo, o elige una modificación; luego pide a SAT una entrada que los distinga.'}
      controls={
        <>
          <Select
            label={en ? 'Modification to the optimized circuit' : 'Modificación del optimizado'}
            value={mod}
            options={Object.entries(MODS).map(([k, m]) => ({ value: k, label: en ? ({ none: 'None (as designed)', subtle: 'Final carry: OR to XOR', benign: 'Majority: OR to XOR', both: 'Both together', carry: 'Majority: AND to OR', sum: 'High sum: XNOR to XOR' } as Record<string, string>)[k] ?? m.label : m.label }))}
            onChange={(k) => {
              setMod(k);
              setTypes({});
            }}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => runSat(false)}>
              {en ? 'Search with SAT' : 'Buscar con SAT'}
            </Button>
            <Button onClick={() => runSat(true)} disabled={!res || !res.list.length || !!exhausted}>
              {en ? 'Another input' : 'Otra entrada'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Variables in the miter CNF' : 'Variables de la CNF del miter'} value={String(cnf.nVars)} />
          <Readout label={en ? 'Clauses' : 'Cláusulas'} value={String(cnf.clauses.length)} />
          {res && <Readout label={en ? 'Decisions / propagations' : 'Decisiones / propagaciones'} value={res.stats} />}
          {res && res.sat === false && res.list.length === 0 && (
            <Callout tone="good">
              <RichText text={en ? '**Unsatisfiable: the circuits are equivalent.** No input makes them differ; the solver proved it without traversing the truth table.' : '**Insatisfacible: los circuitos son equivalentes.** No existe ninguna entrada en la que difieran, y el resolvedor lo ha demostrado sin recorrer la tabla de verdad.'} />
            </Callout>
          )}
          {cex !== null && vals && (
            <Callout tone="warn">
              <RichText
                text={en ? `**Counterexample ${res!.idx + 1}:** $a = ${aN}$, $b = ${bN}$. The reference gives ${sumRef} and the optimized circuit ${sumOpt}; they differ at ${diffOut.map((d) => ['$s_0$', '$s_1$', '$c_2$'][Number(d[1])]).join(', ')}.${exhausted ? ' No more remain: blocking the inputs found makes the CNF unsatisfiable.' : ''}` : `**Contraejemplo ${res!.idx + 1}:** $a = ${aN}$, $b = ${bN}$. La referencia da ${sumRef} y el optimizado ${sumOpt}; difieren en ${diffOut.map((d) => ['$s_0$', '$s_1$', '$c_2$'][Number(d[1])]).join(', ')}.${exhausted ? ' No hay más: al bloquear las encontradas, la CNF es insatisfacible.' : ''}`}
              />
            </Callout>
          )}
          <Readout label={en ? 'Distinguishing inputs (exhaustive count)' : 'Entradas que los distinguen (recuento exhaustivo)'} value={`${diffInputs.length} ${en ? 'of' : 'de'} 16`} />
        </>
      }
    >
      <div ref={wref} style={{ minWidth: 0 }}>
        {narrow && <div style={{ font: '0.78rem var(--font-sans)', color: 'var(--ink-3)', marginBottom: 4 }}>{en ? 'Scroll horizontally to see the miter →' : 'Desliza el circuito en horizontal para ver el miter →'}</div>}
        <div style={{ overflowX: narrow ? 'auto' : undefined, minWidth: 0 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width={narrow ? 640 : '100%'} style={{ display: 'block', background: 'var(--viz-surface)', border: '1px solid var(--line)', borderRadius: 8, maxWidth: narrow ? 'none' : undefined }} role="img" aria-label={en ? 'Two 2-bit adders connected by a miter' : 'Dos sumadores de 2 bits unidos por un miter'}>
          <text x={10} y={20} style={{ font: `700 ${r2(12 * fs)}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
            {en ? 'reference' : 'referencia'}
          </text>
          <text x={10} y={H - 10} style={{ font: `700 ${r2(12 * fs)}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
            {en ? 'optimized (click a gate)' : 'optimizado (pulsa una puerta)'}
          </text>
          <text x={OR3[0]} y={r2(OR3[1] - 64)} textAnchor="middle" style={{ font: `700 ${r2(12 * fs)}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
            miter
          </text>
          {/* cables */}
          {gates.map((g) =>
            g.ins.map((s, k) => (
              <path key={`${g.id}-${k}`} d={wirePath(pinOut(s), pinIn(g, k))} fill="none" stroke={wireCol(s)} strokeWidth={vals && vals[s] ? 2.2 : 1.4} opacity={0.85} />
            )),
          )}
          {['d0', 'd1', 'd2'].map((d, k) => (
            <path key={d} d={wirePath(pinOut(d), [r2(OR3[0] - gw / 2), r2(OR3[1] + (k - 1) * 8)])} fill="none" stroke={vals && vals[d] ? 'var(--viz-8)' : 'var(--ink-3)'} strokeWidth={vals && vals[d] ? 2.6 : 1.4} />
          ))}
          {/* entradas */}
          {INPUTS.map((s) => (
            <g key={s}>
              <rect x={10} y={r2(INPUT_Y[s] - 12 * fs)} width={56} height={r2(24 * fs)} rx={6} fill="var(--bg)" stroke="var(--ink-2)" strokeWidth={1.5} />
              <text x={38} y={r2(INPUT_Y[s] + 4.5 * fs)} textAnchor="middle" style={{ font: `italic 700 ${r2(13 * fs)}px var(--font-serif)`, fill: 'var(--ink)' }}>
                {inpVals ? `${nm(s)}=${inpVals[s] ? 1 : 0}` : nm(s)}
              </text>
            </g>
          ))}
          {/* puertas */}
          {gates.map((g) => {
            const isOpt = g.side === 'opt';
            const ch = changed(g.id);
            const stroke = g.side === 'miter' ? (vals && vals[g.id] ? 'var(--viz-8)' : 'var(--viz-5)') : ch ? 'var(--viz-8)' : g.side === 'ref' ? 'var(--viz-1)' : 'var(--viz-3)';
            return (
              <g
                key={g.id}
                onClick={() => clickGate(g)}
                style={{ cursor: isOpt ? 'pointer' : 'default' }}
                role={isOpt ? 'button' : undefined}
                tabIndex={isOpt ? 0 : undefined}
                aria-label={isOpt ? `${en ? 'gate' : 'puerta'} ${g.id}, ${g.t}: ${en ? 'click to change it' : 'pulsa para cambiarla'}` : undefined}
                onKeyDown={(e) => {
                  if (isOpt && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    clickGate(g);
                  }
                }}
              >
                <rect x={r2(g.x - gw / 2)} y={r2(g.y - gh / 2)} width={gw} height={gh} rx={6} fill={ch ? 'color-mix(in srgb, var(--viz-8) 14%, var(--bg))' : 'var(--bg)'} stroke={stroke} strokeWidth={ch ? 2.6 : 1.8} />
                <text x={g.x} y={r2(g.y + 4.2 * fs)} textAnchor="middle" style={{ font: `700 ${r2(11 * fs)}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {g.t}
                </text>
                {vals && (
                  <text x={r2(g.x + gw / 2 + 3)} y={r2(g.y - 6)} style={{ font: `700 ${r2(11 * fs)}px var(--font-mono)`, fill: vals[g.id] ? 'var(--viz-2)' : 'var(--ink-3)', pointerEvents: 'none' }}>
                    {vals[g.id] ? '1' : '0'}
                  </text>
                )}
              </g>
            );
          })}
          {/* salidas con nombre */}
          {[...OUT_REF, ...OUT_OPT].map((id, k) => {
            const g = gates.find((q) => q.id === id)!;
            const lbl = ['s₀', 's₁', 'c₂'][k % 3];
            return (
              <text key={id} x={r2(g.x + gw / 2 + 3)} y={r2(g.y + 15 * fs)} style={{ font: `italic 700 ${r2(11.5 * fs)}px var(--font-serif)`, fill: g.side === 'ref' ? 'var(--viz-1)' : 'var(--viz-3)', pointerEvents: 'none' }}>
                {lbl}
              </text>
            );
          })}
          <rect x={r2(OR3[0] - gw / 2)} y={r2(OR3[1] - 22)} width={gw} height={44} rx={8} fill="var(--bg)" stroke={diffOut.length ? 'var(--viz-8)' : 'var(--viz-5)'} strokeWidth={2.2} />
          <text x={OR3[0]} y={r2(OR3[1] + 4.5 * fs)} textAnchor="middle" style={{ font: `700 ${r2(11 * fs)}px var(--font-sans)`, fill: 'var(--ink)' }}>
            OR
          </text>
          <text x={OR3[0]} y={r2(OR3[1] + 40 * fs)} textAnchor="middle" style={{ font: `700 ${r2(11 * fs)}px var(--font-sans)`, fill: diffOut.length ? 'var(--viz-8)' : 'var(--ink-2)' }}>
            {vals ? (diffOut.length ? en ? '= 1: different' : '= 1: difieren' : '= 0') : '¿= 1?'}
          </text>
        </svg>
        </div>
        <div style={{ marginTop: '0.45rem' }}>
          <Legend
            items={[
              { label: en ? 'reference adder' : 'sumador de referencia', color: 'var(--viz-1)', kind: 'line' },
              { label: en ? 'optimized adder' : 'sumador optimizado', color: 'var(--viz-3)', kind: 'line' },
              { label: en ? 'modified gate' : 'puerta modificada', color: 'var(--viz-8)', kind: 'line' },
              { label: en ? 'wire at 1 in the counterexample' : 'cable a 1 en el contraejemplo', color: 'var(--viz-2)', kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
