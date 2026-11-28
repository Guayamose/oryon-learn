import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Plot, Polygon, Segment, PointMark, Curve, Slider, Button, Readout, Callout, Legend, useNarrow, VIZ, type Vec2 } from '@/widgets/kit';
import { Q, initSimplex, cloneSimplex, assertBound, checkStep, nonbasic, violates, clipHalfPlane, type SimplexState, type Bound } from './lib';

/*
  Interactivo 4 de m10-l13: el símplex general de SMT (Dutertre y de Moura, 2006).
  Pregunta: ¿cómo comprueba un solver SMT que unas cotas lineales son compatibles, y por qué retroceder es barato?
  El tableau es fijo: s₁ = x + y y s₂ = x − y. Los átomos son cotas sobre x, y, s₁, s₂ que el lado SAT va asertando.
  Tras cada cota, «Pivotar» da un paso del procedimiento Check: elige la menor básica que viola su cota y la menor no
  básica que puede compensarla (regla de Bland), y pivota. Si no hay ninguna, la fila da la explicación. «Retroceder»
  quita la última cota: no se pivota nada, solo se restauran las cotas y la última asignación consistente.
  Datos: initSimplex, assertBound y checkStep (lib.ts), con aritmética racional exacta.
*/

interface AtomSpec {
  v: 'x' | 'y' | 's₁' | 's₂';
  kind: 'lo' | 'hi';
  def: number;
  /** semiplano a·(x, y) ≤ b que dibuja la cota: b = sign·k */
  a: Vec2;
  sign: 1 | -1;
}
const ATOMS: AtomSpec[] = [
  { v: 's₁', kind: 'hi', def: 6, a: [1, 1], sign: 1 },
  { v: 's₂', kind: 'lo', def: 1, a: [-1, 1], sign: -1 },
  { v: 'y', kind: 'lo', def: 2, a: [0, -1], sign: -1 },
  { v: 'x', kind: 'hi', def: 4, a: [1, 0], sign: 1 },
];
const DEF: Record<string, string> = { 's₁': 'x + y', 's₂': 'x − y' };
const atomLabel = (i: number, k: number) => {
  const A = ATOMS[i];
  const lhs = A.v in DEF ? DEF[A.v] : A.v;
  return `b${i + 1}: ${lhs} ${A.kind === 'hi' ? '≤' : '≥'} ${k < 0 ? `−${-k}` : k}`;
};
const COLORS = [VIZ(1), VIZ(2), VIZ(3), VIZ(7)];

interface Frame {
  s: SimplexState;
  asserted: number[];
  saved: { v: string; kind: 'lo' | 'hi'; prev: Bound | null }[];
  lastGood: Record<string, Q>;
  status: 'pendiente' | 'sat' | 'conflicto';
  explanation: string[];
  path: Vec2[];
  pivots: number;
  log: string;
}

function initial(ks: number[], en: boolean): Frame {
  const s = initSimplex(['x', 'y'], [
    { name: 's₁', coeffs: { x: 1, y: 1 } },
    { name: 's₂', coeffs: { x: 1, y: -1 } },
  ]);
  const f: Frame = { s, asserted: [], saved: [], lastGood: { ...s.val }, status: 'sat', explanation: [], path: [[0, 0]], pivots: 0, log: '' };
  // estado inicial: b1 asertada y comprobada; b2 asertada y pendiente de comprobar
  let g = doAssert(f, 0, ks[0], en);
  g = runCheck(g, en);
  g = doAssert(g, 1, ks[1], en);
  return { ...g, log: en ? 'Just asserted b2: s₂ = 0 violates s₂ ≥ 1. Press “Check step”.' : 'Se acaba de asertar b2: s₂ = 0 viola s₂ ≥ 1. Pulsa «Paso de Check».' };
}

