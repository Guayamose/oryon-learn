import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Button, Readout, Callout, RichText, ControlGroup, useWidth, r2 } from '@/widgets/kit';

/*
  Interactivo 3 de m01-l17: todo con NAND.
  Pregunta: ¿cómo se construye cualquier función con una sola puerta, y cuántas hacen falta?
  El lector elige un objetivo (NOT, AND, OR, XOR, multiplexor, sumador completo), añade puertas NAND y las cablea
  (pulsando una entrada de puerta y después la señal que la alimenta, o con los desplegables). La tabla de verdad se
  simula sobre todas las entradas a la vez y se compara con la del objetivo; el marcador cuenta puertas frente al
  mínimo, que está verificado por búsqueda exhaustiva. Pulsar una fila de la tabla colorea los cables con sus valores.
*/

type Sig = string; // 'i0', 'i1', 'i2' (entradas) o 'g0', 'g1', ... (puertas)
type TargetKey = 'not' | 'and' | 'or' | 'xor' | 'mux' | 'fa';

interface Target {
  label: string;
  inputs: string[];
  outputs: { name: string; tex: string; f: (x: number[]) => number }[];
  min: number;
  solution: { gates: [Sig, Sig][]; outs: Sig[] };
}

const TARGETS: Record<TargetKey, Target> = {
  not: {
    label: 'NOT',
    inputs: ['a'],
    outputs: [{ name: 'y', tex: '\\bar{a}', f: ([a]) => 1 - a }],
    min: 1,
    solution: { gates: [['i0', 'i0']], outs: ['g0'] },
  },
  and: {
    label: 'AND',
    inputs: ['a', 'b'],
    outputs: [{ name: 'y', tex: 'ab', f: ([a, b]) => a & b }],
    min: 2,
    solution: { gates: [['i0', 'i1'], ['g0', 'g0']], outs: ['g1'] },
  },
  or: {
    label: 'OR',
    inputs: ['a', 'b'],
    outputs: [{ name: 'y', tex: 'a \\lor b', f: ([a, b]) => a | b }],
    min: 3,
    solution: { gates: [['i0', 'i0'], ['i1', 'i1'], ['g0', 'g1']], outs: ['g2'] },
  },
  xor: {
    label: 'XOR',
    inputs: ['a', 'b'],
    outputs: [{ name: 'y', tex: 'a \\oplus b', f: ([a, b]) => a ^ b }],
    min: 4,
    solution: { gates: [['i0', 'i1'], ['i0', 'g0'], ['i1', 'g0'], ['g1', 'g2']], outs: ['g3'] },
  },
  mux: {
    label: 'Multiplexor',
    inputs: ['s', 'a', 'b'],
    outputs: [{ name: 'y', tex: '\\bar{s}a \\lor sb', f: ([s, a, b]) => (s ? b : a) }],
    min: 4,
    solution: { gates: [['i0', 'i0'], ['g0', 'i1'], ['i0', 'i2'], ['g1', 'g2']], outs: ['g3'] },
  },
  fa: {
    label: 'Sumador completo',
    inputs: ['a', 'b', 'c'],
    outputs: [
      { name: 's', tex: 'a \\oplus b \\oplus c', f: ([a, b, c]) => a ^ b ^ c },
      { name: 'c⁺', tex: '\\operatorname{maj}(a, b, c)', f: ([a, b, c]) => (a & b) | (a & c) | (b & c) },
    ],
    min: 9,
    solution: {
      gates: [
        ['i0', 'i1'],
        ['i0', 'g0'],
        ['i1', 'g0'],
        ['g1', 'g2'],
        ['g3', 'i2'],
        ['g3', 'g4'],
        ['i2', 'g4'],
        ['g5', 'g6'],
        ['g4', 'g0'],
      ],
      outs: ['g7', 'g8'],
    },
  },
};

const gi = (s: Sig) => (s[0] === 'g' ? Number(s.slice(1)) : -1);

