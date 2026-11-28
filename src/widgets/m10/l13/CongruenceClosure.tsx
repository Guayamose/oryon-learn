import { useMemo, useState } from 'react';
import { Widget, Select, Button, Readout, Callout, Legend, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import { Congruence, type CTerm, type Reason } from './lib';

/*
  Interactivo 2 de m10-l13: cierre por congruencia.
  Pregunta: ¿qué igualdades se deducen de unas pocas ecuaciones entre términos, y cuáles hacen falta para un conflicto?
  Los términos se dibujan como un grafo acíclico (cada aplicación apunta a sus argumentos). El lector añade las
  igualdades de entrada en el orden que quiera; union-find fusiona clases (mismo color) y la congruencia sube por el
  grafo: si f(s) y f(t) tienen argumentos en la misma clase, se fusionan. Los arcos discontinuos son el bosque de
  pruebas: azules, igualdades de entrada; naranjas, deducidas por congruencia. Cuando la desigualdad del problema une
  dos términos de la misma clase hay conflicto, y su explicación sale del bosque de pruebas.
  Datos: clase Congruence (lib.ts), en vivo.
*/

interface Preset {
  label: string;
  terms: (CTerm & { pos: [number, number] })[];
  eqs: [number, number][];
  diseq: [number, number];
  height: number;
}

const sup = ['', '', '²', '³', '⁴', '⁵'];
const chain: Preset['terms'] = [{ label: 'a', fn: 'a', args: [], pos: [0.06, 0.62] }];
for (let i = 1; i <= 5; i++) chain.push({ label: i === 1 ? 'f(a)' : `f${sup[i]}(a)`, fn: 'f', args: [i - 1], pos: [0.06 + 0.176 * i, 0.62] });

const PRESETS: Record<'chain' | 'compiler', Preset> = {
  chain: {
    label: 'f³(a) = a y f⁵(a) = a',
    terms: chain,
    eqs: [
      [3, 0],
      [5, 0],
    ],
    diseq: [1, 0],
    height: 150,
  },
  compiler: {
    label: 'Dos argumentos: g(f(a), c) y g(f(b), d)',
    terms: [
      { label: 'a', fn: 'a', args: [], pos: [0.12, 0.86] },
      { label: 'b', fn: 'b', args: [], pos: [0.37, 0.86] },
      { label: 'c', fn: 'c', args: [], pos: [0.63, 0.86] },
      { label: 'd', fn: 'd', args: [], pos: [0.88, 0.86] },
      { label: 'f(a)', fn: 'f', args: [0], pos: [0.12, 0.5] },
      { label: 'f(b)', fn: 'f', args: [1], pos: [0.37, 0.5] },
      { label: 'f(c)', fn: 'f', args: [2], pos: [0.63, 0.5] },
      { label: 'g(f(a), c)', fn: 'g', args: [4, 2], pos: [0.25, 0.13] },
      { label: 'g(f(b), d)', fn: 'g', args: [5, 3], pos: [0.62, 0.13] },
    ],
    eqs: [
      [6, 1],
      [2, 3],
      [0, 1],
      [0, 2],
      [1, 2],
    ],
    diseq: [7, 8],
    height: 250,
  },
};
type PKey = keyof typeof PRESETS;

const reasonText = (terms: CTerm[], r: Reason, en: boolean) =>
  r.kind === 'input' ? `${en ? 'input' : 'entrada'} e${r.eq + 1}` : en ? `congruence: arguments of ${terms[r.a].label} and ${terms[r.b].label} already equal` : `congruencia: argumentos de ${terms[r.a].label} y ${terms[r.b].label} ya iguales`;

export default function CongruenceClosure({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<PKey>('chain');
  const [active, setActive] = useState<number[]>([0]);
  const [ref, width] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();
  const P = PRESETS[key];

  const cc = useMemo(() => {
    const c = new Congruence(P.terms);
    for (const e of active) c.merge(P.eqs[e][0], P.eqs[e][1], e);
    return c;
  }, [P, active]);

  const reps = Array.from(new Set(P.terms.map((_, i) => cc.find(i))));
  const classOf = (i: number) => reps.indexOf(cc.find(i));
  const classSize = (i: number) => P.terms.filter((_, j) => cc.find(j) === cc.find(i)).length;
  const palette = [VIZ(1), VIZ(2), VIZ(3), VIZ(7), VIZ(5), VIZ(4), VIZ(6), VIZ(8)];
  const color = (i: number) => (classSize(i) > 1 ? palette[classOf(i) % palette.length] : 'var(--ink-3)');

  const [u, v] = P.diseq;
  const conflict = cc.find(u) === cc.find(v);
  const expl = conflict ? cc.explain(u, v) : [];
  const nInput = cc.events.filter((e) => e.reason.kind === 'input').length;
  const nCong = cc.events.length - nInput;

  const W = width;
  const H = P.height;
  const px = (p: [number, number]): [number, number] => [r2(20 + p[0] * (W - 40)), r2(16 + p[1] * (H - 32))];
  const font = narrow ? 11.5 : 13;
  const boxW = (s: string) => r2(s.length * font * 0.56 + 14);
  const boxH = font + 11;

  const toggle = (e: number) => setActive((a) => (a.includes(e) ? a.filter((x) => x !== e) : [...a, e]));
  const reset = (k: PKey = key) => {
    setKey(k);
    setActive([0]);
  };

  const eqText = (e: number) => `e${e + 1}: ${P.terms[P.eqs[e][0]].label} = ${P.terms[P.eqs[e][1]].label}`;

  return (
    <Widget
      locale={locale}
      onReset={() => reset()}
      hint={en ? 'Add or remove equalities. Colors identify union-find classes; dashed arcs form the proof forest.' : 'Añade o quita igualdades. Los colores son las clases de union-find; los arcos discontinuos, el bosque de pruebas.'}
      controls={
        <>
          <Select label={en ? 'Problem' : 'Problema'} value={key} options={(Object.keys(PRESETS) as PKey[]).map((k) => ({ value: k, label: en && k === 'compiler' ? 'Two arguments: g(f(a), c) and g(f(b), d)' : PRESETS[k].label }))} onChange={(k) => reset(k)} />
          <div style={{ font: '600 13px var(--font-sans)', color: 'var(--ink-2)' }}>{en ? 'Input equalities' : 'Igualdades de entrada'}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {P.eqs.map((_, e) => (
              <Button key={e} variant={active.includes(e) ? 'primary' : 'default'} onClick={() => toggle(e)}>
                {`${active.includes(e) ? '✓ ' : ''}${eqText(e)}`}
              </Button>
            ))}
          </div>
          <div style={{ font: '12.5px var(--font-sans)', color: 'var(--ink-2)' }}>
            {en ? 'Disequality' : 'Desigualdad'}: <b>{P.terms[u].label} ≠ {P.terms[v].label}</b>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Equivalence classes' : 'Clases de equivalencia'} value={en ? `${reps.length} (of ${P.terms.length} terms)` : `${reps.length} (de ${P.terms.length} términos)`} />
          <Readout label={en ? 'Merges: input · congruence' : 'Fusiones: por entrada · por congruencia'} value={`${nInput} · ${nCong}`} />
          <Callout tone={conflict ? 'warn' : 'info'}>
            {conflict
              ? (en ? `Conflict: ${P.terms[u].label} and ${P.terms[v].label} are in the same class. Explanation: {${expl.map((e) => `e${e + 1}`).join(', ')}}; conflict clause: ${[...expl.map((e) => `¬e${e + 1}`), `(${P.terms[u].label} = ${P.terms[v].label})`].join(' ∨ ')}.` : `Conflicto: ${P.terms[u].label} y ${P.terms[v].label} están en la misma clase. Explicación: {${expl.map((e) => `e${e + 1}`).join(', ')}}; la cláusula de conflicto es ${[...expl.map((e) => `¬e${e + 1}`), `(${P.terms[u].label} = ${P.terms[v].label})`].join(' ∨ ')}.`)
              : (en ? `Consistent: ${P.terms[u].label} and ${P.terms[v].label} are in different classes. A model has one element per class.` : `Consistente: ${P.terms[u].label} y ${P.terms[v].label} están en clases distintas. Hay un modelo con un elemento por clase.`)}
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Term graph with congruence classes' : 'Grafo de términos con las clases de congruencia'} style={{ display: 'block' }}>
          <defs>
            <marker id="cc-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--ink-3)" />
            </marker>
          </defs>
          {/* aristas del grafo de términos: de la aplicación a cada argumento */}
          {P.terms.map((t, i) =>
            t.args.map((a, k) => {
              const [x1, y1] = px(t.pos);
              const [x2, y2] = px(P.terms[a].pos);
              const horiz = Math.abs(y1 - y2) < 1;
              const sx = horiz ? x1 - boxW(t.label) / 2 : x1;
              const sy = horiz ? y1 : y1 + boxH / 2;
              const ex = horiz ? x2 + boxW(P.terms[a].label) / 2 + 2 : x2;
              const ey = horiz ? y2 : y2 - boxH / 2 - 2;
              return <line key={`${i}-${k}`} x1={r2(sx)} y1={r2(sy)} x2={r2(ex)} y2={r2(ey)} stroke="var(--ink-3)" strokeWidth={1.2} markerEnd="url(#cc-arr)" />;
            }),
          )}
          {/* bosque de pruebas: arcos discontinuos */}
          {P.terms.map((_, i) => {
            const p = cc.proofParent[i];
            if (p < 0) return null;
            const r = cc.proofReason[i]!;
            const [x1, y1] = px(P.terms[i].pos);
            const [x2, y2] = px(P.terms[p].pos);
            const mx = (x1 + x2) / 2;
            const lift = key === 'chain' ? -(18 + Math.abs(x2 - x1) * 0.28) : -26;
            const my = Math.min(y1, y2) + (key === 'chain' ? lift : y1 === y2 ? lift : 0);
            const inExpl = conflict && r.kind === 'input' && expl.includes(r.eq);
            return (
              <path
                key={`pf${i}`}
                d={`M${r2(x1)},${r2(y1 - boxH / 2)} Q${r2(mx)},${r2(my)} ${r2(x2)},${r2(y2 - boxH / 2)}`}
                fill="none"
                stroke={r.kind === 'input' ? VIZ(1) : VIZ(2)}
                strokeWidth={inExpl ? 3 : 1.8}
                strokeDasharray="5 4"
                opacity={0.9}
              />
            );
          })}
          {P.terms.map((t, i) => {
            const [x, y] = px(t.pos);
            const bw = boxW(t.label);
            const c = color(i);
            const isD = i === u || i === v;
            return (
              <g key={i}>
                <rect
                  x={r2(x - bw / 2)}
                  y={r2(y - boxH / 2)}
                  width={bw}
                  height={boxH}
                  rx={6}
                  fill={classSize(i) > 1 ? `color-mix(in srgb, ${c} 26%, var(--viz-surface))` : 'var(--viz-surface)'}
                  stroke={isD && conflict ? VIZ(8) : c}
                  strokeWidth={isD ? 2.6 : 1.4}
                />
                <text x={x} y={r2(y + font * 0.36)} textAnchor="middle" style={{ font: `600 ${font}px var(--font-sans)`, fill: 'var(--ink)' }}>
                  {t.label}
                </text>
              </g>
            );
          })}
        </svg>
        <div style={{ marginTop: 6 }}>
          <Legend
            items={[
              { label: en ? 'same class, same color' : 'misma clase, mismo color', color: VIZ(1), kind: 'area' },
              { label: en ? 'proof: input equality' : 'prueba: igualdad de entrada', color: VIZ(1), kind: 'dash' },
              { label: en ? 'proof: congruence' : 'prueba: congruencia', color: VIZ(2), kind: 'dash' },
              { label: en ? 'disequality terms' : 'términos de la desigualdad', color: VIZ(8), kind: 'line' },
            ]}
          />
        </div>
        <div style={{ font: '12px var(--font-sans)', color: 'var(--ink-2)', marginTop: 6 }}>
          <div style={{ fontWeight: 600 }}>{en ? 'Merges, in order' : 'Fusiones, en orden'}</div>
          {cc.events.length === 0 && <div style={{ color: 'var(--ink-3)' }}>{en ? 'none yet' : 'ninguna todavía'}</div>}
          {cc.events.map((e, i) => (
            <div key={i} style={{ color: e.reason.kind === 'input' ? 'var(--ink)' : VIZ(2), overflowWrap: 'anywhere' }}>
              {`${i + 1}. ${P.terms[e.a].label} = ${P.terms[e.b].label}   (${reasonText(P.terms, e.reason, en)})`}
            </div>
          ))}
        </div>
      </div>
    </Widget>
  );
}