function doAssert(f: Frame, i: number, k: number, en: boolean): Frame {
  const s = cloneSimplex(f.s);
  const A = ATOMS[i];
  const prev = A.kind === 'hi' ? s.hi[A.v] : s.lo[A.v];
  const label = `b${i + 1}`;
  const imm = assertBound(s, A.v, A.kind, Q.of(k), label);
  const pt: Vec2 = [s.val.x.toNumber(), s.val.y.toNumber()];
  const moved = pt[0] !== f.path[f.path.length - 1][0] || pt[1] !== f.path[f.path.length - 1][1];
  return {
    ...f,
    s,
    asserted: [...f.asserted, i],
    saved: [...f.saved, { v: A.v, kind: A.kind, prev }],
    status: imm ? 'conflicto' : 'pendiente',
    explanation: imm ?? [],
    path: moved ? [...f.path, pt] : f.path,
    log: imm
      ? (en ? `The bound directly contradicts the other bound on ${A.v}: conflict without pivoting.` : `La cota choca directamente con la otra cota de ${A.v}: conflicto sin pivotar.`)
      : A.v === 'x' || A.v === 'y'
        ? (en ? `${A.v} is nonbasic: if its value violates the bound, move it to the bound and adjust basic variables without pivoting.` : `${A.v} es no básica: si su valor viola la cota, se mueve hasta ella y las básicas se ajustan (sin pivotar).`)
        : (en ? `Bound on basic variable ${A.v}: Check will decide whether to pivot.` : `Cota sobre la básica ${A.v}: Check decidirá si hay que pivotar.`),
  };
}

function oneStep(f: Frame, en: boolean): Frame {
  if (f.status !== 'pendiente') return f;
  const s = cloneSimplex(f.s);
  const r = checkStep(s);
  if (r.kind === 'sat') return { ...f, s, status: 'sat', lastGood: { ...s.val }, log: en ? 'No basic variable violates its bounds: consistent. Save this assignment.' : 'Ninguna básica viola sus cotas: consistente. Se guarda esta asignación.' };
  if (r.kind === 'conflict')
    return { ...f, s, status: 'conflicto', explanation: r.explanation, log: en ? `${r.row}'s row has no nonbasic variable able to compensate: conflict.` : `La fila de ${r.row} no tiene ninguna no básica que pueda compensar: conflicto.` };
  const pt: Vec2 = [s.val.x.toNumber(), s.val.y.toNumber()];
  return { ...f, s, pivots: f.pivots + 1, path: [...f.path, pt], log: en ? `Pivot: ${r.leave} leaves (fixed at bound ${r.target.toString()}), ${r.enter} enters.` : `Pivote: sale ${r.leave} (se fija en su cota ${r.target.toString()}), entra ${r.enter}.` };
}

function runCheck(f: Frame, en: boolean): Frame {
  let g = f;
  for (let i = 0; i < 20 && g.status === 'pendiente'; i++) g = oneStep(g, en);
  return g;
}

function backtrack(f: Frame, en: boolean): Frame {
  if (!f.asserted.length) return f;
  const s = cloneSimplex(f.s);
  const last = f.saved[f.saved.length - 1];
  if (last.kind === 'hi') s.hi[last.v] = last.prev;
  else s.lo[last.v] = last.prev;
  s.val = { ...f.lastGood };
  const pt: Vec2 = [s.val.x.toNumber(), s.val.y.toNumber()];
  const i = f.asserted[f.asserted.length - 1];
  return {
    ...f,
    s,
    asserted: f.asserted.slice(0, -1),
    saved: f.saved.slice(0, -1),
    status: 'sat',
    explanation: [],
    path: [...f.path, pt],
    log: en ? `Backtrack: remove b${i + 1}. Zero pivots: the tableau is unchanged; bounds and the last consistent assignment are restored.` : `Retroceso: se quita b${i + 1}. Cero pivotes: el tableau no cambia; se restauran las cotas y la última asignación consistente.`,
  };
}