/** ¿depende la señal s de la puerta g? (para no crear ciclos) */
function dependsOn(gates: [Sig, Sig][], s: Sig, g: number, seen = new Set<number>()): boolean {
  const k = gi(s);
  if (k < 0) return false;
  if (k === g) return true;
  if (seen.has(k)) return false;
  seen.add(k);
  return dependsOn(gates, gates[k][0], g, seen) || dependsOn(gates, gates[k][1], g, seen);
}

/** Tablas de verdad de todas las señales como enteros de 2^n bits (fila r = bit r; la primera entrada es el bit alto de r). */
function simulate(nIn: number, gates: [Sig, Sig][]) {
  const R = 1 << nIn;
  const mask = (1 << R) - 1;
  const tt = new Map<Sig, number>();
  for (let i = 0; i < nIn; i++) {
    let v = 0;
    for (let r = 0; r < R; r++) if ((r >> (nIn - 1 - i)) & 1) v |= 1 << r;
    tt.set(`i${i}`, v);
  }
  const depth = new Map<Sig, number>();
  for (let i = 0; i < nIn; i++) depth.set(`i${i}`, 0);
  const evalG = (k: number, stack: Set<number>): number => {
    const key = `g${k}`;
    const known = tt.get(key);
    if (known !== undefined) return known;
    if (stack.has(k)) return 0; // no debería ocurrir: los ciclos se impiden al cablear
    stack.add(k);
    const [p, q] = gates[k];
    const vp = p[0] === 'g' ? evalG(gi(p), stack) : tt.get(p)!;
    const vq = q[0] === 'g' ? evalG(gi(q), stack) : tt.get(q)!;
    const v = ~(vp & vq) & mask;
    tt.set(key, v);
    depth.set(key, 1 + Math.max(depth.get(p) ?? 0, depth.get(q) ?? 0));
    return v;
  };
  gates.forEach((_, k) => evalG(k, new Set()));
  return { tt, depth };
}

type Pending = { kind: 'pin'; gate: number; slot: 0 | 1 } | { kind: 'out'; k: number } | null;

export default function NandBuilder({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [tkey, setTkey] = useState<TargetKey>('xor');
  const T = TARGETS[tkey];
  const nIn = T.inputs.length;
  const R = 1 << nIn;
  const [gates, setGates] = useState<[Sig, Sig][]>([['i0', 'i1']]);
  const [outs, setOuts] = useState<Sig[]>(['g0']);
  const [row, setRow] = useState(R - 1);
  const [sel, setSel] = useState<number | null>(0);
  const [pending, setPending] = useState<Pending>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [ref, w] = useWidth<HTMLDivElement>(560, 280);

  const sim = useMemo(() => simulate(nIn, gates), [nIn, gates]);
  const val = (s: Sig) => ((sim.tt.get(s) ?? 0) >> row) & 1;

  const targetTT = T.outputs.map((o) => {
    let v = 0;
    for (let r = 0; r < R; r++) {
      const x = Array.from({ length: nIn }, (_, i) => (r >> (nIn - 1 - i)) & 1);
      if (o.f(x)) v |= 1 << r;
    }
    return v;
  });
  const gotTT = outs.map((s) => sim.tt.get(s) ?? 0);
  const rowOk = (r: number) => T.outputs.every((_, k) => ((gotTT[k] >> r) & 1) === ((targetTT[k] >> r) & 1));
  const nOk = Array.from({ length: R }, (_, r) => r).filter(rowOk).length;
  const solved = nOk === R;
  // puertas que de verdad alimentan alguna salida
  const used = new Set<number>();
  const mark = (s: Sig) => {
    const k = gi(s);
    if (k < 0 || used.has(k)) return;
    used.add(k);
    mark(gates[k][0]);
    mark(gates[k][1]);
  };
  outs.forEach(mark);
  const nUsed = used.size;

  const sigName = (s: Sig) => (s[0] === 'i' ? T.inputs[Number(s.slice(1))] : `g${gi(s) + 1}`);
  const sources = (forGate: number | null): Sig[] => [
    ...T.inputs.map((_, i) => `i${i}`),
    ...gates.map((_, k) => `g${k}`).filter((s) => forGate === null || !dependsOn(gates, s, forGate)),
  ];

  const load = (k: TargetKey, empty = false) => {
    const t = TARGETS[k];
    setTkey(k);
    if (empty) {
      setGates([['i0', t.inputs.length > 1 ? 'i1' : 'i0']]);
      setOuts(t.outputs.map(() => 'g0'));
    } else {
      setGates(t.solution.gates.map((g) => [...g] as [Sig, Sig]));
      setOuts([...t.solution.outs]);
    }
    setRow((1 << t.inputs.length) - 1);
    setSel(null);
    setPending(null);
    setMsg(null);
  };

  const connect = (src: Sig) => {
    if (!pending) return;
    if (pending.kind === 'pin') {
      if (dependsOn(gates, src, pending.gate)) {
        setMsg(en ? `No: ${sigName(src)} depends on g${pending.gate + 1}, which would form a cycle. A circuit is an acyclic graph.` : `No: ${sigName(src)} depende de g${pending.gate + 1} y se formaría un ciclo. Un circuito es un grafo acíclico.`);
        return;
      }
      setGates((gs) => gs.map((g, k) => (k === pending.gate ? ((pending.slot === 0 ? [src, g[1]] : [g[0], src]) as [Sig, Sig]) : g)));
    } else {
      setOuts((os) => os.map((o, k) => (k === pending.k ? src : o)));
    }
    setPending(null);
    setMsg(null);
  };

  const addGate = () => {
    const last: Sig = gates.length ? `g${gates.length - 1}` : 'i0';
    setGates((gs) => [...gs, [last, nIn > 1 ? 'i1' : last]]);
    setSel(gates.length);
    setPending(null);
  };
  const removeGate = (k: number) => {
    const ren = (s: Sig): Sig => {
      const j = gi(s);
      if (j < 0) return s;
      if (j === k) return 'i0';
      return j > k ? `g${j - 1}` : s;
    };
    setGates((gs) => gs.filter((_, j) => j !== k).map(([p, q]) => [ren(p), ren(q)] as [Sig, Sig]));
    setOuts((os) => os.map(ren));
    setSel(null);
    setPending(null);
  };

  /* ------------------------------ geometría del circuito ------------------------------ */
  const maxDepth = Math.max(1, ...gates.map((_, k) => sim.depth.get(`g${k}`) ?? 1));
  const cols = maxDepth + 2; // entradas, niveles de puertas, salidas
  const wide = w >= 640;
  const tableW = 70 + 34 * nIn + 92 * T.outputs.length;
  const W = Math.max(280, Math.min(wide ? w - tableW - 16 : w, 760));
  const colW = (W - 30) / cols;
  const byCol: Sig[][] = Array.from({ length: cols }, () => []);
  T.inputs.forEach((_, i) => byCol[0].push(`i${i}`));
  gates.forEach((_, k) => byCol[sim.depth.get(`g${k}`) ?? 1].push(`g${k}`));
  const rowsMax = Math.max(nIn, T.outputs.length, ...byCol.map((c) => c.length));
  const rowH = 58;
  const H = Math.max(150, rowsMax * rowH + 30);
  const pos = new Map<Sig, [number, number]>();
  byCol.forEach((list, c) => {
    list.forEach((s, j) => {
      const x = 22 + colW * c + colW / 2;
      const y = H / 2 + (j - (list.length - 1) / 2) * rowH;
      pos.set(s, [r2(x), r2(y)]);
    });
  });
  const outPos = (k: number): [number, number] => [r2(W - 22), r2(H / 2 + (k - (T.outputs.length - 1) / 2) * rowH)];
  const gw = Math.min(40, colW * 0.5);
  const gh = 30;
  const outPoint = (s: Sig): [number, number] => {
    const [x, y] = pos.get(s)!;
    return s[0] === 'i' ? [x + 12, y] : [r2(x + gw / 2 + 8), y];
  };
  const pinPoint = (k: number, slot: 0 | 1): [number, number] => {
    const [x, y] = pos.get(`g${k}`)!;
    return [r2(x - gw / 2), r2(y + (slot === 0 ? -8 : 8))];
  };
  const wire = (a: [number, number], b: [number, number]) => {
    const dx = Math.max(18, Math.abs(b[0] - a[0]) / 2);
    return `M${a[0]},${a[1]} C${r2(a[0] + dx)},${a[1]} ${r2(b[0] - dx)},${b[1]} ${b[0]},${b[1]}`;
  };
  const C1 = 'var(--viz-1)';
  const C0 = 'var(--ink-muted)';
  const pickable = pending !== null;

  const gatePath = (x: number, y: number) => {
    const l = r2(x - gw / 2);
    const m = r2(x);
    const t = r2(y - gh / 2);
    const b = r2(y + gh / 2);
    return `M${l},${t} L${m},${t} A${r2(gw / 2)},${r2(gh / 2)} 0 0 1 ${m},${b} L${l},${b} Z`;
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => load('xor', true)}
      hint={en ? 'Select a gate input (or an output on the right), then the signal to connect. Select a table row to see wire values.' : 'Pulsa una entrada de puerta (o una salida a la derecha) y después la señal que quieres conectar. Pulsa una fila de la tabla para ver los valores en los cables.'}
      controls={
        <>
          <Select label={en ? 'Target' : 'Objetivo'} value={tkey} options={(Object.keys(TARGETS) as TargetKey[]).map((k) => ({ value: k, label: en ? TARGETS[k].label.replace('Multiplexor', 'Multiplexer').replace('Sumador completo', 'Full adder') : TARGETS[k].label }))} onChange={(k) => load(k, true)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={addGate} disabled={gates.length >= 14}>
              {en ? 'Add NAND' : 'Añadir NAND'}
            </Button>
            <Button onClick={() => sel !== null && removeGate(sel)} disabled={sel === null || gates.length <= 1}>
              {en ? 'Remove' : 'Quitar'} {sel !== null ? `g${sel + 1}` : en ? 'gate' : 'puerta'}
            </Button>
            <Button onClick={() => load(tkey)}>{en ? 'Show a solution' : 'Ver una solución'}</Button>
          </div>
          {sel !== null && sel < gates.length && (
            <ControlGroup title={`${en ? 'Inputs of' : 'Entradas de'} g${sel + 1}`}>
              {[0, 1].map((slot) => (
                <Select
                  key={slot}
                  label={slot === 0 ? (en ? 'Upper' : 'Superior') : en ? 'Lower' : 'Inferior'}
                  value={gates[sel][slot]}
                  options={sources(sel).map((s) => ({ value: s, label: sigName(s) }))}
                  onChange={(s) => setGates((gs) => gs.map((g, k) => (k === sel ? ((slot === 0 ? [s, g[1]] : [g[0], s]) as [Sig, Sig]) : g)))}
                />
              ))}
            </ControlGroup>
          )}
          <ControlGroup title={en ? 'Outputs' : 'Salidas'}>
            {T.outputs.map((o, k) => (
              <Select key={o.name} label={o.name} value={outs[k]} options={sources(null).map((s) => ({ value: s, label: sigName(s) }))} onChange={(s) => setOuts((os) => os.map((x, j) => (j === k ? s : x)))} />
            ))}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Correct rows' : 'Filas correctas'} value={`${nOk} ${en ? 'of' : 'de'} ${R}`} emphasis={solved} />
          <Readout label={en ? 'NAND gates used' : 'Puertas NAND usadas'} value={`${nUsed}${gates.length > nUsed ? ` (+${gates.length - nUsed} ${en ? 'unused' : 'sin usar'})` : ''}`} />
          <Readout label={en ? 'Minimum possible' : 'Mínimo posible'} value={`${T.min}`} />
          {msg && (
            <Callout tone="warn">
              <RichText text={msg} />
            </Callout>
          )}
          {!msg && solved && (
            <Callout tone="good">
              <RichText text={en ? (nUsed === T.min ? `Correct and optimal: ${nUsed} gates. No NAND circuit with fewer achieves it (exhaustive search).` : `Correct with ${nUsed} gates. It can be done with ${T.min}: which signal are you calculating twice?`) : nUsed === T.min ? `Correcto y óptimo: ${nUsed} puertas. Ningún circuito de NAND con menos lo consigue (búsqueda exhaustiva).` : `Correcto con ${nUsed} puertas. Se puede con ${T.min}: ¿qué señal estás calculando dos veces?`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.2rem' }}>
          <RichText text={`${en ? 'Target' : 'Objetivo'}: ${T.outputs.map((o) => `$${o.name.replace('⁺', '^{+}')} = ${o.tex}$`).join(', ')}. ${en ? 'Row' : 'Fila'}: ${T.inputs.map((n, i) => `$${n} = ${(row >> (nIn - 1 - i)) & 1}$`).join(', ')}`} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 1fr) auto' : 'minmax(0, 1fr)', gap: '1rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ display: 'block', maxWidth: '100%', height: 'auto', margin: '0 auto' }} role="group" aria-label={en ? 'NAND gate circuit' : 'Circuito de puertas NAND'}>
          {/* cables a las puertas */}
          {gates.map(([p, q], k) =>
            ([p, q] as Sig[]).map((s, slot) => {
              const on = val(s) === 1;
              const isPend = pending?.kind === 'pin' && pending.gate === k && pending.slot === slot;
              return <path key={`w${k}-${slot}`} d={wire(outPoint(s), pinPoint(k, slot as 0 | 1))} fill="none" stroke={isPend ? 'var(--accent)' : on ? C1 : C0} strokeWidth={on ? 2.6 : 1.6} strokeDasharray={isPend ? '5 4' : undefined} />;
            }),
          )}
          {/* cables a las salidas */}
          {outs.map((s, k) => {
            const on = val(s) === 1;
            return <path key={`o${k}`} d={wire(outPoint(s), [r2(outPos(k)[0] - 12), outPos(k)[1]])} fill="none" stroke={pending?.kind === 'out' && pending.k === k ? 'var(--accent)' : on ? C1 : C0} strokeWidth={on ? 2.6 : 1.6} />;
          })}
          {/* entradas */}
          {T.inputs.map((name, i) => {
            const s = `i${i}`;
            const [x, y] = pos.get(s)!;
            const on = val(s) === 1;
            return (
              <g key={s} onClick={() => pickable && connect(s)} style={{ cursor: pickable ? 'pointer' : 'default' }} role={pickable ? 'button' : undefined} aria-label={`${en ? 'input' : 'entrada'} ${name}`}>
                <circle cx={x} cy={y} r={14} fill={on ? C1 : 'var(--surface)'} fillOpacity={on ? 0.9 : 1} stroke={pickable ? 'var(--accent)' : 'var(--ink-2)'} strokeWidth={pickable ? 2.4 : 1.5} />
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={14} fontWeight={650} fill={on ? '#fff' : 'var(--ink)'} fontStyle="italic">
                  {name}
                </text>
              </g>
            );
          })}
          {/* puertas */}
          {gates.map((_, k) => {
            const s = `g${k}`;
            const [x, y] = pos.get(s)!;
            const on = val(s) === 1;
            const isSel = sel === k;
            const dead = !used.has(k);
            const canPick = pickable && !(pending?.kind === 'pin' && dependsOn(gates, s, pending.gate));
            return (
              <g key={s} opacity={dead ? 0.55 : 1}>
                <g
                  onClick={() => {
                    if (pickable) connect(s);
                    else {
                      setSel(k);
                      setMsg(null);
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                  role="button"
                  aria-label={`${en ? 'gate' : 'puerta'} g${k + 1}`}
                >
                  <path d={gatePath(x, y)} fill={isSel ? 'var(--accent-soft)' : 'var(--surface)'} stroke={canPick ? 'var(--accent)' : isSel ? 'var(--accent)' : 'var(--ink-2)'} strokeWidth={isSel || canPick ? 2.4 : 1.6} />
                  <circle cx={r2(x + gw / 2 + 4)} cy={y} r={4} fill="var(--surface)" stroke={isSel || canPick ? 'var(--accent)' : 'var(--ink-2)'} strokeWidth={1.6} />
                  <text x={r2(x - 3)} y={y} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={600} fill="var(--ink-2)">
                    g{k + 1}
                  </text>
                  <text x={r2(x + gw / 2 + 10)} y={r2(y - 10)} fontSize={11} fontFamily="var(--font-mono)" fontWeight={700} fill={on ? C1 : 'var(--ink-muted)'}>
                    {on ? 1 : 0}
                  </text>
                </g>
                {([0, 1] as const).map((slot) => {
                  const [px, py] = pinPoint(k, slot);
                  const isPend = pending?.kind === 'pin' && pending.gate === k && pending.slot === slot;
                  return (
                    <circle
                      key={slot}
                      cx={px}
                      cy={py}
                      r={isPend ? 6 : 4.5}
                      fill={isPend ? 'var(--accent)' : 'var(--surface)'}
                      stroke="var(--accent)"
                      strokeWidth={1.6}
                      style={{ cursor: 'pointer' }}
                      role="button"
                      aria-label={en ? `${slot === 0 ? 'upper' : 'lower'} input of g${k + 1}` : `entrada ${slot === 0 ? 'superior' : 'inferior'} de g${k + 1}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSel(k);
                        setMsg(null);
                        setPending(isPend ? null : { kind: 'pin', gate: k, slot });
                      }}
                    />
                  );
                })}
              </g>
            );
          })}
          {/* salidas */}
          {T.outputs.map((o, k) => {
            const [x, y] = outPos(k);
            const on = val(outs[k]) === 1;
            const isPend = pending?.kind === 'out' && pending.k === k;
            return (
              <g key={o.name} onClick={() => setPending(isPend ? null : { kind: 'out', k })} style={{ cursor: 'pointer' }} role="button" aria-label={`${en ? 'output' : 'salida'} ${o.name}`}>
                <rect x={r2(x - 12)} y={r2(y - 13)} width={24} height={26} rx={5} fill={on ? C1 : 'var(--surface)'} fillOpacity={on ? 0.9 : 1} stroke={isPend ? 'var(--accent)' : 'var(--ink-2)'} strokeWidth={isPend ? 2.4 : 1.5} />
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={13} fontWeight={650} fill={on ? '#fff' : 'var(--ink)'} fontStyle="italic">
                  {o.name}
                </text>
              </g>
            );
          })}
        </svg>
        </div>
        {/* tabla de verdad */}
        <div style={{ overflowX: 'auto', marginTop: wide ? 0 : '0.4rem', minWidth: 0, display: 'flex', justifyContent: 'center' }}>
          <table style={{ borderCollapse: 'collapse', margin: '0 auto', fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
            <thead>
              <tr>
                {T.inputs.map((n) => (
                  <th key={n} style={{ padding: '0.15rem 0.5rem', fontStyle: 'italic', color: 'var(--ink-2)' }}>
                    {n}
                  </th>
                ))}
                {T.outputs.map((o) => (
                  <th key={o.name} style={{ padding: '0.15rem 0.5rem', color: 'var(--ink-2)', borderLeft: '1px solid var(--line)' }}>
                    {o.name} <span style={{ fontWeight: 400, color: 'var(--ink-3)' }}>({en ? 'target' : 'obj.'})</span>
                  </th>
                ))}
                <th style={{ padding: '0.15rem 0.5rem' }} />
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: R }, (_, r) => {
                const ok = rowOk(r);
                return (
                  <tr key={r} onClick={() => setRow(r)} style={{ cursor: 'pointer', background: r === row ? 'var(--accent-soft)' : undefined }} aria-selected={r === row}>
                    {T.inputs.map((n, i) => (
                      <td key={n} style={{ padding: '0.1rem 0.5rem', textAlign: 'center' }}>
                        {(r >> (nIn - 1 - i)) & 1}
                      </td>
                    ))}
                    {T.outputs.map((o, k) => (
                      <td key={o.name} style={{ padding: '0.1rem 0.5rem', textAlign: 'center', borderLeft: '1px solid var(--line)' }}>
                        <span style={{ fontWeight: 700 }}>{(gotTT[k] >> r) & 1}</span> <span style={{ color: 'var(--ink-3)' }}>({(targetTT[k] >> r) & 1})</span>
                      </td>
                    ))}
                    <td style={{ padding: '0.1rem 0.5rem', color: ok ? 'var(--success-ink)' : 'var(--danger-ink)', fontWeight: 700 }}>{ok ? '✓' : '✗'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </div>
      </div>
    </Widget>
  );
}