export default function SimplexBounds({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ks, setKs] = useState(ATOMS.map((a) => a.def));
  const [frame, setFrame] = useState<Frame>(() => initial(ATOMS.map((a) => a.def), en));
  const narrow = useNarrow();
  const { s } = frame;

  const box: Vec2[] = [
    [-2, -2],
    [8, -2],
    [8, 8],
    [-2, 8],
  ];
  const region = useMemo(() => {
    let P = box;
    for (const i of frame.asserted) P = clipHalfPlane(P, ATOMS[i].a, ATOMS[i].sign * ks[i]);
    return P;
  }, [frame.asserted, ks]);

  // recta frontera de cada átomo dentro de la ventana
  const line = (i: number): [Vec2, Vec2] => {
    const { a } = ATOMS[i];
    const b = ATOMS[i].sign * ks[i];
    if (Math.abs(a[1]) < 1e-9) return [[b / a[0], -2], [b / a[0], 8]];
    const y = (x: number) => (b - a[0] * x) / a[1];
    return [[-2, y(-2)], [8, y(8)]];
  };

  const next = ATOMS.findIndex((_, i) => !frame.asserted.includes(i));
  const nb = nonbasic(s);
  const pt: Vec2 = [s.val.x.toNumber(), s.val.y.toNumber()];

  const cell: CSSProperties = { padding: '2px 6px', borderBottom: '1px solid var(--viz-grid)', whiteSpace: 'nowrap', textAlign: 'right' };
  const rowText = (b: string) =>
    Object.entries(s.rows[b])
      .filter(([, c]) => !c.isZero())
      .map(([k, c], j) => {
        const neg = c.cmp(Q.of(0)) < 0;
        const abs = neg ? c.neg() : c;
        const coef = abs.n === 1 && abs.d === 1 ? '' : abs.toString() + '·';
        return `${j === 0 ? (neg ? '−' : '') : neg ? ' − ' : ' + '}${coef}${k}`;
      })
      .join('');

  const reset = () => {
    const d = ATOMS.map((a) => a.def);
    setKs(d);
    setFrame(initial(d, en));
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Take Check steps (each pivots or concludes) until the assignment is consistent; assert further bounds and backtrack. Change a bound constant before asserting it.' : 'Da pasos de Check (cada uno pivota o concluye) hasta que la asignación sea consistente; aserta las cotas siguientes y retrocede. Cambia la constante de una cota antes de asertarla.'}
      controls={
        <>
          {ATOMS.map((A, i) => (
            <Slider
              key={i}
              label={atomLabel(i, ks[i])}
              value={ks[i]}
              min={-1}
              max={7}
              step={1}
              color={COLORS[i]}
              disabled={frame.asserted.includes(i)}
              onChange={(v) => setKs((k) => k.map((x, j) => (j === i ? Math.round(v) : x)))}
              format={(v) => `${Math.round(v)}`}
            />
          ))}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <Button variant="primary" onClick={() => setFrame(oneStep(frame, en))} disabled={frame.status !== 'pendiente'}>
              {en ? 'Check step' : 'Paso de Check'}
            </Button>
            <Button
              onClick={() => {
                setFrame(doAssert(frame, next, ks[next], en));
              }}
              disabled={next < 0 || frame.status !== 'sat'}
            >
              {next >= 0 ? `${en ? 'Assert' : 'Asertar'} b${next + 1}` : (en ? 'All asserted' : 'Todas asertadas')}
            </Button>
            <Button onClick={() => setFrame(backtrack(frame, en))} disabled={!frame.asserted.length || frame.status === 'pendiente'}>
              {en ? 'Backtrack' : 'Retroceder'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Asserted bounds' : 'Cotas asertadas'} value={frame.asserted.length ? frame.asserted.map((i) => `b${i + 1}`).join(', ') : en ? 'none' : 'ninguna'} />
          <Readout label={en ? 'Assignment (x, y)' : 'Asignación (x, y)'} value={`(${s.val.x.toString()}, ${s.val.y.toString()})`} color={VIZ(5)} />
          <Readout label={en ? 'Total pivots' : 'Pivotes en total'} value={String(frame.pivots)} />
          <Callout tone={frame.status === 'conflicto' ? 'warn' : frame.status === 'sat' ? 'good' : 'info'}>
            {frame.status === 'conflicto'
              ? `${frame.log} ${en ? 'Explanation' : 'Explicación'}: {${frame.explanation.join(', ')}}. ${en ? 'Backtrack to continue.' : 'Retrocede para seguir.'}`
              : frame.log}
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot x={[-1, 7]} y={[-1, 7]} height={narrow ? 300 : 360} grid="major" xStep={1} yStep={1} ticks ariaLabel={en ? 'Asserted-bound region and simplex assignment' : 'Región de las cotas asertadas y asignación del símplex'}>
          {region.length >= 3 && <Polygon points={region} fill={VIZ(3)} fillOpacity={0.16} stroke={VIZ(3)} width={1} />}
          {ATOMS.map((_, i) => {
            const [p, q] = line(i);
            const on = frame.asserted.includes(i);
            const inEx = frame.status === 'conflicto' && frame.explanation.includes(`b${i + 1}`);
            return <Segment key={i} from={p} to={q} color={COLORS[i]} width={inEx ? 3.4 : on ? 2 : 1.2} dashed={!on} opacity={on ? 1 : 0.55} />;
          })}
          {frame.path.length > 1 && <Curve points={frame.path} color={VIZ(5)} width={1.5} dashed opacity={0.7} />}
          <PointMark at={pt} color={VIZ(5)} r={6} label="(x, y)" />
        </Plot>
        <Legend
          items={[
            ...ATOMS.map((_, i) => ({ label: `b${i + 1}`, color: COLORS[i], kind: 'line' as const })),
            { label: en ? 'asserted-bound region' : 'región de las cotas asertadas', color: VIZ(3), kind: 'area' },
            { label: en ? 'assignment and its path' : 'asignación y su recorrido', color: VIZ(5), kind: 'dot' },
          ]}
        />
        <div style={{ font: `${narrow ? 12 : 12.5}px var(--font-sans)`, color: 'var(--ink-2)', marginTop: 8, overflowX: 'auto' }}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>Tableau ({en ? 'nonbasic' : 'no básicas'}: {nb.join(', ')})</div>
          {s.basic.map((b) => (
            <div key={b} style={{ fontFamily: 'var(--font-mono)', color: violates(s, b) ? VIZ(8) : 'var(--ink)' }}>
              {b} = {rowText(b)}
            </div>
          ))}
          <table style={{ borderCollapse: 'collapse', marginTop: 6, font: 'inherit' }}>
            <thead>
              <tr>
                {(en ? ['variable', 'value', 'lower bound', 'upper bound', ''] : ['variable', 'valor', 'cota inf.', 'cota sup.', '']).map((h) => (
                  <th key={h} style={{ ...cell, fontWeight: 600, color: 'var(--ink-2)' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.vars.map((v) => {
                const bad = violates(s, v);
                return (
                  <tr key={v} style={{ color: bad ? VIZ(8) : 'var(--ink)' }}>
                    <td style={{ ...cell, textAlign: 'left', fontWeight: 600 }}>{v}</td>
                    <td style={cell}>{s.val[v].toString()}</td>
                    <td style={cell}>{s.lo[v] ? `${s.lo[v]!.value.toString()} (${s.lo[v]!.atom})` : '−∞'}</td>
                    <td style={cell}>{s.hi[v] ? `${s.hi[v]!.value.toString()} (${s.hi[v]!.atom})` : '+∞'}</td>
                    <td style={{ ...cell, textAlign: 'left' }}>{s.basic.includes(v) ? (en ? 'basic' : 'básica') : (en ? 'nonbasic' : 'no básica')}{bad ? (en ? ', violates' : ', viola') : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Widget>
  );
}
